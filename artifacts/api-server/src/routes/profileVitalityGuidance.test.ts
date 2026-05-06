import { randomUUID } from "node:crypto";

import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";

import {
  deleteProfilesForUsers,
  getProfileRow,
  jsonRequest,
  setTestUser,
  startTestApp,
  type RunningTestApp,
} from "../test/dbHarness";

/**
 * Pins the tri-state contract for `vitalityGuidanceEnabled` on
 * `PUT /api/me/profile`:
 *
 *   - field OMITTED → server preserves the existing column value.
 *   - TRUE / FALSE  → writes the chosen state.
 *   - NULL          → resets the column to "never asked", which makes the
 *                     calendar's inline opt-in prompt re-appear.
 *
 * The frontend already has tests asserting what the UI sends, but those
 * cannot detect a server-side regression — e.g. a future refactor that
 * always passes `parsed.data.vitalityGuidanceEnabled ?? null` and so
 * silently clobbers the column to NULL whenever a partial-update client
 * omits the field. These tests run the real route against the real
 * `profileService.upsertProfile` and the real Postgres column, so any
 * such regression will fail loudly.
 */

let app: RunningTestApp;
const createdUserIds: string[] = [];

const previousBypass = process.env.TEST_BYPASS_AUTH;
const previousBypassUser = process.env.TEST_BYPASS_USER_ID;

beforeAll(async () => {
  app = await startTestApp();
});

afterAll(async () => {
  await deleteProfilesForUsers(createdUserIds);
  await app.close();
  if (previousBypass === undefined) {
    delete process.env.TEST_BYPASS_AUTH;
  } else {
    process.env.TEST_BYPASS_AUTH = previousBypass;
  }
  if (previousBypassUser === undefined) {
    delete process.env.TEST_BYPASS_USER_ID;
  } else {
    process.env.TEST_BYPASS_USER_ID = previousBypassUser;
  }
});

afterEach(async () => {
  // Defensive cleanup — even if a test asserted on the row mid-way, we
  // still wipe everything we created so a later re-run starts clean.
  await deleteProfilesForUsers(createdUserIds.splice(0));
});

const VALID_PROFILE_BODY = {
  dailyName: "Test User",
  birthDate: "1990-06-15",
  birthTime: "12:00",
  birthHasTime: true,
  birthLat: 40.7128,
  birthLon: -74.006,
  birthTimezone: "America/New_York",
  birthLocationName: "New York, NY",
} as const;

/**
 * Allocate a fresh, namespaced clerkUserId for one test, register it for
 * cleanup, and switch the bypass middleware to it.
 */
function newTestUser(): string {
  const userId = `test_vitality_${randomUUID()}`;
  createdUserIds.push(userId);
  setTestUser(userId);
  return userId;
}

