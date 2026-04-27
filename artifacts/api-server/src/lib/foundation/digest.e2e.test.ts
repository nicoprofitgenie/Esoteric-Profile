import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { randomUUID } from "node:crypto";

vi.mock("../resendClient", () => ({
  sendOperatorEmail: vi.fn().mockResolvedValue("msg_e2e_test"),
  getResendCredentials: vi
    .fn()
    .mockResolvedValue({ apiKey: "rk_test_e2e", from: "ops@example.com" }),
}));

import { db, foundationReadingsTable } from "@workspace/db";

import { buildFoundationFailureDigest } from "./digest";
import { runFoundationDigestOnce } from "./digestScheduler";

const TEST_USER_ID = `e2e_test_${randomUUID()}`;
const TEST_CHART_HASH = `e2e_chart_${randomUUID()}`;

async function deleteSeed(): Promise<void> {
  await db
    .delete(foundationReadingsTable)
    .where(eq(foundationReadingsTable.clerkUserId, TEST_USER_ID));
}

async function seedFailedRow(updatedAt: Date): Promise<void> {
  await deleteSeed();
  await db.insert(foundationReadingsTable).values({
    clerkUserId: TEST_USER_ID,
    chartHash: TEST_CHART_HASH,
    status: "error",
    sections: {} as Record<string, string>,
    wordCount: 4321,
    model: "claude-sonnet-4-5",
    error: "e2e seeded failure",
    auditReport: {
      passed: false,
      reasons: ["short"],
      advisories: [],
      forbiddenHits: [],
      uncitedSectionKeys: [],
      missingSectionKeys: [],
      totalWordCount: 4321,
    },
    retried: true,
    attemptCount: 2,
  });
  // Pin updatedAt to a known instant so digest windows are deterministic.
  // Setting the column explicitly bypasses the drizzle `$onUpdate` hook.
  await db
    .update(foundationReadingsTable)
    .set({ updatedAt })
    .where(eq(foundationReadingsTable.clerkUserId, TEST_USER_ID));
}

async function setUpdatedAt(updatedAt: Date): Promise<void> {
  await db
    .update(foundationReadingsTable)
    .set({ updatedAt })
    .where(eq(foundationReadingsTable.clerkUserId, TEST_USER_ID));
}

async function fetchSeedRow() {
  const rows = await db
    .select()
    .from(foundationReadingsTable)
    .where(eq(foundationReadingsTable.clerkUserId, TEST_USER_ID));
  return rows[0] ?? null;
}

describe("foundation digest e2e — watermark behavior against live Postgres", () => {
  beforeAll(async () => {
    await deleteSeed();
  });

  afterAll(async () => {
    await deleteSeed();
  });

  it("applyWatermark=true: first run includes the row, second run excludes it, regen re-includes it", async () => {
    const T_SEED = new Date("2026-01-01T10:00:00.000Z");
    const T_FIRST_RUN = new Date("2026-01-01T11:00:00.000Z");
    const T_SECOND_RUN = new Date("2026-01-01T12:00:00.000Z");
    const T_REGEN = new Date("2026-01-01T12:30:00.000Z");
    const T_THIRD_RUN = new Date("2026-01-01T13:00:00.000Z");

    await seedFailedRow(T_SEED);

    // Confirm the row qualifies before any digest run touches it.
    const preBuild = await buildFoundationFailureDigest(T_FIRST_RUN, 24, {
      applyWatermark: true,
    });
    expect(preBuild.items.some((i) => i.clerkUserId === TEST_USER_ID)).toBe(
      true,
    );

    // First run: send is mocked to succeed, so the watermark advances to
    // T_FIRST_RUN for our row.
    const first = await runFoundationDigestOnce({
      recipients: ["ops@example.com"],
      lookbackHours: 24,
      now: T_FIRST_RUN,
      applyWatermark: true,
    });
    expect(first.attempted).toBe(true);
    expect(first.sent).toBe(true);

    // Watermark must now be set on our seeded row, with updatedAt unchanged.
    const afterFirst = await fetchSeedRow();
    expect(afterFirst).not.toBeNull();
    expect(afterFirst!.digestNotifiedAt).not.toBeNull();
    expect(afterFirst!.updatedAt.getTime()).toBe(T_SEED.getTime());

    // Second build with the watermark on must drop the row.
    const secondDigest = await buildFoundationFailureDigest(T_SECOND_RUN, 24, {
      applyWatermark: true,
    });
    expect(secondDigest.items.some((i) => i.clerkUserId === TEST_USER_ID)).toBe(
      false,
    );

    // Simulate a regeneration by bumping updatedAt past the watermark.
    await setUpdatedAt(T_REGEN);
    const thirdDigest = await buildFoundationFailureDigest(T_THIRD_RUN, 24, {
      applyWatermark: true,
    });
    expect(thirdDigest.items.some((i) => i.clerkUserId === TEST_USER_ID)).toBe(
      true,
    );
  });

  it("applyWatermark=false: row appears on every consecutive run and the watermark is not advanced", async () => {
    const T_SEED = new Date("2026-01-02T10:00:00.000Z");
    const T_RUN_A = new Date("2026-01-02T11:00:00.000Z");
    const T_RUN_B = new Date("2026-01-02T12:00:00.000Z");

    await seedFailedRow(T_SEED);

    const a = await runFoundationDigestOnce({
      recipients: ["ops@example.com"],
      lookbackHours: 24,
      now: T_RUN_A,
      applyWatermark: false,
    });
    expect(a.attempted).toBe(true);
    expect(a.sent).toBe(true);

    const b = await runFoundationDigestOnce({
      recipients: ["ops@example.com"],
      lookbackHours: 24,
      now: T_RUN_B,
      applyWatermark: false,
    });
    expect(b.attempted).toBe(true);
    expect(b.sent).toBe(true);

    // Direct builds confirm both windows still surface the row — the
    // applyWatermark=false path never consumes the watermark even though
    // the send succeeded.
    const buildA = await buildFoundationFailureDigest(T_RUN_A, 24, {
      applyWatermark: false,
    });
    const buildB = await buildFoundationFailureDigest(T_RUN_B, 24, {
      applyWatermark: false,
    });
    expect(buildA.items.some((i) => i.clerkUserId === TEST_USER_ID)).toBe(true);
    expect(buildB.items.some((i) => i.clerkUserId === TEST_USER_ID)).toBe(true);

    const row = await fetchSeedRow();
    expect(row).not.toBeNull();
    expect(row!.digestNotifiedAt).toBeNull();
    expect(row!.updatedAt.getTime()).toBe(T_SEED.getTime());
  });
});
