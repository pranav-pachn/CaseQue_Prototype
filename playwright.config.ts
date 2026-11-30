import os from "node:os";
import path from "node:path";
import { defineConfig, devices } from "@playwright/test";

if (!process.env.CASEQUE_E2E_DB_PATH) {
  process.env.CASEQUE_E2E_DB_PATH = path.join(
    os.tmpdir(),
    `casecue-e2e-${Date.now()}.db`
  );
}

const e2eDbPath = process.env.CASEQUE_E2E_DB_PATH;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 45_000,
  use: {
    baseURL: "http://127.0.0.1:3100",
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: {
    command: "npx next dev -p 3100",
    url: "http://127.0.0.1:3100/api/health",
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      CASEQUE_DB_PATH: e2eDbPath,
      LLM_PROVIDER: "mock",
      SARVAM_API_KEY: "",
    },
  },
});
