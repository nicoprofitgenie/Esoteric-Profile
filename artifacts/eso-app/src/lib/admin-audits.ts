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
  updatedAt: string;
  createdAt: string;
}

export interface AuditListResponse {
  items: AuditListItem[];
  paging: {
    limit: number;
    offset: number;
    returned: number;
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
  updatedAt: string;
  createdAt: string;
  auditReport: FoundationAuditReport | null;
}

export type AuditStatusFilter = "all" | "ready" | "generating" | "error";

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
