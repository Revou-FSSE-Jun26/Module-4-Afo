/**
 * The AUTH Precondition (Requirement 1): a single reusable login-and-verify
 * step, implemented once and reused by every Journey rather than duplicated
 * inline in each spec file (Requirement 1.2).
 *
 * `loginAs` always drives the real login form (Requirement 1.1) — never a
 * `storageState`/localStorage shortcut — so every Journey that uses it also
 * incidentally re-verifies login on every run. `test.extend` below exposes
 * three independent, already-authenticated `Page`s (`ownerPage`,
 * `memberPage`, `viewerPage`), each backed by its own `browser.newContext()`
 * so authenticated sessions never share storage (Requirement 1.3; design.md
 * Correctness Property 2: a Journey never acts on a `page` that hasn't
 * finished authenticating, enforced here by always awaiting the
 * dashboard-URL assertion before returning the page).
 *
 * Also exposes `cleanupBoard` (design.md "Cleanup", Correctness Property
 * 4): a Journey calls it once, right after creating its own Test Board,
 * and this fixture deletes every registered Board via the API after the
 * test body finishes — pass or fail — swallowing any error (including a
 * 404 for a Board the Journey already deleted itself, e.g. Requirement
 * 2), so a cleanup failure never fails the Journey it runs after.
 */

import { test as base, expect, type Browser, type Page } from "@playwright/test";
import { deleteBoard } from "./apiSetup";
import type { TestBoard } from "./apiSetup";
import { OWNER_CREDENTIALS, MEMBER_CREDENTIALS, VIEWER_CREDENTIALS } from "./env";
import type { TestUserCredentials } from "./env";

export async function loginAs(browser: Browser, credentials: TestUserCredentials): Promise<Page> {
  const context = await browser.newContext();
  const page = await context.newPage();

  await page.goto("/login");
  await page.getByTestId("login-email-input").fill(credentials.email);
  await page.getByTestId("login-password-input").fill(credentials.password);
  await page.getByTestId("login-submit-button").click();

  await expect(page).toHaveURL("/");

  return page;
}

export type CleanupBoard = (board: TestBoard, token: string) => void;

export interface AuthFixtures {
  ownerPage: Page;
  memberPage: Page;
  viewerPage: Page;
  cleanupBoard: CleanupBoard;
}

export const test = base.extend<AuthFixtures>({
  ownerPage: async ({ browser }, use) => {
    const page = await loginAs(browser, OWNER_CREDENTIALS);
    await use(page);
    await page.context().close();
  },
  memberPage: async ({ browser }, use) => {
    const page = await loginAs(browser, MEMBER_CREDENTIALS);
    await use(page);
    await page.context().close();
  },
  viewerPage: async ({ browser }, use) => {
    const page = await loginAs(browser, VIEWER_CREDENTIALS);
    await use(page);
    await page.context().close();
  },
  cleanupBoard: async ({ request }, use) => {
    const registry: Array<{ board: TestBoard; token: string }> = [];
    await use((board, token) => registry.push({ board, token }));
    for (const { board, token } of registry) {
      await deleteBoard(request, token, board).catch(() => {});
    }
  },
});

export { expect };