describe("PUT /api/me/profile — vitalityGuidanceEnabled tri-state", () => {
  it("inserts NULL when the field is omitted on a brand-new profile", async () => {
    const userId = newTestUser();

    const res = await jsonRequest(
      app.baseUrl,
      "PUT",
      "/api/me/profile",
      // Note: no `vitalityGuidanceEnabled` key at all — this is the
      // default onboarding payload before the feature was added, and
      // the contract is that we land in the "never asked" state.
      VALID_PROFILE_BODY,
    );
    expect(res.status).toBe(200);

    const row = await getProfileRow(userId);
    expect(row).not.toBeNull();
    expect(row!.vitalityGuidanceEnabled).toBeNull();
  });

  it("writes TRUE through to the column on insert", async () => {
    const userId = newTestUser();

    const res = await jsonRequest(app.baseUrl, "PUT", "/api/me/profile", {
      ...VALID_PROFILE_BODY,
      vitalityGuidanceEnabled: true,
    });
    expect(res.status).toBe(200);

    const row = await getProfileRow(userId);
    expect(row!.vitalityGuidanceEnabled).toBe(true);
  });

  it("writes FALSE through to the column on insert", async () => {
    const userId = newTestUser();

    const res = await jsonRequest(app.baseUrl, "PUT", "/api/me/profile", {
      ...VALID_PROFILE_BODY,
      vitalityGuidanceEnabled: false,
    });
    expect(res.status).toBe(200);

    const row = await getProfileRow(userId);
    expect(row!.vitalityGuidanceEnabled).toBe(false);
  });

  it("preserves an existing TRUE when a later request omits the field", async () => {
    const userId = newTestUser();

    // First write: explicitly opt in.
    const first = await jsonRequest(app.baseUrl, "PUT", "/api/me/profile", {
      ...VALID_PROFILE_BODY,
      vitalityGuidanceEnabled: true,
    });
    expect(first.status).toBe(200);
    expect((await getProfileRow(userId))!.vitalityGuidanceEnabled).toBe(true);

    // Second write: a partial-update client (e.g. settings page editing
    // the daily name only) that does NOT know about the field. The
    // contract is that the column is preserved, NOT clobbered to NULL.
    const second = await jsonRequest(app.baseUrl, "PUT", "/api/me/profile", {
      ...VALID_PROFILE_BODY,
      dailyName: "Renamed User",
    });
    expect(second.status).toBe(200);

    const row = await getProfileRow(userId);
    expect(row!.dailyName).toBe("Renamed User");
    expect(row!.vitalityGuidanceEnabled).toBe(true);
  });

  it("preserves an existing FALSE when a later request omits the field", async () => {
    const userId = newTestUser();

    const first = await jsonRequest(app.baseUrl, "PUT", "/api/me/profile", {
      ...VALID_PROFILE_BODY,
      vitalityGuidanceEnabled: false,
    });
    expect(first.status).toBe(200);
    expect((await getProfileRow(userId))!.vitalityGuidanceEnabled).toBe(false);

    const second = await jsonRequest(
      app.baseUrl,
      "PUT",
      "/api/me/profile",
      VALID_PROFILE_BODY,
    );
    expect(second.status).toBe(200);

    const row = await getProfileRow(userId);
    // The "asked, said no" state must survive a partial update — otherwise
    // the calendar will start re-prompting users who already opted out.
    expect(row!.vitalityGuidanceEnabled).toBe(false);
  });

  it("flips an existing TRUE to FALSE when the client sends FALSE", async () => {
    const userId = newTestUser();

    await jsonRequest(app.baseUrl, "PUT", "/api/me/profile", {
      ...VALID_PROFILE_BODY,
      vitalityGuidanceEnabled: true,
    });

    const res = await jsonRequest(app.baseUrl, "PUT", "/api/me/profile", {
      ...VALID_PROFILE_BODY,
      vitalityGuidanceEnabled: false,
    });
    expect(res.status).toBe(200);

    const row = await getProfileRow(userId);
    expect(row!.vitalityGuidanceEnabled).toBe(false);
  });

  it("resets an existing TRUE to NULL when the client sends explicit null", async () => {
    const userId = newTestUser();

    await jsonRequest(app.baseUrl, "PUT", "/api/me/profile", {
      ...VALID_PROFILE_BODY,
      vitalityGuidanceEnabled: true,
    });
    expect((await getProfileRow(userId))!.vitalityGuidanceEnabled).toBe(true);

    const res = await jsonRequest(app.baseUrl, "PUT", "/api/me/profile", {
      ...VALID_PROFILE_BODY,
      vitalityGuidanceEnabled: null,
    });
    expect(res.status).toBe(200);

    const row = await getProfileRow(userId);
    expect(row!.vitalityGuidanceEnabled).toBeNull();
  });

  it("resets an existing FALSE to NULL when the client sends explicit null", async () => {
    const userId = newTestUser();

    await jsonRequest(app.baseUrl, "PUT", "/api/me/profile", {
      ...VALID_PROFILE_BODY,
      vitalityGuidanceEnabled: false,
    });
    expect((await getProfileRow(userId))!.vitalityGuidanceEnabled).toBe(false);

    const res = await jsonRequest(app.baseUrl, "PUT", "/api/me/profile", {
      ...VALID_PROFILE_BODY,
      vitalityGuidanceEnabled: null,
    });
    expect(res.status).toBe(200);

    const row = await getProfileRow(userId);
    // Explicit null is the "reset to never asked" signal, distinct from
    // omitting the field. The column must end up NULL, not preserved as
    // FALSE — otherwise admin/test flows can't put a profile back into
    // the inline-prompt state.
    expect(row!.vitalityGuidanceEnabled).toBeNull();
  });

  it("returns the current vitalityGuidanceEnabled value in the response payload", async () => {
    newTestUser();

    const insertRes = await jsonRequest(
      app.baseUrl,
      "PUT",
      "/api/me/profile",
      { ...VALID_PROFILE_BODY, vitalityGuidanceEnabled: true },
    );
    expect(insertRes.status).toBe(200);
    expect(
      (insertRes.body as { profile: { vitalityGuidanceEnabled: unknown } })
        .profile.vitalityGuidanceEnabled,
    ).toBe(true);

    const preserveRes = await jsonRequest(
      app.baseUrl,
      "PUT",
      "/api/me/profile",
      VALID_PROFILE_BODY,
    );
    expect(preserveRes.status).toBe(200);
    expect(
      (preserveRes.body as { profile: { vitalityGuidanceEnabled: unknown } })
        .profile.vitalityGuidanceEnabled,
    ).toBe(true);

    const resetRes = await jsonRequest(
      app.baseUrl,
      "PUT",
      "/api/me/profile",
      { ...VALID_PROFILE_BODY, vitalityGuidanceEnabled: null },
    );
    expect(resetRes.status).toBe(200);
    expect(
      (resetRes.body as { profile: { vitalityGuidanceEnabled: unknown } })
        .profile.vitalityGuidanceEnabled,
    ).toBeNull();
  });
});
