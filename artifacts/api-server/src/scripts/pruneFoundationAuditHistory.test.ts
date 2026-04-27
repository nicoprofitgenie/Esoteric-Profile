import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Mock the drizzle layer so the policy can be exercised without standing up a
// Postgres in unit tests. We capture every `delete().where(inArray(col, ids))`
// call so the test can assert exactly which IDs the script asked the DB to
// remove.
const selectRowsRef: { rows: AuditRow[] } = { rows: [] };
const deleteCalls: string[][] = [];

vi.mock("@workspace/db", () => {
  const foundationAuditHistoryTable = {
    id: { name: "id" },
    clerkUserId: { name: "clerk_user_id" },
    chartHash: { name: "chart_hash" },
    status: { name: "status" },
    createdAt: { name: "created_at" },
  };
  const db = {
    select: () => ({
      from: async () => selectRowsRef.rows,
    }),
    delete: () => ({
      where: async (clause: { ids: string[] }) => {
        deleteCalls.push(clause.ids);
      },
    }),
  };
  return { db, foundationAuditHistoryTable };
});

vi.mock("drizzle-orm", async () => {
  // Stub `inArray` so our mock `where` receives a structured object it can
  // pull the IDs out of without bringing in the real drizzle SQL builder.
  return {
    inArray: (_col: unknown, ids: string[]) => ({ ids }),
  };
});

import {
  DEFAULT_FAILURE_RETENTION_DAYS,
  DEFAULT_KEEP_PER_CHART,
  planFoundationAuditHistoryPrune,
  pruneFoundationAuditHistory,
  type AuditHistoryRow,
} from "./pruneFoundationAuditHistory";

type AuditRow = AuditHistoryRow;

const NOW = new Date("2026-04-26T12:00:00.000Z");
const ONE_DAY_MS = 24 * 60 * 60 * 1000;

function row(
  overrides: Partial<AuditRow> & Pick<AuditRow, "id" | "createdAt">,
): AuditRow {
  return {
    clerkUserId: "user_a",
    chartHash: "chart_x",
    status: "ready",
    ...overrides,
  };
}

describe("planFoundationAuditHistoryPrune", () => {
  it("keeps the N most-recent attempts per (clerkUserId, chartHash)", () => {
    const rows: AuditRow[] = [
      row({ id: "a1", createdAt: new Date(NOW.getTime() - 1 * ONE_DAY_MS) }),
      row({ id: "a2", createdAt: new Date(NOW.getTime() - 2 * ONE_DAY_MS) }),
      row({ id: "a3", createdAt: new Date(NOW.getTime() - 3 * ONE_DAY_MS) }),
      row({ id: "a4", createdAt: new Date(NOW.getTime() - 4 * ONE_DAY_MS) }),
      row({ id: "a5", createdAt: new Date(NOW.getTime() - 5 * ONE_DAY_MS) }),
    ];
    const plan = planFoundationAuditHistoryPrune(rows, {
      keepPerChart: 3,
      failureRetentionDays: 90,
      now: NOW,
    });
    expect([...plan.keepIds].sort()).toEqual(["a1", "a2", "a3"]);
    expect(plan.deleteIds.sort()).toEqual(["a4", "a5"]);
  });

  it("scopes the recency cap to each (clerkUserId, chartHash) bucket", () => {
    const rows: AuditRow[] = [
      row({
        id: "u1c1-1",
        clerkUserId: "u1",
        chartHash: "c1",
        createdAt: new Date(NOW.getTime() - 1 * ONE_DAY_MS),
      }),
      row({
        id: "u1c1-2",
        clerkUserId: "u1",
        chartHash: "c1",
        createdAt: new Date(NOW.getTime() - 2 * ONE_DAY_MS),
      }),
      row({
        id: "u1c1-3",
        clerkUserId: "u1",
        chartHash: "c1",
        createdAt: new Date(NOW.getTime() - 3 * ONE_DAY_MS),
      }),
      row({
        id: "u2c2-1",
        clerkUserId: "u2",
        chartHash: "c2",
        createdAt: new Date(NOW.getTime() - 1 * ONE_DAY_MS),
      }),
      row({
        id: "u2c2-2",
        clerkUserId: "u2",
        chartHash: "c2",
        createdAt: new Date(NOW.getTime() - 2 * ONE_DAY_MS),
      }),
    ];
    const plan = planFoundationAuditHistoryPrune(rows, {
      keepPerChart: 2,
      failureRetentionDays: 90,
      now: NOW,
    });
    // Each bucket keeps its own top 2.
    expect([...plan.keepIds].sort()).toEqual([
      "u1c1-1",
      "u1c1-2",
      "u2c2-1",
      "u2c2-2",
    ]);
    expect(plan.deleteIds).toEqual(["u1c1-3"]);
  });

  it("keeps failed attempts within the failure-retention window even when older than the recency cap", () => {
    const rows: AuditRow[] = [
      row({ id: "ok-1", createdAt: new Date(NOW.getTime() - 1 * ONE_DAY_MS) }),
      row({ id: "ok-2", createdAt: new Date(NOW.getTime() - 2 * ONE_DAY_MS) }),
      row({
        id: "old-fail-in-window",
        status: "error",
        createdAt: new Date(NOW.getTime() - 30 * ONE_DAY_MS),
      }),
      row({
        id: "old-fail-out-of-window",
        status: "error",
        createdAt: new Date(NOW.getTime() - 200 * ONE_DAY_MS),
      }),
      row({
        id: "old-success",
        status: "ready",
        createdAt: new Date(NOW.getTime() - 200 * ONE_DAY_MS),
      }),
    ];
    const plan = planFoundationAuditHistoryPrune(rows, {
      keepPerChart: 2,
      failureRetentionDays: 90,
      now: NOW,
    });
    // recent-N: ok-1, ok-2; failures-in-window: old-fail-in-window
    expect([...plan.keepIds].sort()).toEqual([
      "ok-1",
      "ok-2",
      "old-fail-in-window",
    ]);
    expect(plan.deleteIds.sort()).toEqual([
      "old-fail-out-of-window",
      "old-success",
    ]);
  });

  it("deletes nothing when every row is within the recency cap", () => {
    const rows: AuditRow[] = [
      row({ id: "x1", createdAt: new Date(NOW.getTime() - 1 * ONE_DAY_MS) }),
      row({ id: "x2", createdAt: new Date(NOW.getTime() - 2 * ONE_DAY_MS) }),
    ];
    const plan = planFoundationAuditHistoryPrune(rows, {
      keepPerChart: 20,
      failureRetentionDays: 90,
      now: NOW,
    });
    expect(plan.deleteIds).toEqual([]);
    expect([...plan.keepIds].sort()).toEqual(["x1", "x2"]);
  });

  it("treats an empty table as a no-op", () => {
    const plan = planFoundationAuditHistoryPrune([], {
      keepPerChart: DEFAULT_KEEP_PER_CHART,
      failureRetentionDays: DEFAULT_FAILURE_RETENTION_DAYS,
      now: NOW,
    });
    expect(plan.deleteIds).toEqual([]);
    expect(plan.keepIds.size).toBe(0);
  });
});

