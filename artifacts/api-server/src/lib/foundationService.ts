import { and, eq } from "drizzle-orm";
import {
  db,
  foundationReadingsTable,
  foundationAuditHistoryTable,
  type FoundationReading,
  type Profile,
} from "@workspace/db";

import { computeInsightsForProfile } from "./insights";
import {
  generateFoundationReading,
  refreshForwardSections,
  FoundationQualityGateError,
  type FoundationSections,
} from "./foundation/generate";
import type { FoundationAuditReport } from "./foundation/audit";
import { logger } from "./logger";

export interface FoundationPayload {
  status: "ready" | "generating" | "missing" | "error";
  sections: FoundationSections | null;
  wordCount: number;
  model: string | null;
  generatedAt: string | null;
  lastQuarterRef: string | null;
  error: string | null;
}

const inflight = new Map<string, Promise<void>>();

function key(profile: Profile): string {
  return `${profile.clerkUserId}:${profile.chartHash}`;
}

/** "2026-Q2" style label used to detect when sections 8+9 must refresh. */
export function currentQuarterRef(date: Date = new Date()): string {
  const y = date.getUTCFullYear();
  const q = Math.floor(date.getUTCMonth() / 3) + 1;
  return `${y}-Q${q}`;
}

export async function getFoundationFor(
  profile: Profile,
): Promise<FoundationReading | null> {
  const rows = await db
    .select()
    .from(foundationReadingsTable)
    .where(
      and(
        eq(foundationReadingsTable.clerkUserId, profile.clerkUserId),
        eq(foundationReadingsTable.chartHash, profile.chartHash),
      ),
    )
    .limit(1);
  return rows[0] ?? null;
}

async function persistGenerating(profile: Profile): Promise<void> {
  await db
    .insert(foundationReadingsTable)
    .values({
      clerkUserId: profile.clerkUserId,
      chartHash: profile.chartHash,
      status: "generating",
      sections: {} as Record<string, string>,
      wordCount: 0,
    })
    .onConflictDoUpdate({
      target: [
        foundationReadingsTable.clerkUserId,
        foundationReadingsTable.chartHash,
      ],
      set: { status: "generating", error: null },
    });
}

/**
 * Pull the audit-surface fields out of a generation result (success path) so
 * the operator triage UI can show pass/fail, retried, attempt count, and the
 * full structured audit (forbidden hits, advisories, per-section word counts)
 * without having to refetch from the LLM.
 */
function auditFieldsForSuccess(result: {
  audit: FoundationAuditReport;
  retried: boolean;
  attempts: { phase: "first" | "retry" }[];
}): {
  auditReport: FoundationAuditReport;
  retried: boolean;
  attemptCount: number;
} {
  return {
    auditReport: result.audit,
    retried: result.retried,
    attemptCount: result.attempts.length,
  };
}

/**
 * Pull the same audit-surface fields out of a thrown error. For
 * `FoundationQualityGateError` we have the full audit + attempt trail
 * (including `audit.totalWordCount`, which is the only honest word count
 * available for a rejected reading); for any other thrown error
 * (Anthropic outage, parse exception not caught by the lenient parser,
 * etc.) we fall back to nulls / zeros so operators can at least see the
 * row + the error message.
 */
function auditFieldsForFailure(err: unknown): {
  auditReport: FoundationAuditReport | null;
  retried: boolean;
  attemptCount: number;
  wordCount: number;
} {
  if (err instanceof FoundationQualityGateError) {
    return {
      auditReport: err.audit,
      retried: err.retried,
      attemptCount: err.attempts.length,
      wordCount: err.audit.totalWordCount,
    };
  }
  return { auditReport: null, retried: false, attemptCount: 0, wordCount: 0 };
}

/**
 * Append one row to `foundation_audit_history` describing this generation
 * attempt. Best-effort: a write failure here must not roll back the
 * latest-snapshot write on `foundation_readings` (which is what the user-
 * facing GET reads), so any error is logged and swallowed. The history table
 * is an operator-only triage surface — its absence degrades the triage UI but
 * does not break the product.
 */
