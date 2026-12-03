"""Characters: the reusable cast of a creator's stories.

A character has a fixed appearance (its description) and a reference portrait. The portrait is drawn from the
description, or restyled from the creator's photo into the character's visual style, so a real face becomes an
animated character. Scenes that feature a character reuse its description and seed, and portrait scenes are
restyled from its reference portrait, which keeps the character recognisable from scene to scene.
"""

from __future__ import annotations

import random
import re
import uuid
from collections.abc import Sequence

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.application import prompts
from app.application.assets import store_bytes
from app.application.ports import ImageProvider, ImageRequest
from app.core.errors import NotFoundError, ValidationFailedError
from app.domain.enums import CharacterStatus
from app.infrastructure.database.models import Character, MediaAsset, Project, ProjectCharacter
from app.infrastructure.storage.base import Storage

PORTRAIT_SIZE = (512, 640)
MAX_CAST = 4
# How much of a photo is repainted when it becomes a character: lower keeps more likeness, higher more style.
# Drawn looks need more repainting to stop reading as a retouched photo; realistic looks keep more of it.
PHOTO_STRENGTH = {"cartoon": 0.65, "anime": 0.65, "animation_3d": 0.58, "illustrated": 0.6, "minimalist_motion": 0.65}
DEFAULT_PHOTO_STRENGTH = 0.5
# Portrait scenes start from the character's reference portrait so the face stays the same across scenes.
SCENE_STRENGTH = 0.6


def new_seed() -> int:
    return random.randint(1, 2**31 - 1)  # noqa: S311 - image variation, not security


def portrait_prompt(character: Character) -> str:
    look = character.description.strip() or character.name
    style = prompts.STYLE_PROMPTS.get(character.visual_style, "")
    # Style first: the image model weighs the start of the prompt most, and the style is what a photo lacks.
    return f"{style}, character portrait of {look}, head and shoulders, facing the camera, expressive face"


def photo_strength(visual_style: str) -> float:
    return PHOTO_STRENGTH.get(visual_style, DEFAULT_PHOTO_STRENGTH)


def appearance(character: Character) -> str:
    """What every image prompt featuring this character must say about them."""
    return f"{character.name}: {character.description.strip()}" if character.description.strip() else character.name


def read_asset(session: Session, storage: Storage, asset_id: uuid.UUID | None) -> bytes | None:
    asset = session.get(MediaAsset, asset_id) if asset_id else None
    return storage.local_path(asset.storage_key).read_bytes() if asset else None


def draw_portrait(session: Session, storage: Storage, provider: ImageProvider, character: Character) -> MediaAsset:
    """Draw the reference portrait: restyle the photo when there is one, otherwise draw from the description."""
    photo = read_asset(session, storage, character.photo_asset_id)
    width, height = PORTRAIT_SIZE
    request = ImageRequest(portrait_prompt(character), prompts.NEGATIVE_PROMPT, width, height, character.seed,
                           init_image=photo, strength=photo_strength(character.visual_style))  # fmt: skip
    image = provider.generate_image(request)
    asset = store_bytes(session, storage, user_id=character.user_id, kind="image", source=image.source, data=image.data,
                        mime="image/png", width=image.width, height=image.height,
                        details={"prompt": request.prompt, "seed": request.seed, "model": image.model,
                                 "provider": image.provider, "from_photo": photo is not None})  # fmt: skip
    character.portrait_asset_id = asset.id
    character.status = CharacterStatus.READY.value
    character.last_error = None
    return asset


def owned_characters(session: Session, user_id: uuid.UUID, ids: Sequence[uuid.UUID]) -> list[Character]:
    """Load the given characters in the given order; any id the user does not own is reported as not found."""
    unique = list(dict.fromkeys(ids))
    if len(unique) > MAX_CAST:
        raise ValidationFailedError(f"A video can feature at most {MAX_CAST} characters")
    found = {c.id: c for c in session.scalars(select(Character).where(Character.id.in_(unique), Character.user_id == user_id))}
    missing = [i for i in unique if i not in found]
    if missing:
        raise NotFoundError("Character not found")
    return [found[i] for i in unique]


def set_cast(session: Session, project: Project, characters: Sequence[Character]) -> None:
    session.execute(delete(ProjectCharacter).where(ProjectCharacter.project_id == project.id))
    for position, character in enumerate(characters):
        session.add(ProjectCharacter(project_id=project.id, character_id=character.id, position=position))
    session.flush()


def project_cast(session: Session, project_id: uuid.UUID) -> list[Character]:
    return list(session.scalars(
        select(Character).join(ProjectCharacter, ProjectCharacter.character_id == Character.id)
        .where(ProjectCharacter.project_id == project_id).order_by(ProjectCharacter.position)
    ))  # fmt: skip


def cast_notes(cast: Sequence[Character]) -> str:
    if not cast:
        return ""
    lines = "\n".join(f"- {appearance(c)}" for c in cast)
    return (
        "CAST (the main characters; use these exact names, keep their appearance, and give each a real part in the "
        f"story):\n{lines}"
    )


def named_in(names: Sequence[str], text: str) -> list[str]:
    """Cast names (full or first name, whole words) that a piece of text mentions, in cast order."""
    lowered = f" {text.lower()} "
    found = []
    for name in names:
        candidates = {name.lower(), name.lower().split()[0]} if name.strip() else set()
        if any(re.search(rf"(?<![\w]){re.escape(c)}(?![\w])", lowered) for c in candidates if len(c) > 1):
            found.append(name)
    return found


def find_in_cast(cast: Sequence[Character], names: Sequence[str]) -> list[Character]:
    """Cast members named in a scene, matched case-insensitively on the full name or the first name."""
    wanted = {n.strip().lower() for n in names if n.strip()}
    matched = []
    for character in cast:
        full = character.name.lower()
        if full in wanted or full.split()[0] in wanted or any(full in w or w in full for w in wanted if len(w) > 2):
            matched.append(character)
    return matched
