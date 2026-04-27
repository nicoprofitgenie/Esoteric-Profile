import { customFetch, ApiError } from "@workspace/api-client-react";

/**
 * Types mirror the response shapes returned by
 * `artifacts/api-server/src/routes/adminFoundationAudits.ts`. These endpoints
 * are deliberately NOT in the OpenAPI spec (they are an internal operator
 * surface), so the types are duplicated here. Keep in sync if the API shape
 * changes.
 */

export type FoundationSectionKey =
  | "bigThree"
  | "numerologicalCore"
  | "humanDesignOS"
  | "innerInstrument"
  | "shadowProfile"
  | "convergenceMap"
  | "fourPillarsStrategy"
  | "forwardCalendar"
  | "practiceSet";

export interface ForbiddenHit {
  phrase: string;
  sectionKey: FoundationSectionKey;
  snippet: string;
}

export interface SectionAudit {
  key: FoundationSectionKey;
  present: boolean;
  wordCount: number;
  targetWordCount: number;
  withinTolerance: boolean;
  cited: boolean;
}

export interface FoundationAuditReport {
  passed: boolean;
  totalWordCount: number;
  reasons: string[];
  advisories: string[];
  missingSectionKeys: FoundationSectionKey[];
  forbiddenHits: ForbiddenHit[];
  uncitedSectionKeys: FoundationSectionKey[];
  sectionAudits: SectionAudit[];
}

export interface AuditListItem {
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
  error: string | null;
  /** ISO-8601 timestamp of the last operator digest that included this row,
   *  or null if it has never been emailed in a digest. Surfaced in the
   *  triage page so on-call can tell apart "fresh, never reported" from
   *  "already in someone's inbox" without grepping mail logs. */
  digestNotifiedAt: string | null;
  updatedAt: string;
  createdAt: string;
}

export interface AuditListResponse {
  items: AuditListItem[];
  paging: {
    limit: number;
    offset: number;
    returned: number;
    /** Total number of rows that match the active filters across the whole
     *  table — used by the page to render "Showing 1–50 of N". May differ
     *  from `items.length` by a row or two if a generation lands between
     *  the COUNT and the SELECT (acceptable in exchange for one round-trip
     *  rather than two). */
    total: number;
  };
}

export interface AuditDetailResponse {
  id: string;
  clerkUserId: string;
  chartHash: string;
  status: string;
  wordCount: number;
  model: string | null;
  error: string | null;
  retried: boolean;
  attemptCount: number;
  lastQuarterRef: string | null;
  /** ISO-8601 timestamp of the last operator digest that included this row,
   *  or null if it has never been emailed. Same semantics as the list
   *  endpoint. */
  digestNotifiedAt: string | null;
  updatedAt: string;
  createdAt: string;
  auditReport: FoundationAuditReport | null;
}

export type AuditStatusFilter = "all" | "ready" | "generating" | "error";

/**
 * Triage filter for the digest watermark.
 *   - "all"          → don't filter on watermark state.
 *   - "notified"     → only rows already included in a sent digest in their
 *                      current state (watermark non-null AND >= updatedAt).
 *   - "not_notified" → only rows that would still qualify for the next
 *                      digest (watermark null OR strictly less than
 *                      updatedAt — see schema for re-failure semantics).
 */
export type AuditNotifiedFilter = "all" | "notified" | "not_notified";

export interface AuditListParams {
  status: AuditStatusFilter;
  failedOnly: boolean;
  /** When true, only rows where the gate had to retry the generation are
   *  returned. Maps to the API's `?retried=true` query param. `false` is
   *  treated as "don't filter" (matches operator intent — they don't ask
   *  for "non-retried only"); use `null`/omit to be explicit. */
  retriedOnly: boolean;
  /** Optional Clerk user ID to scope the list to a single user. Empty
   *  string means "no filter"; whitespace is trimmed server-side too. */
  clerkUserId: string | null;
  /** Optional lower bound on `updatedAt` (ISO-8601). Null/empty means
   *  "no lower bound". Maps to the API's `?updatedAfter=` query param,
   *  which builds an inclusive `>=` SQL condition. */
  updatedAfter: string | null;
  /** Optional upper bound on `updatedAt` (ISO-8601). Null/empty means
   *  "no upper bound". Maps to the API's `?updatedBefore=` query param,
   *  which builds an inclusive `<=` SQL condition. */
  updatedBefore: string | null;
  /** Slice the list by digest-notification state. "all" omits the filter;
   *  "notified" / "not_notified" map to the API's `?notified=true|false`. */
  notifiedFilter: AuditNotifiedFilter;
  limit: number;
  offset: number;
}

