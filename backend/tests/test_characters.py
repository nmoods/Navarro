"""Characters (photo -> character), made-up stories, pasted stories and cast-aware scene images."""

from __future__ import annotations

import io
import uuid

import numpy as np
from PIL import Image
from sqlalchemy import select

from app.application.characters import find_in_cast
from app.application.ports import ImageRequest
from app.application.story_director import verbatim_story
from app.domain.enums import JobStatus
from app.infrastructure.database.models import Character, GenerationJob, Scene, ScriptVersion
from app.infrastructure.images.procedural import ProceduralImageProvider
from tests.conftest import drain, register


def _photo() -> bytes:
    rng = np.random.default_rng(3)
    img = Image.fromarray(rng.integers(0, 255, (300, 240, 3), dtype=np.uint8))
    out = io.BytesIO()
    img.save(out, format="PNG")
    return out.getvalue()


def _email() -> str:
    return f"{uuid.uuid4().hex[:10]}@example.com"


def _make_character(client, headers, name: str, photo: bytes | None = None) -> dict:  # type: ignore[no-untyped-def]
    files = {"photo": ("me.png", photo, "image/png")} if photo else None
    resp = client.post("/api/v1/characters", data={"name": name, "description": "a small fox with a red scarf",
                                                   "visual_style": "cartoon"}, files=files, headers=headers)  # fmt: skip
    assert resp.status_code == 201, resp.text
    return resp.json()


def test_photo_becomes_a_character_portrait(client, worker) -> None:  # type: ignore[no-untyped-def]
    h = register(client, _email())
    created = _make_character(client, h, "Pip", _photo())
    assert created["status"] == "drawing" and created["has_photo"] and created["portrait_url"] is None
    drain(worker)
    [pip] = client.get("/api/v1/characters", headers=h).json()
    assert pip["status"] == "ready" and pip["portrait_url"], pip
    assert client.get(pip["portrait_url"]).status_code == 200


def test_character_names_are_unique_per_user_and_private(client) -> None:  # type: ignore[no-untyped-def]
    h, other = register(client, _email()), register(client, _email())
    pip = _make_character(client, h, "Pip")
    assert client.post("/api/v1/characters", data={"name": "Pip"}, headers=h).status_code == 409
    assert client.patch(f"/api/v1/characters/{pip['id']}", json={"name": "x"}, headers=other).status_code == 404
    body = {"story_kind": "fiction", "topic": "A fox learns to fly", "character_ids": [pip["id"]]}
    assert client.post("/api/v1/projects", json=body, headers=other).status_code == 404


def test_rejects_non_image_photo(client) -> None:  # type: ignore[no-untyped-def]
    h = register(client, _email())
    resp = client.post("/api/v1/characters", data={"name": "Bad"}, files={"photo": ("x.png", b"not an image", "image/png")}, headers=h)
    assert resp.status_code == 422


def test_made_up_story_with_cast_skips_research_and_puts_the_cast_in_scenes(client, worker, db) -> None:  # type: ignore[no-untyped-def]
    h = register(client, _email())
    pip = _make_character(client, h, "Pip")
    drain(worker)
    body = {"topic": "A fox who is afraid of the dark", "story_kind": "fiction", "character_ids": [pip["id"]],
            "duration_seconds": 30}  # fmt: skip
    project = client.post("/api/v1/projects", json=body, headers=h).json()
    assert project["character_ids"] == [pip["id"]]
    assert project["settings"]["story_kind"] == "fiction" and project["settings"]["visual_style"] == "animation_3d"
    drain(worker)
    script = db.scalar(select(ScriptVersion).where(ScriptVersion.project_id == uuid.UUID(project["id"])))
    assert script is not None and script.brief["sources"] == []  # made-up stories are never researched
    scenes = db.scalars(select(Scene).where(Scene.project_id == uuid.UUID(project["id"]))).all()
    assert any("Pip" in s.characters for s in scenes)
    assert not any(s.visual_type in ("historical_map", "timeline", "infographic") for s in scenes)


