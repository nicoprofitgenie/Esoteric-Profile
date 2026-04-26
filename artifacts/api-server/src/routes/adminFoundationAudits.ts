import { Router, type IRouter } from "express";
import { desc, eq, and, sql, type SQL } from "drizzle-orm";

import { db, foundationReadingsTable } from "@workspace/db";

import { requireAuth } from "../middlewares/requireAuth";
import { requireOperator } from "../middlewares/requireOperator";
import type { FoundationAuditReport } from "../lib/foundation/audit";

const router: IRouter = Router();

/**
 * Operator triage surface for the Foundation Reading audit pipeline. Every
 * Foundation generation persists a structured `FoundationAuditReport` to the
 * `foundation_readings` row; these endpoints expose that data to authorised
 * operators (see `OPERATOR_USER_IDS` in `requireOperator`). The shape is
 * deliberately not in the OpenAPI spec because it's an internal surface, not
 * a public API: it's consumed by curl/jq and the in-tree admin page.
 *
 * Both routes are gated by `requireAuth` then `requireOperator` so an
 * unauthenticated request gets a 401, an authenticated non-operator gets a
 * 403, and an operator hitting an undeployed surface (env var unset) gets a
 * clear 503.
 */

const STATUS_VALUES = new Set(["ready", "generating", "error"]);

function parseLimit(raw: unknown): number {
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return 50;
  return Math.min(200, Math.floor(n));
}

function parseOffset(raw: unknown): number {
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.floor(n);
}

function parseBool(raw: unknown): boolean | null {
  if (raw === undefined || raw === null) return null;
  const s = String(raw).toLowerCase();
  if (s === "true" || s === "1") return true;
  if (s === "false" || s === "0") return false;
  return null;
}

interface AuditListItem {
  id: string;
  clerkUserId: string;
  chartHash: string;
  status: string;
  wordCount: number;
  model: string | null;
  retried: boolean;
  attemptCount: number;
  passed: boolean | null;
  forbiddenHitsCount: number;
  uncitedSectionsCount: number;
  advisoriesCount: number;
  reasonsCount: number;
  /** Top-level error string set by foundationService when a generation
   *  threw — distinct from per-section gate `reasons`. */
  error: string | null;
  updatedAt: string;
  createdAt: string;
}

function summariseAudit(
  raw: unknown,
): {
  passed: boolean | null;
  forbiddenHitsCount: number;
  uncitedSectionsCount: number;
  advisoriesCount: number;
  reasonsCount: number;
} {
  // The audit_report column is jsonb; treat it defensively because legacy
  // rows (pre-migration) and rows from non-gate failures will be null.
  const r = raw as Partial<FoundationAuditReport> | null | undefined;
  if (!r || typeof r !== "object") {
    return {
      passed: null,
      forbiddenHitsCount: 0,
      uncitedSectionsCount: 0,
      advisoriesCount: 0,
      reasonsCount: 0,
    };
  }
  return {
    passed: typeof r.passed === "boolean" ? r.passed : null,
    forbiddenHitsCount: Array.isArray(r.forbiddenHits)
      ? r.forbiddenHits.length
      : 0,
    uncitedSectionsCount: Array.isArray(r.uncitedSectionKeys)
      ? r.uncitedSectionKeys.length
      : 0,
    advisoriesCount: Array.isArray(r.advisories) ? r.advisories.length : 0,
    reasonsCount: Array.isArray(r.reasons) ? r.reasons.length : 0,
  };
}