export const SECTION_LABELS: Record<FoundationSectionKey, string> = {
  bigThree: "Big Three",
  numerologicalCore: "Numerological Core",
  humanDesignOS: "Human Design OS",
  innerInstrument: "Inner Instrument",
  shadowProfile: "Shadow Profile",
  convergenceMap: "Convergence Map",
  fourPillarsStrategy: "Four Pillars Strategy",
  forwardCalendar: "Forward Calendar",
  practiceSet: "Practice Set",
};

function buildListUrl(params: AuditListParams): string {
  const qs = new URLSearchParams();
  qs.set("limit", String(params.limit));
  qs.set("offset", String(params.offset));
  if (params.status !== "all") qs.set("status", params.status);
  if (params.failedOnly) qs.set("failedOnly", "true");
  if (params.retriedOnly) qs.set("retried", "true");
  if (params.clerkUserId && params.clerkUserId.trim().length > 0) {
    qs.set("clerkUserId", params.clerkUserId.trim());
  }
  if (params.updatedAfter && params.updatedAfter.length > 0) {
    qs.set("updatedAfter", params.updatedAfter);
  }
  if (params.updatedBefore && params.updatedBefore.length > 0) {
    qs.set("updatedBefore", params.updatedBefore);
  }
  if (params.notifiedFilter === "notified") qs.set("notified", "true");
  else if (params.notifiedFilter === "not_notified") qs.set("notified", "false");
  return `/api/admin/foundation-audits?${qs.toString()}`;
}

export async function fetchAuditList(
  params: AuditListParams,
): Promise<AuditListResponse> {
  return customFetch<AuditListResponse>(buildListUrl(params), {
    responseType: "json",
  });
}

export async function fetchAuditDetail(
  id: string,
): Promise<AuditDetailResponse> {
  return customFetch<AuditDetailResponse>(
    `/api/admin/foundation-audits/${encodeURIComponent(id)}`,
    { responseType: "json" },
  );
}

export interface AuditHistoryItem {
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
  /** Full audit report for this attempt — same shape as the detail endpoint.
   *  Included on every history row so the operator can compare attempts
   *  against each other inline (e.g. "this forbidden phrase started showing
   *  up after the model swap") without fetching detail-by-detail. Null for
   *  attempts where the generation threw before the audit could run. */
  auditReport: FoundationAuditReport | null;
}

export interface AuditHistoryResponse {
  clerkUserId: string;
  chartHash: string;
  items: AuditHistoryItem[];
  paging: {
    limit: number;
    offset: number;
    returned: number;
  };
  /** Aggregate stats across the FILTERED slice (capped at 200 rows by the
   *  API). Lets the operator see "8 of last 50 failed" at a glance without
   *  walking the items array. */
  summary: {
    total: number;
    failed: number;
    retried: number;
  };
}

/**
 * Per-profile history of every Foundation generation for a single
 * `(clerkUserId, chartHash)` pair, newest first. Backed by
 * `/api/admin/foundation-audits/history` — both filters are required by
 * the API (the index only covers this shape).
 */
export async function fetchAuditHistory(args: {
  clerkUserId: string;
  chartHash: string;
  limit?: number;
  offset?: number;
}): Promise<AuditHistoryResponse> {
  const qs = new URLSearchParams();
  qs.set("clerkUserId", args.clerkUserId);
  qs.set("chartHash", args.chartHash);
  if (typeof args.limit === "number") qs.set("limit", String(args.limit));
  if (typeof args.offset === "number") qs.set("offset", String(args.offset));
  return customFetch<AuditHistoryResponse>(
    `/api/admin/foundation-audits/history?${qs.toString()}`,
    { responseType: "json" },
  );
}

/**
 * Convert any error thrown by `customFetch` into a stable shape the admin
 * pages can render. `ApiError.status` carries the HTTP code so we can
 * distinguish "not authorised" (403) and "not configured" (503) from generic
 * failures.
 */
export interface AdminFetchError {
  status: number | null;
  message: string;
}

export function toAdminFetchError(err: unknown): AdminFetchError {
  // ApiError is a class re-exported from the api-client-react package; check
  // its `name` defensively because re-importing across composite-project
  // boundaries can produce subtly different constructors.
  if (err instanceof ApiError) {
    return { status: err.status, message: err.message };
  }
  if (
    err &&
    typeof err === "object" &&
    "name" in err &&
    (err as { name?: unknown }).name === "ApiError"
  ) {
    const e = err as { status?: unknown; message?: unknown };
    return {
      status: typeof e.status === "number" ? e.status : null,
      message: typeof e.message === "string" ? e.message : "Unknown error",
    };
  }
  if (err instanceof Error) {
    return { status: null, message: err.message };
  }
  return { status: null, message: "Unknown error" };
}
