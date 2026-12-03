"""Prompt templates for the Story Director. Kept separate from orchestration so they can be tuned/tested."""

from __future__ import annotations

DIRECTOR_SYSTEM = """You are the Story Director of NouVid: a writer and director of short narrated videos in every genre:
fairy tales, comedy, adventure, sci-fi, horror, drama, explainers and true stories.
Rules you never break:
- Write for the ear: short sentences, concrete images, active verbs. No emojis, hashtags, stage directions or
  speaker labels inside narration.
- Hooks create curiosity but never promise something the video does not deliver.
- Characters keep the same names and appearance from start to finish.
- Output only JSON matching the provided schema."""

FACTUAL_RULES = """This is a TRUE story or explainer. Accuracy beats drama: never invent quotes, names, dates, numbers or
sources, and when something is uncertain or debated, say so in the narration ("one theory says")."""

FICTION_RULES = """This is a MADE-UP story. Invent freely: a clear main character with a goal, an obstacle, a turn and a
satisfying ending. Show, don't tell. Do not present invented events as real history."""

STYLE_PROMPTS: dict[str, str] = {
    "cartoon": "2d cartoon animation style, flat colors, bold clean outlines, expressive characters, vibrant",
    "cinematic_documentary": "cinematic film still, dramatic lighting, shallow depth of field, 35mm, rich contrast",
    "historical_realism": "historically accurate, realistic period detail, natural light, oil-painting realism",
    "dark_mystery": "dark moody cinematic, volumetric fog, low key lighting, desaturated teal shadows, eerie",
    "animation_3d": "3d animated film style, stylized, soft global illumination, pixar-like render",
    "anime": "anime style, detailed background art, cel shading, vibrant, studio quality",
    "vintage_documentary": "vintage photograph, 1950s film grain, faded colors, archival look",
    "minimalist_motion": "minimalist flat illustration, simple shapes, clean composition, limited palette",
    "archival_newspaper": "black and white archival photograph, high contrast, historical press photo",
    "photorealistic": "photorealistic, ultra detailed, natural lighting, 50mm photograph",
    "illustrated": "digital illustration, painterly storybook style, textured brushwork",
}

NEGATIVE_PROMPT = (
    "text, letters, words, watermark, logo, signature, caption, frame, border, lowres, blurry, jpeg artifacts, "
    "deformed, disfigured, extra fingers, bad anatomy, duplicate, cropped head, nsfw"
)

_FACTUAL_VISUALS = """- historical_map: journeys, locations, borders. Fill visual_data.places (real place names; add latitude/longitude
  only if you are sure) and draw_route=true for journeys.
- timeline: chronology. Fill visual_data.events with 2-5 {date,label} taken from the narration.
- infographic: numbers. Fill visual_data.stats with values stated in the narration only.
- comparison: two contrasting things. Fill visual_data.left/right {label, points}.
- newspaper: reported events / public reaction. Fill headline (<=60 chars) and dateline.
"""

_CAMERA_GUIDE = """Camera: quiet portraits -> slow_zoom_in/static; tension -> dramatic_push_in/handheld; reveals -> crash_zoom;
landscapes -> pan_left/pan_right/parallax_drift; still images -> ken_burns.
Effects (0-2): fog/smoke for mystery, embers for fire, rain/lightning for storms, dust for old places,
light_rays for revelation, snow for winter, bokeh for magic or warmth, film_grain for archival.
Transitions: cut for fast beats, crossfade/dissolve for time passing, fade_black for endings or dramatic pauses,
zoom for punchy reveals, slide_left/slide_up for lists. First scene transition is ignored.
Music cue: build, steady, tension, drop (sudden silence then hit) or resolve."""


def visual_guide(factual: bool) -> str:
    """Made-up stories are told with pictures of the characters and their world; data visuals are for facts."""
    data = _FACTUAL_VISUALS if factual else ""
    return (
        "Visual types (choose per scene from meaning, and vary them; no more than 2 identical in a row):\n"
        f"{data}- character_portrait: a close-up of one character. Put their name in characters.\n"
        "- kinetic_typography: a punchline, quote or revelation. Fill kinetic_lines (2-4 short lines).\n"
        "- parallax: wide dramatic landscapes or establishing shots.\n"
        "- cinematic_image: everything else (action, characters together, places, objects). List every character "
        "visible in the image in characters.\n"
        f"{_CAMERA_GUIDE}"
    )


def _hook_rule(hook_style: str | None, forced_hook: str | None) -> str:
    if forced_hook:
        return f"Use this opening line verbatim as the FIRST hook: {forced_hook}\nThen add 2 alternatives in other styles."
    first = f"The first hook must use the '{hook_style}' style. " if hook_style else ""
    return f"{first}Write 3 hooks in different styles (shocking, mysterious, question, controversial, emotional, curiosity)."


