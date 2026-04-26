import { and, desc, eq, gte, inArray, isNull, lt, or, sql } from "drizzle-orm";

import { db, foundationReadingsTable } from "@workspace/db";

import type { FoundationAuditReport, ForbiddenHit } from "./audit";

/**
 * The shape an operator needs for triage on a single failed Foundation
 * generation. Mirrors the subset of fields the admin route exposes —
 * pass/fail, word count, retried, forbidden hits (with offending snippets),
 * advisories, plus the row-level error message — so the digest email is a
 * faithful "everything you'd see in the dashboard" snapshot per row.
 */
export interface DigestItem {
  id: string;
  clerkUserId: string;
  chartHash: string;
  status: "ready" | "generating" | "error";
  passed: boolean | null;
  retried: boolean;
  attemptCount: number;
  wordCount: number;
  model: string | null;
  /** Top-level error message (set when generation threw). */
  error: string | null;
  /** Gate-failure reasons (length envelope, missing sections, etc.). */
  reasons: string[];
  /** Per-section length advisories (warnings, not gate-failing). */
  advisories: string[];
  forbiddenHits: ForbiddenHit[];
  uncitedSectionKeys: string[];
  missingSectionKeys: string[];
  updatedAt: Date;
}

export interface DigestWindow {
  /** Inclusive lower bound on `updatedAt`. */
  since: Date;
  /** Exclusive upper bound — the moment the digest was assembled. */
  until: Date;
}

export interface FoundationFailureDigest {
  window: DigestWindow;
  /** Failed-after-retry rows in the window, newest first. */
  items: DigestItem[];
  /** Cheap summary numbers callers (and the email subject) can use. */
  totals: {
    failures: number;
    /**
     * Failures whose audit recorded `passed: false`. Distinct from `failures`
     * because non-gate failures (Anthropic outage, parse exception) land as
     * `status='error'` with a null audit and therefore shouldn't be counted
     * as "the model said something it shouldn't have".
     */
    gateFailures: number;
    /** Failures whose first attempt threw and there was no retry to fall back on. */
    nonGateFailures: number;
    forbiddenHits: number;
    advisories: number;
  };
}

/**
 * Pull the audit-report fields we want in the digest, defending against rows
 * with malformed or missing audit JSON (legacy rows; non-gate failures).
 */
function readAudit(raw: unknown): {
  passed: boolean | null;
  reasons: string[];
  advisories: string[];
  forbiddenHits: ForbiddenHit[];
  uncitedSectionKeys: string[];
  missingSectionKeys: string[];
  totalWordCount: number | null;
} {
  const empty = {
    passed: null,
    reasons: [] as string[],
    advisories: [] as string[],
    forbiddenHits: [] as ForbiddenHit[],
    uncitedSectionKeys: [] as string[],
    missingSectionKeys: [] as string[],
    totalWordCount: null,
  };
  if (!raw || typeof raw !== "object") return empty;
  const r = raw as Partial<FoundationAuditReport>;
  return {
    passed: typeof r.passed === "boolean" ? r.passed : null,
    reasons: Array.isArray(r.reasons) ? (r.reasons as string[]) : [],
    advisories: Array.isArray(r.advisories) ? (r.advisories as string[]) : [],
    forbiddenHits: Array.isArray(r.forbiddenHits)
      ? (r.forbiddenHits as ForbiddenHit[])
      : [],
    uncitedSectionKeys: Array.isArray(r.uncitedSectionKeys)
      ? (r.uncitedSectionKeys as string[])
      : [],
    missingSectionKeys: Array.isArray(r.missingSectionKeys)
      ? (r.missingSectionKeys as string[])
      : [],
    totalWordCount:
      typeof r.totalWordCount === "number" ? r.totalWordCount : null,
  };
}

export interface BuildDigestOptions {
  /**
   * When true (the default), exclude rows whose `digest_notified_at` is
   * already greater than or equal to `updated_at` — i.e. rows that were
   * already reported in a prior successfully-sent digest and have not been
   * regenerated since. This is what makes the digest strictly incremental
   * across consecutive cron runs even when the cron fires more frequently
   * than the lookback window.
   *
   * Set to false for ad-hoc operator triage runs where the operator wants
   * to see the full window regardless of prior notification.
   */
  applyWatermark?: boolean;
}

/**
 * Assemble the failure digest for the rolling window
 * `[now - lookbackHours, now)`.
 *
 * "Failed-after-retry" here means `status='error'` — that's the terminal
 * state the foundation service writes when *both* the first attempt and the
 * one-and-only retry failed the audit, OR when an attempt threw outside the
 * gate (Anthropic outage, parse exception). Both are operator-visible
 * regressions worth surfacing, so we don't filter further.
 *
 * When `applyWatermark` is true (default), rows that already appeared in a
 * prior successfully-sent digest are excluded so each failed row is reported
 * at most once per generation attempt. See `BuildDigestOptions`.
 */
