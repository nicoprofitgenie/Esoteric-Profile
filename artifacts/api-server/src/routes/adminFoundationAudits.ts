import { Router, type IRouter } from "express";
import {
  desc,
  eq,
  and,
  gte,
  lte,
  isNotNull,
  sql,
  type SQL,
} from "drizzle-orm";

import {
  db,
  foundationReadingsTable,
  foundationAuditHistoryTable,
} from "@workspace/db";

import { requireAuth } from "../middlewares/requireAuth";
import { requireOperator } from "../middlewares/requireOperator";
import type { FoundationAuditReport } from "../lib/foundation/audit";
import { runFoundationDigestOnce } from "../lib/foundation/digestScheduler";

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

/**
 * Strict-ish ISO-8601 shape check before handing off to `Date.parse`.
 * The contract for `updatedAfter` / `updatedBefore` is "ISO-8601 only"
 * (matches the encoder in `admin-audits-url.ts`), and `Date.parse`'s
 * acceptance of non-ISO formats (RFC-2822, locale-specific strings) is
 * implementation-defined across JS runtimes — pinning to ISO here
 * keeps the SQL bounds deterministic regardless of where the API
 * server runs.
 *
 * Pattern accepts:
 *   - `YYYY-MM-DD` (date-only; treated as midnight UTC by `Date.parse`)
 *   - `YYYY-MM-DDTHH:mm[:ss[.sss]]` followed by a REQUIRED `Z` or
 *     `±HH:mm` offset, so a datetime is never silently interpreted in
 *     the server's local zone (`Date.parse` defaults to local time for
 *     bare datetimes, which would shift the SQL window depending on
 *     wherever the API server happens to run).
 */
const ISO_8601_PATTERN =
  /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2}))?$/;

/**
 * Parse a query-string ISO-8601 timestamp into a `Date`. Returns `null`
 * for missing, empty, non-string, non-ISO, or unparseable values so a
 * malformed shared link silently degrades to "no bound" instead of
 * erroring out — matches the defensive behaviour of the other filters
 * here.
 *
 * Exported for unit testing (no DB needed).
 */
