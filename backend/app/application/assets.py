"""Persist files as user-owned ``MediaAsset`` rows (server-generated storage keys only) and link them to scenes."""

from __future__ import annotations

import hashlib
import json
import logging
import uuid
from pathlib import Path

from sqlalchemy import event, select
from sqlalchemy.orm import Session

from app.infrastructure.database.models import MediaAsset, Scene, SceneAsset
from app.infrastructure.storage.base import Storage

logger = logging.getLogger("nouvid.assets")

EXTENSIONS = {
    "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "audio/wav": "wav", "audio/mpeg": "mp3",
    "audio/ogg": "ogg", "audio/flac": "flac", "video/mp4": "mp4", "application/json": "json",
}  # fmt: skip


def delete_after_commit(session: Session, storage: Storage, keys: list[str]) -> None:
    """Delete stored files only once the transaction that drops their rows commits: if it rolls back, the rows
    still point at files that still exist."""

    def _delete(_session: Session) -> None:
        for key in keys:
            try:
                storage.delete(key)
            except Exception:  # the rows are gone; a leftover file is harmless and must not fail the request
                logger.warning("could not delete stored file %s", key, exc_info=True)

    event.listen(session, "after_commit", _delete, once=True)


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def hash_inputs(*parts: object) -> str:
    return hashlib.sha256(json.dumps(parts, sort_keys=True, default=str).encode()).hexdigest()


def _key(user_id: uuid.UUID, kind: str, mime: str) -> tuple[uuid.UUID, str]:
    asset_id = uuid.uuid4()
    return asset_id, f"u/{user_id.hex}/{kind}/{asset_id.hex}.{EXTENSIONS.get(mime, 'bin')}"


def store_file(
    session: Session,
    storage: Storage,
    *,
    user_id: uuid.UUID,
    kind: str,
    source: str,
    path: Path,
    mime: str,
    original_name: str | None = None,
    width: int | None = None,
    height: int | None = None,
    duration: float | None = None,
    details: dict | None = None,
) -> MediaAsset:
    asset_id, key = _key(user_id, kind, mime)
    storage.put_file(key, path, mime)
    asset = MediaAsset(
        id=asset_id, user_id=user_id, kind=kind, source=source, storage_key=key, mime_type=mime,
        size_bytes=path.stat().st_size, sha256=sha256_file(path), original_name=original_name, width=width,
        height=height, duration_seconds=duration, details=details or {},
    )  # fmt: skip
    session.add(asset)
    session.flush()
    return asset


def store_bytes(session: Session, storage: Storage, *, user_id: uuid.UUID, kind: str, source: str, data: bytes, mime: str,
                width: int | None = None, height: int | None = None, details: dict | None = None) -> MediaAsset:  # fmt: skip
    asset_id, key = _key(user_id, kind, mime)
    storage.put_bytes(key, data, mime)
    asset = MediaAsset(
        id=asset_id, user_id=user_id, kind=kind, source=source, storage_key=key, mime_type=mime, size_bytes=len(data),
        sha256=hashlib.sha256(data).hexdigest(), width=width, height=height, details=details or {},
    )  # fmt: skip
    session.add(asset)
    session.flush()
    return asset


def current_asset(session: Session, scene_id: uuid.UUID, role: str) -> tuple[SceneAsset, MediaAsset] | None:
    row = session.execute(
        select(SceneAsset, MediaAsset)
        .join(MediaAsset, MediaAsset.id == SceneAsset.media_asset_id)
        .where(SceneAsset.scene_id == scene_id, SceneAsset.role == role, SceneAsset.is_current.is_(True))
        .order_by(SceneAsset.created_at.desc())
    ).first()
    return (row[0], row[1]) if row else None


def attach(session: Session, scene: Scene, role: str, asset: MediaAsset, input_hash: str, provider: str,
           details: dict | None = None) -> None:  # fmt: skip
    current = select(SceneAsset).where(SceneAsset.scene_id == scene.id, SceneAsset.role == role, SceneAsset.is_current.is_(True))
    for old in session.scalars(current):
        old.is_current = False
    session.add(SceneAsset(scene_id=scene.id, role=role, media_asset_id=asset.id, input_hash=input_hash, provider=provider,
                           details=details or {}))  # fmt: skip
    session.flush()