describe("pruneFoundationAuditHistory (drizzle-mocked)", () => {
  beforeEach(() => {
    selectRowsRef.rows = [];
    deleteCalls.length = 0;
  });

  afterEach(() => {
    delete process.env.AUDIT_HISTORY_KEEP_PER_CHART;
    delete process.env.AUDIT_HISTORY_FAILURE_RETENTION_DAYS;
  });

  it("issues a delete for every prunable ID and reports counts", async () => {
    selectRowsRef.rows = [
      row({ id: "keep-1", createdAt: new Date(NOW.getTime() - 1 * ONE_DAY_MS) }),
      row({ id: "keep-2", createdAt: new Date(NOW.getTime() - 2 * ONE_DAY_MS) }),
      row({ id: "drop-1", createdAt: new Date(NOW.getTime() - 3 * ONE_DAY_MS) }),
      row({ id: "drop-2", createdAt: new Date(NOW.getTime() - 4 * ONE_DAY_MS) }),
    ];

    const result = await pruneFoundationAuditHistory({
      keepPerChart: 2,
      failureRetentionDays: 90,
      now: NOW,
    });

    expect(result).toEqual({ pruned: 2, kept: 2 });
    expect(deleteCalls).toHaveLength(1);
    expect(deleteCalls[0].sort()).toEqual(["drop-1", "drop-2"]);
  });

  it("issues no delete when there is nothing to prune", async () => {
    selectRowsRef.rows = [
      row({ id: "only", createdAt: new Date(NOW.getTime() - 1 * ONE_DAY_MS) }),
    ];

    const result = await pruneFoundationAuditHistory({
      keepPerChart: 20,
      failureRetentionDays: 90,
      now: NOW,
    });

    expect(result).toEqual({ pruned: 0, kept: 1 });
    expect(deleteCalls).toEqual([]);
  });

  it("falls back to env var defaults when options are omitted", async () => {
    process.env.AUDIT_HISTORY_KEEP_PER_CHART = "1";
    process.env.AUDIT_HISTORY_FAILURE_RETENTION_DAYS = "1";
    selectRowsRef.rows = [
      row({ id: "newest", createdAt: new Date(NOW.getTime() - 1 * 60_000) }),
      row({ id: "older", createdAt: new Date(NOW.getTime() - 10 * ONE_DAY_MS) }),
    ];

    const result = await pruneFoundationAuditHistory({ now: NOW });

    expect(result).toEqual({ pruned: 1, kept: 1 });
    expect(deleteCalls.flat().sort()).toEqual(["older"]);
  });

  it("chunks large delete batches without losing IDs", async () => {
    const total = 2500;
    const rows: AuditRow[] = [];
    for (let i = 0; i < total; i += 1) {
      rows.push(
        row({
          // Distinct (clerkUserId, chartHash) per row so the recency cap
          // doesn't save any of them; only failures-in-window would, and
          // we leave them all status='ready'.
          id: `r-${i}`,
          clerkUserId: `u-${i}`,
          chartHash: `c-${i}`,
          createdAt: new Date(NOW.getTime() - 200 * ONE_DAY_MS),
        }),
      );
    }
    selectRowsRef.rows = rows;

    const result = await pruneFoundationAuditHistory({
      keepPerChart: 0,
      failureRetentionDays: 1,
      now: NOW,
    });

    expect(result).toEqual({ pruned: total, kept: 0 });
    // 2500 / 1000 = 3 chunks
    expect(deleteCalls).toHaveLength(3);
    expect(deleteCalls.flat().length).toBe(total);
    expect(new Set(deleteCalls.flat()).size).toBe(total);
  });
});
