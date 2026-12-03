import { defineConfig, devices } from "@playwright/test";

// End-to-end tests run the real FastAPI backend + worker in TEST MODE (deterministic stand-in AI providers,
// real render engine and FFmpeg) against the Vite dev server.
// Each run gets a fresh database and storage folder (backend/var is git-ignored).
const run = `./var/e2e/${Date.now()}`;
const backend = process.platform === "win32" ? "..\\backend\\.venv\\Scripts\\python.exe" : "../backend/.venv/bin/python";

export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 240_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: { baseURL: "http://127.0.0.1:5199", trace: "retain-on-failure", ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } },
  webServer: [
    {
      command: `${backend} -m uvicorn app.main:app --host 127.0.0.1 --port 8100`,
      cwd: "../backend",
      url: "http://127.0.0.1:8100/api/v1/health",
      reuseExistingServer: false,
      timeout: 120_000,
      env: {
        NOUVID_APP_ENV: "development",
        NOUVID_DATABASE_URL: `sqlite:///${run}/e2e.db`,
        NOUVID_STORAGE_ROOT: `${run}/storage`,
        NOUVID_WORK_ROOT: `${run}/work`,
        NOUVID_PUBLIC_API_URL: "http://127.0.0.1:8100",
        NOUVID_CORS_ORIGINS: "http://127.0.0.1:5199",
        NOUVID_LLM_PROVIDER: "fixture",
        NOUVID_IMAGE_PROVIDER: "fixture",
        NOUVID_TTS_PROVIDER: "fixture",
        NOUVID_STT_PROVIDER: "fixture",
        NOUVID_RESEARCH_ENABLED: "false",
        NOUVID_EMBEDDED_WORKER: "true",
        NOUVID_RATE_LIMIT_PER_MINUTE: "2000",
      },
    },
    {
      command: "npx vite --port 5199 --strictPort",
      url: "http://127.0.0.1:5199",
      reuseExistingServer: false,
      timeout: 60_000,
      env: { VITE_API_URL: "http://127.0.0.1:8100" },
    },
  ],
});
