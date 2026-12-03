"""Application settings, loaded from environment variables (prefix ``NOUVID_``) and ``.env``."""

from __future__ import annotations

import secrets
import sys
from enum import StrEnum
from functools import lru_cache
from pathlib import Path
from typing import Annotated

from pydantic import Field, SecretStr, field_validator, model_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict

BACKEND_ROOT = Path(__file__).resolve().parents[2]


class AppEnv(StrEnum):
    DEVELOPMENT = "development"
    TEST = "test"
    PRODUCTION = "production"


class AuthMode(StrEnum):
    LOCAL = "local"
    SUPABASE = "supabase"


class StorageBackendKind(StrEnum):
    LOCAL = "local"
    R2 = "r2"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_prefix="NOUVID_",
        env_file=(BACKEND_ROOT.parent / ".env", BACKEND_ROOT / ".env"),
        extra="ignore",
    )

    app_env: AppEnv = AppEnv.DEVELOPMENT
    app_name: str = "NouVid"
    public_api_url: str = "http://127.0.0.1:8010"
    log_level: str = "INFO"

    database_url: str = f"sqlite:///{(BACKEND_ROOT / 'var' / 'nouvid.db').as_posix()}"

    auth_mode: AuthMode = AuthMode.LOCAL
    # Empty means "generate one": a random secret is created once and kept in var/jwt-secret (git-ignored), so
    # no installation ever signs tokens with a value published in the source code. Production must set it.
    jwt_secret: SecretStr = SecretStr("")
    access_token_minutes: int = 15
    refresh_token_days: int = 14
    supabase_url: str | None = None
    supabase_jwt_audience: str = "authenticated"

    cors_origins: Annotated[list[str], NoDecode] = Field(
        default_factory=lambda: ["http://localhost:5173", "http://127.0.0.1:5173"]
    )

    storage_backend: StorageBackendKind = StorageBackendKind.LOCAL
    storage_root: Path = BACKEND_ROOT / "var" / "storage"
    work_root: Path = BACKEND_ROOT / "var" / "work"
    media_url_ttl_seconds: int = 3600
    r2_account_id: str | None = None
    r2_bucket: str | None = None
    r2_access_key_id: SecretStr | None = None
    r2_secret_access_key: SecretStr | None = None

    llm_provider: str = "ollama"
    ollama_url: str = "http://127.0.0.1:11434"
    ollama_model: str = "qwen3.5:4b"
    llm_timeout_seconds: float = 600.0

    # auto = OpenVINO (fast, in-process) -> ComfyUI -> procedural art; or force one of openvino | comfyui |
    # procedural | fixture.
    image_provider: str = "auto"
    openvino_model_dir: Path = BACKEND_ROOT.parent / ".runtime" / "models" / "openvino" / "lcm-dreamshaper-v7-taesd"
    openvino_device: str = "CPU"
    openvino_steps: int = 4
    openvino_guidance: float = 8.0
    comfyui_url: str = "http://127.0.0.1:8188"
    comfyui_checkpoint: str = "v1-5-pruned-emaonly.safetensors"
    comfyui_lcm_lora: str | None = "lcm-lora-sdv1-5.safetensors"
    comfyui_steps: int = 6
    comfyui_cfg: float = 1.5
    comfyui_timeout_seconds: float = 600.0

    tts_provider: str = "kokoro"
    kokoro_worker_python: Path = (
        BACKEND_ROOT.parent / "ai-engine" / "tts-worker" / ".venv"
        / ("Scripts/python.exe" if sys.platform == "win32" else "bin/python")
    )  # fmt: skip
    kokoro_worker_script: Path = BACKEND_ROOT.parent / "ai-engine" / "tts-worker" / "kokoro_worker.py"
    kokoro_model_path: Path = BACKEND_ROOT.parent / ".runtime" / "models" / "kokoro" / "kokoro-v1.0.onnx"
    kokoro_voices_path: Path = BACKEND_ROOT.parent / ".runtime" / "models" / "kokoro" / "voices-v1.0.bin"

    stt_provider: str = "faster_whisper"
    whisper_model: str = "base.en"
    whisper_compute_type: str = "int8"

    research_enabled: bool = True
    # Wikimedia's robot policy requires a reachable contact (email or URL) in the User-Agent.
    research_contact: str | None = None

    embedded_worker: bool = True
    worker_concurrency: int = 1
    job_timeout_seconds: int = 3600
    job_max_attempts: int = 2
    job_stale_after_seconds: int = 300

    max_request_bytes: int = 30 * 1024 * 1024
    max_upload_bytes: int = 25 * 1024 * 1024
    rate_limit_per_minute: int = 120
    auth_rate_limit_per_minute: int = 20
    generation_rate_limit_per_hour: int = 30
    max_active_jobs_per_user: int = 3
    render_timeout_seconds: int = 1800
    ffmpeg_threads: int = 4

    @field_validator("cors_origins", mode="before")
    @classmethod
    def _split_origins(cls, value: object) -> object:
        if isinstance(value, str):
            return [origin.strip() for origin in value.split(",") if origin.strip()]
        return value

    @model_validator(mode="after")
    def _guard_production(self) -> Settings:
        secret = self.jwt_secret.get_secret_value()
        if self.app_env is AppEnv.PRODUCTION and len(secret) < 32:
            raise ValueError("NOUVID_JWT_SECRET must be set to a random value of 32+ characters")
        if not secret:
            self.jwt_secret = SecretStr(_local_secret(BACKEND_ROOT / "var" / "jwt-secret"))
        elif len(secret) < 32:
            raise ValueError("NOUVID_JWT_SECRET must be at least 32 characters")
        if self.app_env is AppEnv.PRODUCTION:
            if any(p.startswith("fixture") for p in (self.llm_provider, self.image_provider, self.tts_provider)):
                raise ValueError("Fixture (test) providers cannot be used in production")
            if "*" in self.cors_origins:
                raise ValueError("Wildcard CORS origins are not allowed in production")
        if self.auth_mode is AuthMode.SUPABASE and not self.supabase_url:
            raise ValueError("NOUVID_SUPABASE_URL is required when auth_mode=supabase")
        return self

    @property
    def is_sqlite(self) -> bool:
        return self.database_url.startswith("sqlite")


def _local_secret(path: Path) -> str:
    """Read this installation's signing secret, creating it (owner-readable only) on first start."""
    if path.is_file() and len(existing := path.read_text(encoding="utf-8").strip()) >= 32:
        return existing
    path.parent.mkdir(parents=True, exist_ok=True)
    secret = secrets.token_urlsafe(48)
    path.write_text(secret, encoding="utf-8")
    path.chmod(0o600)
    return secret


@lru_cache
def get_settings() -> Settings:
    return Settings()
