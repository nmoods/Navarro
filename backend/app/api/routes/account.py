"""Account settings, dashboard summary, system health and option catalogues."""

from __future__ import annotations

from datetime import UTC, datetime

from fastapi import APIRouter, Request, Response, status
from sqlalchemy import select, update

from app.api.deps import CurrentUser, DbSession, ProvidersDep, SettingsDep, StorageDep, audit, owned
from app.api.presenters import project_out
from app.api.routes.auth import COOKIE, COOKIE_PATH, issue_session, user_out
from app.application.assets import delete_after_commit
from app.core.errors import AuthenticationError, ValidationFailedError
from app.core.security import hash_password, verify_password
from app.domain import enums
from app.infrastructure.database.models import (
    GenerationJob,
    MediaAsset,
    Project,
    RefreshToken,
    StoryDnaProfile,
)
from app.media.fonts import AVAILABLE_FONTS
from app.schemas.core import JobOut, PasswordChange, ProfileUpdate, UserOut

router = APIRouter(tags=["account"])


@router.patch("/account/profile", response_model=UserOut)
def update_profile(body: ProfileUpdate, session: DbSession, user: CurrentUser) -> UserOut:
    data = body.model_dump(exclude_unset=True)
    if "default_story_dna_id" in data and data["default_story_dna_id"]:
        owned(session, StoryDnaProfile, data["default_story_dna_id"], user)
    for key, value in data.items():
        setattr(user.profile, key, value)
    session.flush()
    return user_out(user)


@router.post("/account/password", status_code=status.HTTP_204_NO_CONTENT)
def change_password(body: PasswordChange, request: Request, response: Response, session: DbSession, settings: SettingsDep,
                    user: CurrentUser) -> None:  # fmt: skip
    """Sign every other session out (a stolen refresh token stops working) and keep this one signed in."""
    if not user.password_hash or not verify_password(user.password_hash, body.current_password):
        raise AuthenticationError("Current password is incorrect")
    user.password_hash = hash_password(body.new_password)
    session.execute(update(RefreshToken).where(RefreshToken.user_id == user.id, RefreshToken.revoked_at.is_(None))
                    .values(revoked_at=datetime.now(UTC)))  # fmt: skip
    issue_session(session, settings, response, user, request)
    audit(session, request, user.id, "account.password_changed")


@router.delete("/account", status_code=status.HTTP_204_NO_CONTENT)
def delete_account(request: Request, response: Response, session: DbSession, storage: StorageDep, user: CurrentUser,
                   confirm: str = "") -> None:  # fmt: skip
    """Permanently delete the account, all projects and every stored media file."""
    if confirm != user.email:
        raise ValidationFailedError("Pass ?confirm=<your email> to delete your account")
    keys = list(session.scalars(select(MediaAsset.storage_key).where(MediaAsset.user_id == user.id)))
    audit(session, request, None, "account.deleted", "user", user.id)
    session.delete(user)
    delete_after_commit(session, storage, keys)
    response.delete_cookie(COOKIE, path=COOKIE_PATH)


@router.get("/dashboard")
def dashboard(session: DbSession, settings: SettingsDep, storage: StorageDep, user: CurrentUser) -> dict:
    """What the Create screen shows: the latest videos and the jobs still running."""
    projects = session.scalars(select(Project).where(Project.user_id == user.id).order_by(Project.updated_at.desc()).limit(6)).unique()
    jobs = session.scalars(select(GenerationJob).where(GenerationJob.user_id == user.id).order_by(GenerationJob.created_at.desc()).limit(8))
    return {
        "recent_projects": [project_out(session, settings, storage, p, with_settings=False).model_dump(mode="json") for p in projects],
        "activity": [JobOut.model_validate(j).model_dump(mode="json") for j in jobs],
    }


@router.get("/system/providers")
def provider_status(providers: ProvidersDep, user: CurrentUser) -> list[dict]:
    return [h.__dict__ for h in providers.health()]


@router.get("/system/options")
def options() -> dict:
    """Closed vocabularies for UI pickers, generated from the same enums the backend validates against."""
    def values(e):  # type: ignore[no-untyped-def]
        return [m.value for m in e]

    return {
        "visual_styles": values(enums.VisualStyle), "visual_types": values(enums.VisualType),
        "camera_moves": values(enums.CameraMove), "effects": values(enums.Effect), "transitions": values(enums.Transition),
        "caption_animations": values(enums.CaptionAnimation), "caption_positions": values(enums.CaptionPosition),
        "sound_effects": values(enums.SoundEffect), "music_moods": values(enums.MusicMood),
        "story_tones": values(enums.StoryTone), "story_kinds": values(enums.StoryKind),
        "animated_styles": [s.value for s in enums.VisualStyle if s.is_animated],
        "platforms": values(enums.Platform), "aspect_ratios": values(enums.AspectRatio),
        "hook_styles": values(enums.HookStyle), "fonts": list(AVAILABLE_FONTS), "durations": [30, 45, 60, 90],
        "languages": [{"code": c, "name": n} for c, n in (("en", "English"), ("es", "Spanish"), ("fr", "French"),
                      ("it", "Italian"), ("pt", "Portuguese"), ("hi", "Hindi"), ("ja", "Japanese"), ("zh", "Mandarin"))],
    }  # fmt: skip