def test_pasted_story_word_for_word(client, worker, db) -> None:  # type: ignore[no-untyped-def]
    h = register(client, _email())
    story = ("Mina found a key in the snow. It was warm, as if someone had just dropped it. She followed the footprints "
             "to a door in the old oak tree. The door opened onto summer. Mina stepped inside and smiled.")  # fmt: skip
    body = {"story_text": story, "story_kind": "fiction", "use_exact_words": True}
    project = client.post("/api/v1/projects", json=body, headers=h).json()
    assert project["topic"].startswith("Mina found a key") and project["source_text"] == story
    drain(worker)
    scenes = db.scalars(select(Scene).where(Scene.project_id == uuid.UUID(project["id"])).order_by(Scene.position)).all()
    assert " ".join(" ".join(s.narration for s in scenes).split()) == " ".join(story.split())


def test_idea_or_story_is_required(client) -> None:  # type: ignore[no-untyped-def]
    h = register(client, _email())
    assert client.post("/api/v1/projects", json={"story_kind": "fiction"}, headers=h).status_code == 422


def test_verbatim_story_keeps_every_word() -> None:
    text = "One. Two is here! Three? Four and five. Six."
    draft = verbatim_story(text, "funny")
    assert draft.to_script().full_text.split() == text.split()
    assert draft.claims == [] and draft.music_mood.value == "uplifting"


def test_find_in_cast_matches_first_names() -> None:
    cast = [Character(name="Captain Mira Vale", description="", visual_style="anime", seed=1, user_id=uuid.uuid4()),
            Character(name="Bolt", description="", visual_style="anime", seed=2, user_id=uuid.uuid4())]  # fmt: skip
    assert [c.name for c in find_in_cast(cast, ["captain", "bolt"])] == ["Captain Mira Vale", "Bolt"]
    assert find_in_cast(cast, ["nobody"]) == []


def test_procedural_restyles_reference_photo() -> None:
    out = ProceduralImageProvider().generate_image(ImageRequest("x", "", 128, 160, 1, init_image=_photo(), strength=0.5))
    assert (out.width, out.height, out.model) == (128, 160, "procedural-cartoon")


def test_failed_portrait_marks_character_failed(client, worker, db, monkeypatch) -> None:  # type: ignore[no-untyped-def]
    h = register(client, _email())
    pip = _make_character(client, h, "Pip")

    def boom(*_args, **_kwargs):  # type: ignore[no-untyped-def]
        raise RuntimeError("model crashed")

    monkeypatch.setattr("app.workers.handlers.draw_portrait", boom)
    jobs = db.scalars(select(GenerationJob).where(GenerationJob.user_id == db.get(Character, uuid.UUID(pip["id"])).user_id)).all()
    for job in jobs:
        job.max_attempts = 1  # no retry: the failure must surface on the character straight away
    db.commit()
    drain(worker)
    db.expire_all()
    assert all(db.get(GenerationJob, j.id).status == JobStatus.FAILED.value for j in jobs)
    character = db.get(Character, uuid.UUID(pip["id"]))
    assert character.status == "failed" and "model crashed" in (character.last_error or "")


def test_cast_named_in_a_scene_is_tagged_even_when_the_model_forgot() -> None:
    from app.application.story_director import StoryDirector
    from app.domain.story import SceneDraft, StoryboardDraft

    def scene(narration: str, prompt: str) -> SceneDraft:
        return SceneDraft(title="t", narration=narration, visual_type="cinematic_image", visual_description="", image_prompt=prompt,
                          camera_movement="static", transition="cut", mood="calm")  # fmt: skip

    board = StoryboardDraft(scenes=[scene("Sam baked bread.", "a bakery"), scene("The wind howled.", "close-up of Sam"),
                                    scene("A samurai walked by.", "street")])  # fmt: skip
    tagged = StoryDirector.tag_cast(board, ("Sam",))
    assert [s.characters for s in tagged.scenes] == [["Sam"], ["Sam"], []]


def test_long_kinetic_lines_are_rebroken_into_short_phrases() -> None:
    from app.application.direction import polish_scene
    from app.domain.story import SceneDraft, VisualData

    long_line = "A giant storm threatened to cancel the whole town festival that night"
    draft = SceneDraft(title="t", narration=long_line, visual_type="kinetic_typography", visual_description="", image_prompt="",
                       camera_movement="static", transition="cut", mood="calm",
                       visual_data=VisualData(kinetic_lines=[long_line]))  # fmt: skip
    lines = polish_scene(draft, "cartoon", 0, None).visual_data.kinetic_lines
    assert len(lines) > 1 and all(len(x.split()) <= 6 for x in lines)