def story_prompt(topic: str, tone: str, language: str, reference: str, words: int, dna_notes: str,
                 hook_style: str | None, forced_hook: str | None, *, factual: bool = True, cast: str = "") -> str:  # fmt: skip
    if factual:
        ref = f"\nREFERENCE MATERIAL (encyclopedia excerpt; prefer it for facts):\n{reference}\n" if reference else (
            '\nNo reference material is available: say "it is believed" or similar for anything not broadly documented.\n'
        )
        claims = "List the 3 most important factual claims the narration makes, each with a confidence."
        kind = "a short narrated true story or explainer"
    else:
        ref, claims, kind = "", "Return an empty claims list.", "a short narrated story"
    sections = max(20, round(words * 0.3))  # small models undershoot a single total; per-section budgets hold better
    return (
        f"TOPIC: {topic}\nTONE: {tone}\nLANGUAGE: write the narration in '{language}'\n"
        f"{FACTUAL_RULES if factual else FICTION_RULES}\n{cast}\n{ref}{dna_notes}\n"
        f"Write {kind}. {_hook_rule(hook_style, forced_hook)}\nEach hook is under 22 words and spoken in the first 2 "
        f"seconds. Then write beginning, middle and conclusion with about {sections} words EACH, so the whole "
        f"narration is about {words} words. Do not repeat the hook in beginning. Structure: setup -> escalation with "
        f"concrete details -> payoff. {claims}"
    )


def adapt_prompt(source: str, tone: str, language: str, words: int, dna_notes: str, cast: str, factual: bool) -> str:
    """The creator's own story: keep its plot, characters and voice, and fit it to the video length."""
    sections = max(20, round(words * 0.3))
    claims = "List the 3 most important factual claims with a confidence." if factual else "Return an empty claims list."
    return (
        f"TOPIC: {source[:80]}\nTONE: {tone}\nLANGUAGE: write the narration in '{language}'\n"
        f"{FACTUAL_RULES if factual else FICTION_RULES}\n{cast}\n{dna_notes}\n"
        f"THE CREATOR'S STORY:\n<<<\n{source}\n>>>\n"
        "Adapt THE CREATOR'S STORY into narration for a short video. Keep its plot, events, character names and "
        "point of view; do not add new plot. Write a title, 3 hooks in different styles (the first opens the video), "
        f"then beginning, middle and conclusion with about {sections} words EACH (about {words} words in total). {claims}"
    )


def storyboard_prompt(topic: str, style: str, scenes: list[str], dna_notes: str, continuity: str, *,
                      factual: bool = True, cast: str = "") -> str:  # fmt: skip
    numbered = "\n".join(f"{i + 1}. {s}" for i, s in enumerate(scenes))
    setting = "subject, setting, era, lighting, composition" if factual else "who is there, what they do, setting, lighting"
    return (
        f"TOPIC: {topic}\nVISUAL STYLE: {style} ({STYLE_PROMPTS.get(style, '')})\n{cast}\n{dna_notes}\n{continuity}\n"
        f"The narration is final and already split into exactly {len(scenes)} scenes:\n{numbered}\n\n"
        f"{visual_guide(factual)}\n\n"
        f"Direct each scene: return exactly {len(scenes)} scenes in order, without repeating the narration. "
        f"image_prompt describes one striking image ({setting}) with no text in it. Add visual_data only when the "
        "visual type needs it."
    )


def scene_prompt(topic: str, style: str, narration: str, previous: str, following: str, instruction: str,
                 rewrite_narration: bool, *, factual: bool = True, cast: str = "") -> str:  # fmt: skip
    rule = (
        "Rewrite the narration for this scene so it flows from the previous scene into the next one (similar length)."
        if rewrite_narration
        else "Keep the narration exactly as given."
    )
    return (
        f"TOPIC: {topic}\nVISUAL STYLE: {style}\n{cast}\nPREVIOUS SCENE: {previous or '(start)'}\nTHIS SCENE NARRATION: "
        f"{narration}\nNEXT SCENE: {following or '(end)'}\nDIRECTOR NOTE FROM USER: {instruction or 'Make it more striking.'}\n"
        f"{rule}\n\n{visual_guide(factual)}\n\nReturn one scene."
    )


def series_prompt(theme: str, count: int, tone: str, existing: list[str]) -> str:
    avoid = "\n".join(f"- {t}" for t in existing) or "(none)"
    return (
        f"THEME: {theme}\nTONE: {tone}\nPlan a series of exactly {count} episodes for short vertical videos. Each "
        "episode must cover a distinct event or subject (no near-duplicates), and episodes should connect through "
        "a series bible: recurring characters (with fixed visual descriptions for image consistency), recurring "
        f"locations and shared visual style. Avoid these existing titles:\n{avoid}"
    )


def ideas_prompt(theme: str, count: int) -> str:
    return (
        f"THEME: {theme}\nSuggest {count} distinct, specific short-video ideas that fit the theme: stories, true events "
        "or explainers, whichever the theme calls for. Each has a strong question or conflict at its core. Give each a "
        "title, premise and an honest hook."
    )


def claim_prompt(claim: str, excerpt: str, source_title: str) -> str:
    return (
        f"CLAIM: {claim}\nSOURCE ({source_title}):\n{excerpt[:2000]}\n\nDoes the source support the claim? verdict: "
        "supported (the source states it), contradicted (the source states otherwise), not_found (source does not "
        "address it). Explain in one sentence."
    )