export function parseIsoTimestamp(raw: unknown): Date | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (trimmed.length === 0) return null;
  if (!ISO_8601_PATTERN.test(trimmed)) return null;
  const ms = Date.parse(trimmed);
  if (!Number.isFinite(ms)) return null;
  return new Date(ms);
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
  /** ISO-8601 timestamp of the last operator digest that included this row,
   *  or null if the row has never been included in a sent digest. Operators
   *  use this to tell apart "fresh, never reported" from "already in
   *  someone's inbox" so they can avoid double-acting on the same failure. */
  digestNotifiedAt: string | null;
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
    // `clerkUserId` scopes the list to a single user — used by the triage UI
    // when an operator pins a user from a row. Trim defensively so that a
    // stray space in a copy-pasted ID doesn't silently return zero rows.
    const clerkUserIdFilter =
      typeof req.query.clerkUserId === "string" &&
      req.query.clerkUserId.trim().length > 0
        ? req.query.clerkUserId.trim()
        : null;
    // Inclusive time-window bounds on `updatedAt` so an operator can scope
    // the list to a recent window (e.g. "audits in the last 24 hours")
    // when investigating a regression. Both bounds are optional; an
    // unparseable value silently degrades to "no bound" — see
    // `parseIsoTimestamp` for the rationale.
    const updatedAfter = parseIsoTimestamp(req.query.updatedAfter);
    const updatedBefore = parseIsoTimestamp(req.query.updatedBefore);
    // `notified` lets the operator slice the list by digest-watermark
    // state: `true` → only rows that have already been emailed in a
    // digest; `false` → only rows that have never been emailed (or have
    // been re-failed since the last email — those re-qualify the row,
    // see schema). Anything else is treated as "no filter".
    const notifiedFilter = parseBool(req.query.notified);

    const conditions: SQL[] = [];
    if (statusFilter) {
      conditions.push(eq(foundationReadingsTable.status, statusFilter));
    }
    if (retriedFilter !== null) {
      conditions.push(eq(foundationReadingsTable.retried, retriedFilter));
    }
    if (clerkUserIdFilter) {
      conditions.push(
        eq(foundationReadingsTable.clerkUserId, clerkUserIdFilter),
      );
    }
    if (updatedAfter) {
      conditions.push(gte(foundationReadingsTable.updatedAt, updatedAfter));
    }
    if (updatedBefore) {
      conditions.push(lte(foundationReadingsTable.updatedAt, updatedBefore));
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
    if (notifiedFilter === true) {
      // "Already emailed" — has a non-null watermark AND it's not stale
      // (stale = row was regenerated after the digest landed, in which
      // case the digest treats it as fresh again — mirror that here).
      conditions.push(isNotNull(foundationReadingsTable.digestNotifiedAt));
      conditions.push(
        sql`${foundationReadingsTable.digestNotifiedAt} >= ${foundationReadingsTable.updatedAt}`,
      );
    } else if (notifiedFilter === false) {
      // "Never emailed in current state" — null watermark OR the row was
      // regenerated after the last digest landed, so it would re-qualify
      // for the next send.
      conditions.push(
        sql`(${foundationReadingsTable.digestNotifiedAt} IS NULL OR ${foundationReadingsTable.digestNotifiedAt} < ${foundationReadingsTable.updatedAt})`,
      );
    }

    const whereClause =
      conditions.length === 0
        ? undefined
        : conditions.length === 1
          ? conditions[0]
          : and(...conditions);

    // Run the page-of-rows SELECT and a COUNT(*) over the same WHERE
    // clause in parallel so the operator triage UI can render
    // "Showing 1–50 of N" without a second round-trip. Both queries see
    // the same snapshot in practice (Postgres default isolation +
    // sub-millisecond skew between them), so the count and the page can
    // disagree by a row or two only if a generation lands in the gap —
    // an acceptable trade for a single user-perceived round trip.
    const [rows, countResult] = await Promise.all([
      db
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
          digestNotifiedAt: foundationReadingsTable.digestNotifiedAt,
          updatedAt: foundationReadingsTable.updatedAt,
          createdAt: foundationReadingsTable.createdAt,
        })
        .from(foundationReadingsTable)
        .where(whereClause)
        .orderBy(desc(foundationReadingsTable.updatedAt))
        .limit(limit)
        .offset(offset),
      db
        .select({ total: sql<number>`count(*)::int` })
        .from(foundationReadingsTable)
        .where(whereClause),
    ]);
    const total = countResult[0]?.total ?? 0;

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
        digestNotifiedAt: row.digestNotifiedAt
          ? row.digestNotifiedAt.toISOString()
          : null,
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
        total,
      },
    });
  },
);

interface AuditHistoryItem {
  id: string;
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
  error: string | null;
  createdAt: string;
  /** Full audit report — same shape as the detail endpoint. Included on every
   *  history row because the whole point of this surface is to compare
   *  attempts against each other (e.g. "this forbidden phrase started showing
   *  up after the model swap"); fetching one-detail-at-a-time would make that
   *  impossible. Null for non-gate failures. */
  auditReport: unknown;
}

/**
 * Per-profile audit history, newest first. Required filters:
 *   - `clerkUserId` — the user owning the chart
 *   - `chartHash`   — the specific chart (a single user can have several)
 *
 * Optional `limit` / `offset` for pagination. We deliberately require BOTH
 * filters so the operator can't accidentally page through the entire history
 * table; the index is `(clerkUserId, chartHash, createdAt)`, so this is also
 * the only shape the index covers efficiently.
 */
