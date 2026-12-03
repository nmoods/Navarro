"""Characters: create from a description and/or a photo, edit, redraw and delete.

Drawing a portrait takes seconds to a minute on a CPU, so it runs as a background job; the character is
returned at once with status ``drawing`` and the client polls until it is ``ready``.
"""

from __future__ import annotations

import uuid
from typing import Annotated

from fastapi import APIRouter, File, Form, Request, UploadFile, status
from fastapi.concurrency import run_in_threadpool
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.deps import CurrentUser, DbSession, SettingsDep, StorageDep, audit, owned
from app.api.presenters import character_out
from app.application.assets import store_bytes
from app.application.characters import new_seed
from app.application.uploads import read_limited, validate_image
from app.core.config import Settings
from app.core.errors import ConflictError, ValidationFailedError
from app.domain.enums import CharacterStatus, JobType, VisualStyle
from app.infrastructure.database.models import Character, User
from app.infrastructure.storage.base import Storage
from app.schemas.core import CharacterOut, CharacterUpdate
from app.workers import queue

router = APIRouter(prefix="/characters", tags=["characters"])


def _draw(session: Session, settings: Settings, character: Character) -> None:
    character.status = CharacterStatus.DRAWING.value
    character.last_error = None
    queue.enqueue(session, settings, user_id=character.user_id, job_type=JobType.CHARACTER_PORTRAIT,
                  payload={"character_id": str(character.id)})  # fmt: skip


def _flush_unique(session: Session) -> None:
    try:
        session.flush()
    except IntegrityError as exc:
        raise ConflictError("You already have a character with this name") from exc


@router.get("", response_model=list[CharacterOut])
def list_characters(session: DbSession, settings: SettingsDep, storage: StorageDep, user: CurrentUser) -> list[CharacterOut]:
    rows = session.scalars(select(Character).where(Character.user_id == user.id).order_by(Character.name))
    return [character_out(session, settings, storage, c) for c in rows]


@router.post("", response_model=CharacterOut, status_code=status.HTTP_201_CREATED)
async def create_character(request: Request, session: DbSession, settings: SettingsDep, storage: StorageDep,
                           user: CurrentUser, name: Annotated[str, Form(min_length=1, max_length=60)],
                           description: Annotated[str, Form(max_length=400)] = "",
                           visual_style: Annotated[VisualStyle, Form()] = VisualStyle.ANIMATION_3D,
                           photo: Annotated[UploadFile | None, File()] = None) -> CharacterOut:  # fmt: skip
    """One request does it all: name, look and an optional photo that is turned into the character."""
    data = await read_limited(photo, settings.max_upload_bytes) if photo and photo.filename else None
    filename = photo.filename if photo else None
    return await run_in_threadpool(_create, request, session, settings, storage, user, name.strip(), description.strip(),
                                   visual_style, data, filename)  # fmt: skip


def _create(request: Request, session: Session, settings: Settings, storage: Storage, user: User, name: str,
            description: str, visual_style: VisualStyle, data: bytes | None, filename: str | None) -> CharacterOut:  # fmt: skip
    if not name:
        raise ValidationFailedError("Give the character a name")
    character = Character(user_id=user.id, name=name, description=description, visual_style=visual_style.value,
                          seed=new_seed(), status=CharacterStatus.DRAWING.value)  # fmt: skip
    session.add(character)
    _flush_unique(session)
    if data is not None:
        clean = validate_image(data, filename)
        photo = store_bytes(session, storage, user_id=user.id, kind="image", source="uploaded", data=clean.data,
                            mime=clean.mime, width=clean.width, height=clean.height,
                            details={"purpose": "character_photo"})  # fmt: skip
        photo.original_name = (filename or "")[:255]
        character.photo_asset_id = photo.id
    _draw(session, settings, character)
    audit(session, request, user.id, "character.create", "character", character.id, from_photo=data is not None)
    session.flush()
    return character_out(session, settings, storage, character)


@router.patch("/{character_id}", response_model=CharacterOut)
def update_character(character_id: uuid.UUID, body: CharacterUpdate, session: DbSession, settings: SettingsDep,
                     storage: StorageDep, user: CurrentUser) -> CharacterOut:  # fmt: skip
    character = owned(session, Character, character_id, user)
    changes = body.model_dump(exclude_unset=True, exclude={"redraw"}, mode="json")
    look_changed = any(changes.get(k, getattr(character, k)) != getattr(character, k) for k in ("description", "visual_style"))
    for key, value in changes.items():
        setattr(character, key, value)
    _flush_unique(session)
    if body.redraw or look_changed:
        if body.redraw:
            character.seed = new_seed()
        _draw(session, settings, character)
        session.flush()
    return character_out(session, settings, storage, character)


@router.delete("/{character_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_character(character_id: uuid.UUID, request: Request, session: DbSession, user: CurrentUser) -> None:
    character = owned(session, Character, character_id, user)
    session.delete(character)
    audit(session, request, user.id, "character.delete", "character", character_id)