async function recordAuditHistory(
  profile: Profile,
  row: {
    status: "ready" | "error";
    auditReport: unknown;
    retried: boolean;
    attemptCount: number;
    wordCount: number;
    model: string | null;
    error: string | null;
  },
): Promise<void> {
  try {
    await db.insert(foundationAuditHistoryTable).values({
      clerkUserId: profile.clerkUserId,
      chartHash: profile.chartHash,
      status: row.status,
      auditReport: row.auditReport,
      retried: row.retried,
      attemptCount: row.attemptCount,
      wordCount: row.wordCount,
      model: row.model,
      error: row.error,
    });
  } catch (historyErr) {
    logger.error(
      { err: historyErr, clerkUserId: profile.clerkUserId },
      "Failed to append foundation audit history row",
    );
  }
}

// Per-request Anthropic timeout for the user-facing foundation path.
// The SDK default is 10 minutes; we cap at 4 minutes so a stuck call
// surfaces an "error" state quickly enough that the user can press
// "Try Again" within a single sitting instead of staring at a spinner.
// 4 minutes still comfortably covers the observed P95 generation time
// (typically 60-120s for a single attempt with audit retry).
const FOUNDATION_REQUEST_TIMEOUT_MS = 4 * 60 * 1000;

async function runFullGeneration(profile: Profile): Promise<void> {
  try {
    const insights = computeInsightsForProfile(profile);
    const result = await generateFoundationReading(
      {
        dailyName: profile.dailyName,
        birthDate: profile.birthDate,
        birthHasTime: profile.birthHasTime,
        birthTime: profile.birthTime,
        birthLocationName: profile.birthLocationName,
        chart: insights.chart,
        numerology: insights.numerology,
        hd: insights.humanDesign,
        vedic: insights.vedic,
        jungian: insights.jungian,
        nowUtc: new Date(),
      },
      { requestTimeoutMs: FOUNDATION_REQUEST_TIMEOUT_MS },
    );
    const audit = auditFieldsForSuccess(result);
    await db
      .insert(foundationReadingsTable)
      .values({
        clerkUserId: profile.clerkUserId,
        chartHash: profile.chartHash,
        status: "ready",
        sections: result.sections as unknown as Record<string, string>,
        wordCount: result.wordCount,
        model: result.model,
        lastQuarterRef: currentQuarterRef(),
        error: null,
        auditReport: audit.auditReport,
        retried: audit.retried,
        attemptCount: audit.attemptCount,
      })
      .onConflictDoUpdate({
        target: [
          foundationReadingsTable.clerkUserId,
          foundationReadingsTable.chartHash,
        ],
        set: {
          status: "ready",
          sections: result.sections as unknown as Record<string, string>,
          wordCount: result.wordCount,
          model: result.model,
          lastQuarterRef: currentQuarterRef(),
          error: null,
          auditReport: audit.auditReport,
          retried: audit.retried,
          attemptCount: audit.attemptCount,
        },
      });
    await recordAuditHistory(profile, {
      status: "ready",
      auditReport: audit.auditReport,
      retried: audit.retried,
      attemptCount: audit.attemptCount,
      wordCount: result.wordCount,
      model: result.model,
      error: null,
    });
  } catch (err) {
    logger.error({ err }, "Foundation generation failed");
    const audit = auditFieldsForFailure(err);
    await db
      .insert(foundationReadingsTable)
      .values({
        clerkUserId: profile.clerkUserId,
        chartHash: profile.chartHash,
        status: "error",
        sections: {} as Record<string, string>,
        // For gate failures we still know the word count (the audit
        // ran on the rejected text); preserving it lets the operator
        // triage list show e.g. "4,200 words — under min" instead of
        // a misleading "0 words". Non-gate failures (Anthropic outage,
        // etc.) fall through to 0 because there is no honest count.
        wordCount: audit.wordCount,
        error: (err as Error).message,
        auditReport: audit.auditReport,
        retried: audit.retried,
        attemptCount: audit.attemptCount,
      })
      .onConflictDoUpdate({
        target: [
          foundationReadingsTable.clerkUserId,
          foundationReadingsTable.chartHash,
        ],
        set: {
          status: "error",
          // Mirror the insert so a regeneration that fails after a
          // prior ready row replaces the stale prior wordCount with
          // the new (failed) attempt's count, not leaves it dangling.
          wordCount: audit.wordCount,
          error: (err as Error).message,
          auditReport: audit.auditReport,
          retried: audit.retried,
          attemptCount: audit.attemptCount,
        },
      });
    await recordAuditHistory(profile, {
      status: "error",
      auditReport: audit.auditReport,
      retried: audit.retried,
      attemptCount: audit.attemptCount,
      wordCount: audit.wordCount,
      model: null,
      error: (err as Error).message,
    });
  }
}