router.get(
  "/admin/foundation-audits/history",
  requireAuth,
  requireOperator,
  async (req, res) => {
    const clerkUserId = req.query.clerkUserId;
    const chartHash = req.query.chartHash;
    if (typeof clerkUserId !== "string" || clerkUserId.length === 0) {
      res.status(400).json({ error: "Missing clerkUserId" });
      return;
    }
    if (typeof chartHash !== "string" || chartHash.length === 0) {
      res.status(400).json({ error: "Missing chartHash" });
      return;
    }
    const limit = parseLimit(req.query.limit);
    const offset = parseOffset(req.query.offset);

    const rows = await db
      .select({
        id: foundationAuditHistoryTable.id,
        status: foundationAuditHistoryTable.status,
        wordCount: foundationAuditHistoryTable.wordCount,
        model: foundationAuditHistoryTable.model,
        retried: foundationAuditHistoryTable.retried,
        attemptCount: foundationAuditHistoryTable.attemptCount,
        auditReport: foundationAuditHistoryTable.auditReport,
        error: foundationAuditHistoryTable.error,
        createdAt: foundationAuditHistoryTable.createdAt,
      })
      .from(foundationAuditHistoryTable)
      .where(
        and(
          eq(foundationAuditHistoryTable.clerkUserId, clerkUserId),
          eq(foundationAuditHistoryTable.chartHash, chartHash),
        ),
      )
      .orderBy(desc(foundationAuditHistoryTable.createdAt))
      .limit(limit)
      .offset(offset);

    const items: AuditHistoryItem[] = rows.map((row) => {
      const summary = summariseAudit(row.auditReport);
      // Same defensive read as the list endpoint: prefer the audit's
      // own totalWordCount when present so word counts stay honest.
      const auditTotal = (row.auditReport as { totalWordCount?: unknown } | null)
        ?.totalWordCount;
      const wordCount =
        typeof auditTotal === "number" ? auditTotal : row.wordCount;
      return {
        id: row.id,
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
        createdAt: row.createdAt.toISOString(),
        auditReport: row.auditReport,
      };
    });

    // Aggregate stats across the FILTERED slice (not the whole history) so
    // the operator can see, e.g. "8 of last 50 failed". Computed in app code
    // because the slice is small (capped at 200) and a separate aggregation
    // query would just double the round-trip.
    const failedCount = items.filter(
      (it) => it.status === "error" || it.passed === false,
    ).length;
    const retriedCount = items.filter((it) => it.retried).length;

    res.json({
      clerkUserId,
      chartHash,
      items,
      paging: {
        limit,
        offset,
        returned: items.length,
      },
      summary: {
        total: items.length,
        failed: failedCount,
        retried: retriedCount,
      },
    });
  },
);

// NOTE: This `:id` route MUST stay registered AFTER the static `/history`
// route above. Express matches routes in order, so an earlier `:id` would
// happily swallow the literal path "/history" with `id="history"` and
// return 404 from the detail handler — silently breaking the new endpoint.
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
        digestNotifiedAt: foundationReadingsTable.digestNotifiedAt,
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
      digestNotifiedAt: row.digestNotifiedAt
        ? row.digestNotifiedAt.toISOString()
        : null,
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

/**
 * Manual digest trigger. Lets an operator send a one-shot digest of
 * failed-after-retry generations on demand — useful for verifying Resend
 * wiring after configuring `OPERATOR_DIGEST_EMAILS` and for re-sending after
 * fixing a recipient typo. Honours the same env-var contract as the
 * scheduled job, but accepts an optional `lookbackHours` query override
 * (1–720) so an operator can pull a wider or narrower window for a one-off
 * triage pass.
 *
 * `applyWatermark` (default true to match the cron) controls whether this
 * run consults and advances the per-row "already notified" watermark. Set
 * `?applyWatermark=false` for an ad-hoc triage send that pulls every
 * failure in the window regardless of prior digest deliveries — useful for
 * a fresh on-call to see the current backlog without disturbing the
 * scheduled digest's incremental state.
 *
 * Returns the structured run result (attempted/sent/failures/messageId/
 * subject/skipReason) so curl + jq is enough to confirm the send.
 */
router.post(
  "/admin/foundation-audits/digest",
  requireAuth,
  requireOperator,
  async (req, res) => {
    const raw = req.query.lookbackHours;
    let lookbackHours: number | undefined;
    if (raw !== undefined) {
      const n = Number(raw);
      if (!Number.isFinite(n) || n <= 0 || n > 24 * 30) {
        res.status(400).json({
          error: "lookbackHours must be a positive number ≤ 720",
        });
        return;
      }
      lookbackHours = n;
    }
    const wmRaw = req.query.applyWatermark;
    let applyWatermark: boolean | undefined;
    if (wmRaw !== undefined) {
      const parsed = parseBool(wmRaw);
      if (parsed === null) {
        res.status(400).json({
          error: "applyWatermark must be 'true' or 'false'",
        });
        return;
      }
      applyWatermark = parsed;
    }
    const opts: Parameters<typeof runFoundationDigestOnce>[0] = {};
    if (lookbackHours !== undefined) opts.lookbackHours = lookbackHours;
    if (applyWatermark !== undefined) opts.applyWatermark = applyWatermark;
    const result = await runFoundationDigestOnce(opts);
    res.json(result);
  },
);

export default router;
