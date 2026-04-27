/**
 * Foundation audit history retention script.
 *
 * The `foundation_audit_history` table is append-only — every Foundation
 * generation attempt (one call to `runFullGeneration`) writes one row. Without
 * pruning, the table grows unbounded with no upside: operators only ever look
 * at recent history per profile, and old failures past a few months are not
 * actionable.
 *
 * This script enforces a two-axis retention policy:
 *
 *   1. Per-profile recency cap (`AUDIT_HISTORY_KEEP_PER_CHART`, default 20).
 *      We always keep the N most-recent attempts per (clerkUserId, chartHash)
 *      so the admin "history" view has stable depth even for prolific
 *      regenerators.
 *
 *   2. Failure window (`AUDIT_HISTORY_FAILURE_RETENTION_DAYS`, default 90).
 *      We additionally keep every failed attempt (status='error') whose
 *      createdAt is within the window, regardless of recency rank, so a
 *      retroactive triage / regression hunt has the full failure trail to
 *      mine.
 *
 * Anything that is NEITHER among the recent N for its chart NOR a recent
 * failure is deleted.
 *
 * Usage:
 *   pnpm --filter @workspace/api-server run prune-audit-history
 *
 * Environment overrides:
 *   AUDIT_HISTORY_KEEP_PER_CHART          (default 20)
 *   AUDIT_HISTORY_FAILURE_RETENTION_DAYS  (default 90)
 */
import { fileURLToPath } from "node:url";

import { inArray } from "drizzle-orm";

import { db, foundationAuditHistoryTable } from "@workspace/db";

export const DEFAULT_KEEP_PER_CHART = 20;
export const DEFAULT_FAILURE_RETENTION_DAYS = 90;

/** Subset of `foundation_audit_history` columns the pruner reasons about. */
export interface AuditHistoryRow {
  id: string;
  clerkUserId: string;
  chartHash: string;
  status: string;
  createdAt: Date;
}

export interface PrunePlan {
  /** IDs that must survive — recent-N union recent-failures. */
  keepIds: Set<string>;
  /** IDs that should be deleted. Order matches `rows`. */
  deleteIds: string[];
}

export interface PruneOptions {
  keepPerChart?: number;
  failureRetentionDays?: number;
  /** Reference "now" for the failure-window cutoff. Defaults to `new Date()`. */
  now?: Date;
}

export interface PruneResult {
  pruned: number;
  kept: number;
}

/**
 * Pure planner — given a snapshot of audit-history rows and the retention
 * policy, returns which IDs to keep and which to delete. Extracted so unit
 * tests can exercise the policy without a database.
 */
export function planFoundationAuditHistoryPrune(
  rows: readonly AuditHistoryRow[],
  opts: { keepPerChart: number; failureRetentionDays: number; now: Date },
): PrunePlan {
  const { keepPerChart, failureRetentionDays, now } = opts;
  const failureCutoffMs =
    now.getTime() - failureRetentionDays * 24 * 60 * 60 * 1000;

  const groups = new Map<string, AuditHistoryRow[]>();
  for (const row of rows) {
    const key = `${row.clerkUserId}\u0000${row.chartHash}`;
    let bucket = groups.get(key);
    if (!bucket) {
      bucket = [];
      groups.set(key, bucket);
    }
    bucket.push(row);
  }

  const keepIds = new Set<string>();

  for (const bucket of groups.values()) {
    bucket.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    const cap = Math.min(keepPerChart, bucket.length);
    for (let i = 0; i < cap; i += 1) {
      keepIds.add(bucket[i].id);
    }
  }

  for (const row of rows) {
    if (
      row.status === "error" &&
      row.createdAt.getTime() >= failureCutoffMs
    ) {
      keepIds.add(row.id);
    }
  }

  const deleteIds: string[] = [];
  for (const row of rows) {
    if (!keepIds.has(row.id)) deleteIds.push(row.id);
  }

  return { keepIds, deleteIds };
}

function readPositiveInt(raw: string | undefined, fallback: number): number {
  if (raw === undefined || raw === "") return fallback;
  const n = Number(raw);
  if (!Number.isFinite(n) || !Number.isInteger(n) || n < 0) return fallback;
  return n;
}

const DELETE_CHUNK = 1000;

/**
 * Execute the prune against the live drizzle pool. Returns the row counts so
 * callers (the CLI or future cron wiring) can log a summary. Safe to call
 * repeatedly — second call should report `pruned: 0`.
 */
export async function pruneFoundationAuditHistory(
  opts: PruneOptions = {},
): Promise<PruneResult> {
  const keepPerChart =
    opts.keepPerChart ??
    readPositiveInt(
      process.env.AUDIT_HISTORY_KEEP_PER_CHART,
      DEFAULT_KEEP_PER_CHART,
    );
  const failureRetentionDays =
    opts.failureRetentionDays ??
    readPositiveInt(
      process.env.AUDIT_HISTORY_FAILURE_RETENTION_DAYS,
      DEFAULT_FAILURE_RETENTION_DAYS,
    );
  const now = opts.now ?? new Date();

  const rows = await db
    .select({
      id: foundationAuditHistoryTable.id,
      clerkUserId: foundationAuditHistoryTable.clerkUserId,
      chartHash: foundationAuditHistoryTable.chartHash,
      status: foundationAuditHistoryTable.status,
      createdAt: foundationAuditHistoryTable.createdAt,
    })
    .from(foundationAuditHistoryTable);

  const plan = planFoundationAuditHistoryPrune(rows, {
    keepPerChart,
    failureRetentionDays,
    now,
  });

  let pruned = 0;
  for (let i = 0; i < plan.deleteIds.length; i += DELETE_CHUNK) {
    const slice = plan.deleteIds.slice(i, i + DELETE_CHUNK);
    await db
      .delete(foundationAuditHistoryTable)
      .where(inArray(foundationAuditHistoryTable.id, slice));
    pruned += slice.length;
  }

  return { pruned, kept: rows.length - pruned };
}

async function main(): Promise<void> {
  const result = await pruneFoundationAuditHistory();
  process.stdout.write(
    `pruned ${result.pruned} rows, kept ${result.kept} rows\n`,
  );
}

const isCliEntry = (() => {
  const entry = process.argv[1];
  if (!entry) return false;
  try {
    return entry === fileURLToPath(import.meta.url);
  } catch {
    return false;
  }
})();

if (isCliEntry) {
  main()
    .then(() => process.exit(0))
    .catch((err) => {
      // eslint-disable-next-line no-console
      console.error(err instanceof Error ? err.message : err);
      process.exit(1);
    });
}