async function runQuarterlyRefresh(
  profile: Profile,
  existing: FoundationReading,
): Promise<void> {
  try {
    const insights = computeInsightsForProfile(profile);
    const result = await refreshForwardSections(
      {
        dailyName: profile.dailyName,
        birthDate: profile.birthDate,
        birthHasTime: profile.birthHasTime,
        birthTime: profile.birthTime,
        birthLocationName: profile.birthLocationName,
        chart: insights.chart,
        numerology: insights.numerology,
        hd: insights.humanDesign,
        vedic: insights.vedic,
        jungian: insights.jungian,
        nowUtc: new Date(),
      },
      existing.sections as unknown as FoundationSections,
    );
    await db
      .update(foundationReadingsTable)
      .set({
        sections: result.sections as unknown as Record<string, string>,
        wordCount: result.wordCount,
        model: result.model,
        lastQuarterRef: currentQuarterRef(),
        error: null,
      })
      .where(
        and(
          eq(foundationReadingsTable.clerkUserId, profile.clerkUserId),
          eq(foundationReadingsTable.chartHash, profile.chartHash),
        ),
      );
  } catch (err) {
    logger.error({ err }, "Foundation quarterly refresh failed");
    // Leave existing sections in place; don't downgrade status.
  }
}

export async function ensureFoundation(
  profile: Profile,
): Promise<FoundationPayload> {
  const existing = await getFoundationFor(profile);

  if (existing && existing.status === "ready") {
    // Quarterly refresh check for sections 8 + 9.
    const now = currentQuarterRef();
    if (existing.lastQuarterRef !== now) {
      const k = key(profile) + ":quarterly";
      if (!inflight.has(k)) {
        const p = runQuarterlyRefresh(profile, existing).finally(() =>
          inflight.delete(k),
        );
        inflight.set(k, p);
      }
    }
    return toPayload(existing);
  }
  if (existing && existing.status === "generating") {
    return toPayload(existing);
  }
  if (existing && existing.status === "error") {
    // Hard-fail terminal state. Do NOT auto-retry — that would re-spend the
    // Anthropic budget on every GET. Regeneration must be explicit via the
    // POST /me/foundation route.
    return toPayload(existing);
  }
  // Start full generation.
  await persistGenerating(profile);
  const k = key(profile);
  if (!inflight.has(k)) {
    const p = runFullGeneration(profile).finally(() => inflight.delete(k));
    inflight.set(k, p);
  }
  return {
    status: "generating",
    sections: null,
    wordCount: 0,
    model: null,
    generatedAt: null,
    lastQuarterRef: null,
    error: null,
  };
}

export async function regenerateFoundation(
  profile: Profile,
): Promise<FoundationPayload> {
  await persistGenerating(profile);
  const k = key(profile);
  if (!inflight.has(k)) {
    const p = runFullGeneration(profile).finally(() => inflight.delete(k));
    inflight.set(k, p);
  }
  return {
    status: "generating",
    sections: null,
    wordCount: 0,
    model: null,
    generatedAt: null,
    lastQuarterRef: null,
    error: null,
  };
}

export function toPayload(row: FoundationReading): FoundationPayload {
  if (row.status === "ready") {
    return {
      status: "ready",
      sections: row.sections as unknown as FoundationSections,
      wordCount: row.wordCount,
      model: row.model,
      generatedAt: row.updatedAt.toISOString(),
      lastQuarterRef: row.lastQuarterRef,
      error: null,
    };
  }
  return {
    status: row.status as "generating" | "error",
    sections: null,
    wordCount: 0,
    model: row.model,
    generatedAt: null,
    lastQuarterRef: row.lastQuarterRef,
    error: row.error,
  };
}
