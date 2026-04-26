import { and, desc, eq, gte } from "drizzle-orm";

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

/**
 * Assemble the failure digest for the rolling window
 * `[now - lookbackHours, now)`.
 *
 * "Failed-after-retry" here means `status='error'` — that's the terminal
 * state the foundation service writes when *both* the first attempt and the
 * one-and-only retry failed the audit, OR when an attempt threw outside the
 * gate (Anthropic outage, parse exception). Both are operator-visible
 * regressions worth surfacing, so we don't filter further.
 */
export async function buildFoundationFailureDigest(
  now: Date,
  lookbackHours: number,
): Promise<FoundationFailureDigest> {
  const since = new Date(now.getTime() - lookbackHours * 60 * 60 * 1000);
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
    .where(
      and(
        eq(foundationReadingsTable.status, "error"),
        gte(foundationReadingsTable.updatedAt, since),
      ),
    )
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
