/**
 * Loads `.env.test` from the repo root and exposes the suite's environment
 * configuration as typed constants, read once here rather than re-read
 * ad hoc by every file that needs a base URL or a Test User's credentials.
 *
 * `assertEnv()` runs eagerly at module load (Requirement 1.5, design.md
 * Correctness Property 5): any file that imports this module — starting
 * with `playwright.config.ts`, the first thing Playwright loads — fails
 * fast if a required `.env.test` variable is missing, before any browser
 * or `webServer` process starts.
 */

import path from "path";
import dotenv from "dotenv";

dotenv.config({ path: path.resolve(__dirname, "../../.env.test") });

export interface TestUserCredentials {
  email: string;
  password: string;
}

const REQUIRED_ENV_VARS = [
  "TEST_USER_EMAIL",
  "TEST_USER_PASSWORD",
  "TEST_MEMBER_EMAIL",
  "TEST_MEMBER_PASSWORD",
  "TEST_VIEWER_EMAIL",
  "TEST_VIEWER_PASSWORD",
] as const;

export function assertEnv(): void {
  for (const name of REQUIRED_ENV_VARS) {
    if (!process.env[name]) {
      throw new Error(
        `Missing required .env.test variable: ${name}. See .env.test's own header comment for what to set it to.`
      );
    }
  }
}

assertEnv();

export const BASE_URL = process.env.E2E_BASE_URL ?? "http://localhost:3000";
export const API_BASE_URL = process.env.E2E_API_BASE_URL ?? "http://localhost:5050";

export const OWNER_CREDENTIALS: TestUserCredentials = {
  email: process.env.TEST_USER_EMAIL!,
  password: process.env.TEST_USER_PASSWORD!,
};

export const MEMBER_CREDENTIALS: TestUserCredentials = {
  email: process.env.TEST_MEMBER_EMAIL!,
  password: process.env.TEST_MEMBER_PASSWORD!,
};

export const VIEWER_CREDENTIALS: TestUserCredentials = {
  email: process.env.TEST_VIEWER_EMAIL!,
  password: process.env.TEST_VIEWER_PASSWORD!,
};