export async function buildFoundationFailureDigest(
  now: Date,
  lookbackHours: number,
  opts: BuildDigestOptions = {},
): Promise<FoundationFailureDigest> {
  const applyWatermark = opts.applyWatermark ?? true;
  const since = new Date(now.getTime() - lookbackHours * 60 * 60 * 1000);
  const conditions = [
    eq(foundationReadingsTable.status, "error"),
    gte(foundationReadingsTable.updatedAt, since),
  ];
  if (applyWatermark) {
    // Un-notified for the current revision: either we've never sent for this
    // row, or the row has been regenerated since we last sent (which bumps
    // `updated_at` past the watermark via the `$onUpdate` hook).
    const watermarkClause = or(
      isNull(foundationReadingsTable.digestNotifiedAt),
      lt(
        foundationReadingsTable.digestNotifiedAt,
        foundationReadingsTable.updatedAt,
      ),
    );
    if (watermarkClause) conditions.push(watermarkClause);
  }
  const rows = await db
    .select({
      id: foundationReadingsTable.id,
      clerkUserId: foundationReadingsTable.clerkUserId,
      chartHash: foundationReadingsTable.chartHash,
      status: foundationReadingsTable.status,
      wordCount: foundationReadingsTable.wordCount,
      model: foundationReadingsTable.model,
      error: foundationReadingsTable.error,
      retried: foundationReadingsTable.retried,
      attemptCount: foundationReadingsTable.attemptCount,
      auditReport: foundationReadingsTable.auditReport,
      updatedAt: foundationReadingsTable.updatedAt,
    })
    .from(foundationReadingsTable)
    .where(and(...conditions))
    .orderBy(desc(foundationReadingsTable.updatedAt));

  const items: DigestItem[] = rows.map((row) => {
    const audit = readAudit(row.auditReport);
    // Prefer the audit's totalWordCount when present — same precedence the
    // admin route uses, so the digest and the dashboard agree on the
    // "honest" word count for a rejected reading.
    const wordCount =
      typeof audit.totalWordCount === "number"
        ? audit.totalWordCount
        : row.wordCount;
    return {
      id: row.id,
      clerkUserId: row.clerkUserId,
      chartHash: row.chartHash,
      status: row.status as "ready" | "generating" | "error",
      passed: audit.passed,
      retried: row.retried,
      attemptCount: row.attemptCount,
      wordCount,
      model: row.model,
      error: row.error,
      reasons: audit.reasons,
      advisories: audit.advisories,
      forbiddenHits: audit.forbiddenHits,
      uncitedSectionKeys: audit.uncitedSectionKeys,
      missingSectionKeys: audit.missingSectionKeys,
      updatedAt: row.updatedAt,
    };
  });

  let gateFailures = 0;
  let nonGateFailures = 0;
  let forbiddenHits = 0;
  let advisories = 0;
  for (const it of items) {
    if (it.passed === false) gateFailures += 1;
    if (it.passed === null) nonGateFailures += 1;
    forbiddenHits += it.forbiddenHits.length;
    advisories += it.advisories.length;
  }

  return {
    window: { since, until: now },
    items,
    totals: {
      failures: items.length,
      gateFailures,
      nonGateFailures,
      forbiddenHits,
      advisories,
    },
  };
}

/**
 * Advance the per-row digest watermark for the given foundation_readings IDs
 * after a successful digest send. Subsequent watermarked digest runs will
 * skip these rows until they are regenerated (which bumps `updated_at` past
 * `digest_notified_at`).
 *
 * Crucially, this update preserves `updated_at` by setting it explicitly to
 * its current value — bypassing the column's `$onUpdate` hook. If we let
 * `updated_at` advance, the watermark would always equal `updated_at` and
 * the regeneration check (`updated_at > digest_notified_at`) would never
 * re-fire on real failures. Pinning `updated_at` keeps the row legible to
 * `buildFoundationFailureDigest` as "notified at T, last regenerated at T'
 * where T' is unchanged".
 *
 * No-op for an empty `ids` array so callers don't have to guard.
 */
export async function markFoundationDigestNotified(
  ids: readonly string[],
  now: Date,
): Promise<void> {
  if (ids.length === 0) return;
  await db
    .update(foundationReadingsTable)
    .set({
      digestNotifiedAt: now,
      updatedAt: sql`${foundationReadingsTable.updatedAt}`,
    })
    .where(inArray(foundationReadingsTable.id, ids as string[]));
}