router.get(
  "/admin/foundation-audits",
  requireAuth,
  requireOperator,
  async (req, res) => {
    const limit = parseLimit(req.query.limit);
    const offset = parseOffset(req.query.offset);
    const statusFilter =
      typeof req.query.status === "string" &&
      STATUS_VALUES.has(req.query.status)
        ? req.query.status
        : null;
    const failedOnly = parseBool(req.query.failedOnly) === true;
    const retriedFilter = parseBool(req.query.retried);

    const conditions: SQL[] = [];
    if (statusFilter) {
      conditions.push(eq(foundationReadingsTable.status, statusFilter));
    }
    if (retriedFilter !== null) {
      conditions.push(eq(foundationReadingsTable.retried, retriedFilter));
    }
    if (failedOnly) {
      // "Failed" for the operator means either:
      //   - status=error (the gate gave up after retry, or generation threw),
      //   - OR the audit report records passed=false (defensive: shouldn't
      //     happen for status=ready rows but legacy data may exist).
      conditions.push(
        sql`(${foundationReadingsTable.status} = 'error' OR (${foundationReadingsTable.auditReport} ->> 'passed') = 'false')`,
      );
    }

    const whereClause =
      conditions.length === 0
        ? undefined
        : conditions.length === 1
          ? conditions[0]
          : and(...conditions);

    const rows = await db
      .select({
        id: foundationReadingsTable.id,
        clerkUserId: foundationReadingsTable.clerkUserId,
        chartHash: foundationReadingsTable.chartHash,
        status: foundationReadingsTable.status,
        wordCount: foundationReadingsTable.wordCount,
        model: foundationReadingsTable.model,
        retried: foundationReadingsTable.retried,
        attemptCount: foundationReadingsTable.attemptCount,
        auditReport: foundationReadingsTable.auditReport,
        error: foundationReadingsTable.error,
        updatedAt: foundationReadingsTable.updatedAt,
        createdAt: foundationReadingsTable.createdAt,
      })
      .from(foundationReadingsTable)
      .where(whereClause)
      .orderBy(desc(foundationReadingsTable.updatedAt))
      .limit(limit)
      .offset(offset);

    const items: AuditListItem[] = rows.map((row) => {
      const summary = summariseAudit(row.auditReport);
      // Prefer the audit's own totalWordCount when present — it's the
      // authoritative number measured by the same module that gates the
      // reading. The row's `wordCount` column can drift for legacy rows
      // written before the audit was persisted, so the audit takes
      // precedence as a defensive read-side correction.
      const auditTotal = (row.auditReport as { totalWordCount?: unknown } | null)
        ?.totalWordCount;
      const wordCount =
        typeof auditTotal === "number" ? auditTotal : row.wordCount;
      return {
        id: row.id,
        clerkUserId: row.clerkUserId,
        chartHash: row.chartHash,
        status: row.status,
        wordCount,
        model: row.model,
        retried: row.retried,
        attemptCount: row.attemptCount,
        passed: summary.passed,
        forbiddenHitsCount: summary.forbiddenHitsCount,
        uncitedSectionsCount: summary.uncitedSectionsCount,
        advisoriesCount: summary.advisoriesCount,
        reasonsCount: summary.reasonsCount,
        error: row.error,
        updatedAt: row.updatedAt.toISOString(),
        createdAt: row.createdAt.toISOString(),
      };
    });

    res.json({
      items,
      paging: {
        limit,
        offset,
        returned: items.length,
      },
    });
  },
);

router.get(
  "/admin/foundation-audits/:id",
  requireAuth,
  requireOperator,
  async (req, res) => {
    const id = req.params.id;
    if (!id || typeof id !== "string") {
      res.status(400).json({ error: "Missing id" });
      return;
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
        lastQuarterRef: foundationReadingsTable.lastQuarterRef,
        updatedAt: foundationReadingsTable.updatedAt,
        createdAt: foundationReadingsTable.createdAt,
      })
      .from(foundationReadingsTable)
      .where(eq(foundationReadingsTable.id, id))
      .limit(1);

    const row = rows[0];
    if (!row) {
      res.status(404).json({ error: "Not found" });
      return;
    }

    // Mirror the list endpoint: prefer the audit's own totalWordCount when
    // present so legacy rows (written before the audit was persisted) and
    // any drift between the column and the audit don't show inconsistent
    // numbers between list and detail views.
    const auditTotal = (row.auditReport as { totalWordCount?: unknown } | null)
      ?.totalWordCount;
    const wordCount =
      typeof auditTotal === "number" ? auditTotal : row.wordCount;

    res.json({
      id: row.id,
      clerkUserId: row.clerkUserId,
      chartHash: row.chartHash,
      status: row.status,
      wordCount,
      model: row.model,
      error: row.error,
      retried: row.retried,
      attemptCount: row.attemptCount,
      lastQuarterRef: row.lastQuarterRef,
      updatedAt: row.updatedAt.toISOString(),
      createdAt: row.createdAt.toISOString(),
      // Full audit report — passed, totalWordCount, reasons[], advisories[],
      // missingSectionKeys[], forbiddenHits[]{phrase, sectionKey, snippet},
      // uncitedSectionKeys[], sectionAudits[]. This is what an operator
      // needs to see WHY a generation tripped the gate.
      auditReport: row.auditReport,
    });
  },
);

export default router;
