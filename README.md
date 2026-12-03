# NouVid

**Turn any idea, or your own story, into a finished video.** NouVid is an open-source, local-first studio for
short narrated videos in any genre: fairy tales, comedy, adventure, sci-fi, explainers and true stories. It writes
(or adapts your story), directs every scene, draws it in the look you pick (cartoon, 3D animation, anime, storybook,
cinematic or realistic), voices it, times the captions to the voice and renders an MP4 for TikTok, Reels, Shorts
or YouTube. Everything runs on your own hardware: no credits, no paywalls, no paid AI APIs.

> Renamed from NaRRAVO to NouVid on 2026-11-13 at the owner's request. No name or trademark search has been
> done for "NouVid" yet.

## What makes it different

| | |
|---|---|
| **Any kind of story** | Choose *Made-up story* (written freely, no research) or *True story or facts* (researched on Wikipedia and fact-checked). Maps, timelines and charts are only used for true stories. |
| **Your own story** | Paste a story you wrote: it is adapted to the video length keeping your plot and names, or narrated word for word with *Use my exact words*. |
| **Characters** | Build a cast once and pick them for any video. Upload a photo and it is turned into a character in the chosen style (image-to-image, run locally). Characters keep their description and seed in every scene, and close-ups are restyled from their portrait so the face stays the same. |
| **One click** | Type or paste on the Create screen, optionally pick a look and characters, press **Make my video**. Everything else has a sensible default. |
| **Cinematic engine** | Its own renderer, with 12 camera moves, depth parallax, fog, smoke, embers, rain, snow, light rays, lightning, grain, 11 transitions and per-style colour grading. Scenes are cached individually. |
| **Edit one scene** | Change a line, image or caption and only that scene is rebuilt. Assets are cached by input hash and earlier image variants can be restored. |
| **Story DNA, Series Factory, Voice studio** | Reusable channel identity; connected episodes with a series bible; 54 Kokoro voices in 9 languages. Under *More tools*. |
| **Honest audio** | An original score is composed per video from scene cues, with synthesised sound effects and narration ducking. All of it is royalty-free by construction. |

## Making a video

On **Create**, type an idea (or paste a story), choose *Made-up story* or *True story or facts*, pick a look and,
if you like, your characters, then press **Make my video**. NouVid writes, illustrates, voices, captions and edits
the video and opens it in the editor, where every scene can be changed. *Review the script before rendering* stops
after the storyboard so you can edit first. **More options** (voice, tone, music, language, templates) is one
link away.

To turn a photo into a character: **Characters → New character**, add the photo, a name and how they look, pick a
style, **Create from photo**. A portrait takes about 25 s on an 8-core CPU. Only upload photos of people who agreed.

## Quick start

```bash
# backend (Python 3.13 is installed automatically by uv)
cd backend && uv sync
uv run uvicorn app.main:app --reload            # http://127.0.0.1:8010/api/docs

# frontend
cd frontend && npm ci && npm run serve          # http://127.0.0.1:5173 (npm run dev while editing UI code)

# local AI (one-time setup, then start each session)
powershell -File infrastructure\scripts\setup-ai.ps1   # or ./infrastructure/scripts/setup-ai.sh
powershell -File infrastructure\scripts\start-ai.ps1
```

No models yet? Run the backend in lightweight mode with test stand-ins. See
[installation](docs/user-guide/installation.md).

## Stack

React 19 · Vite 8 · TypeScript 7 · Tailwind 4 · shadcn/ui · Motion · Zustand · TanStack Query ·
React Hook Form + Zod — FastAPI · Pydantic 2 · SQLAlchemy 2.1 · Alembic · PostgreSQL/SQLite — Ollama
(Qwen 3.5) · OpenVINO GenAI (LCM Dreamshaper v7 + TAESD; ComfyUI optional) · Kokoro-82M · faster-whisper — NumPy · OpenCV ·
Pillow · SciPy · FFmpeg.

## Repository layout

```
backend/            FastAPI app: api/ core/ domain/ application/ infrastructure/ media/ workers/, tests/, alembic/
frontend/           React SPA: src/app, src/features/*, src/components, src/services; tests/unit, tests/e2e
ai-engine/tts-worker/   Isolated Kokoro TTS process (GPL-3.0 because of espeak-ng)
infrastructure/     setup/start scripts, Dockerfiles, Supabase RLS policies
docs/               research, architecture, database, security, API, user guides, PROJECT_STATUS.md
```

## Documentation

* Research: [competitors](docs/research/competitor-analysis.md), [feature matrix](docs/research/feature-comparison.md),
  [opportunities](docs/research/product-opportunities.md), [positioning](docs/research/market-positioning.md),
  [technology](docs/research/technology-evaluation.md), [AI models](docs/research/ai-model-comparison.md),
  [licence audit](docs/research/license-audit.md), [free infrastructure](docs/research/free-infrastructure.md)
* [System architecture](docs/architecture/system-architecture.md) · [Generation pipeline](docs/architecture/generation-pipeline.md)
* [Database schema](docs/database/schema.md) · [API](docs/api/README.md)
* [Security architecture](docs/security/security-architecture.md) · [Threat model](docs/security/threat-model.md)
* [Installation](docs/user-guide/installation.md) · [Deployment](docs/user-guide/deployment.md)
* [Project status](docs/PROJECT_STATUS.md)

## Licences

NouVid's own code is MIT-licensed (see `LICENSE`). Third-party components keep their licences, listed in
`THIRD_PARTY_NOTICES.md`. Pay particular attention to the CreativeML OpenRAIL-M use restrictions that apply
to images generated with Stable Diffusion 1.5 and models derived from it (including the default LCM
Dreamshaper v7).
