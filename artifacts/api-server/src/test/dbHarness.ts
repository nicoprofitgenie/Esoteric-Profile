import type { AddressInfo } from "node:net";
import type { Server } from "node:http";

import { eq, inArray } from "drizzle-orm";
import { db, profilesTable } from "@workspace/db";

/**
 * Reusable DB-backed harness for request-level tests.
 *
 * Boots the real Express `app` so every layer of the production request
 * pipeline runs (cors, body parser, `requireAuth`, the route's zod schema,
 * the route handler, and any service it calls — including the actual
 * Drizzle write to Postgres). Authentication is short-circuited via the
 * `TEST_BYPASS_AUTH=1` env path baked into `requireAuth`; that flag is
 * gated to non-production NODE_ENV so it cannot leak into a deployed
 * environment.
 *
 * The harness intentionally does NOT mock `profileService` or `db` — that
 * is the whole point of this surface, since route-only tests with a mocked
 * service cannot detect a regression in the service's tri-state mapping.
 *
 * Test files are responsible for using a unique `clerkUserId` per test
 * (e.g. via `crypto.randomUUID()`) so that parallel test runs cannot
 * collide in the shared `profiles` table, and for cleaning up the rows
 * they create with `deleteProfilesForUsers` in `afterEach` / `afterAll`.
 *
 * Prerequisites:
 *   - `DATABASE_URL` must be set and point at a Postgres instance whose
 *     schema is up to date (locally this is the Replit-managed Postgres
 *     that `pnpm --filter db push` keeps in sync). Tests using this
 *     harness will fail at module import time if `DATABASE_URL` is
 *     missing, since `@workspace/db` constructs its singleton pool
 *     eagerly.
 *
 * Example usage:
 *
 *   const app = await startTestApp();
 *   afterAll(() => app.close());
 *
 *   const userId = `test_feature_${randomUUID()}`;
 *   setTestUser(userId);
 *   const res = await jsonRequest(app.baseUrl, "PUT", "/api/me/profile", body);
 *   expect(res.status).toBe(200);
 *   const row = await getProfileRow(userId);
 *   // ...assertions on `row`...
 *   await deleteProfilesForUsers([userId]);
 */

export interface RunningTestApp {
  baseUrl: string;
  close: () => Promise<void>;
}

/**
 * Start the Express app on an ephemeral loopback port and return the
 * resulting base URL. The caller MUST call `close()` in `afterAll` so the
 * vitest worker can exit cleanly.
 *
 * Sets `TEST_BYPASS_AUTH=1` so subsequent requests are auto-authenticated
 * as the user identified by `process.env.TEST_BYPASS_USER_ID` at the time
 * each request is handled. Tests can flip that env var between requests
 * to simulate different signed-in users against the same running server.
 */
export async function startTestApp(): Promise<RunningTestApp> {
  process.env.TEST_BYPASS_AUTH = "1";
  const { default: app } = await import("../app");
  const server = await new Promise<Server>((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  const addr = server.address() as AddressInfo;
  return {
    baseUrl: `http://127.0.0.1:${addr.port}`,
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      }),
  };
}

/**
 * Switch the bypassed `userId` for the next request. Equivalent to
 * "log in as a different user" for the purposes of `requireAuth`.
 */
export function setTestUser(userId: string): void {
  process.env.TEST_BYPASS_USER_ID = userId;
}

/**
 * Delete all profile rows for the given clerkUserIds. Safe to call even
 * if no row exists. Use this in `afterEach` / `afterAll` to keep the
 * shared test DB clean.
 */
export async function deleteProfilesForUsers(
  userIds: string[],
): Promise<void> {
  if (userIds.length === 0) return;
  await db
    .delete(profilesTable)
    .where(inArray(profilesTable.clerkUserId, userIds));
}

/**
 * Read the current `profiles` row for a given user, or `null` if none
 * exists. Tests use this to assert what is actually in the database
 * after a write rather than trusting the response payload alone.
 */
export async function getProfileRow(userId: string) {
  const rows = await db
    .select()
    .from(profilesTable)
    .where(eq(profilesTable.clerkUserId, userId))
    .limit(1);
  return rows[0] ?? null;
}

export interface JsonResponse {
  status: number;
  body: { error?: string } & Record<string, unknown>;
}

/**
 * Issue a JSON request against the running test server. Always sends
 * `content-type: application/json` and parses the response as JSON
 * (falling back to `{ error: <text> }` for non-JSON bodies so error
 * assertions still have something to match on).
 */
export async function jsonRequest(
  baseUrl: string,
  method: string,
  path: string,
  body?: unknown,
): Promise<JsonResponse> {
  const init: RequestInit = {
    method,
    headers: { "content-type": "application/json" },
  };
  if (body !== undefined) {
    init.body = JSON.stringify(body);
  }
  const res = await fetch(`${baseUrl}${path}`, init);
  const text = await res.text();
  let parsed: Record<string, unknown> = {};
  if (text.length > 0) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = { error: text };
    }
  }
  return { status: res.status, body: parsed };
}
