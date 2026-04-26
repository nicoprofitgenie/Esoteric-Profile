import type { AuditStatusFilter } from "./admin-audits";

/**
 * Shape of the operator-facing filters that survive a page refresh /
 * shareable triage link. Kept separate from the API-shaped
 * `AuditListParams` because:
 *   - the URL omits `limit` (which is fixed by the page) and uses a more
 *     compact "default-only-when-empty" encoding, and
 *   - decoupling the URL contract from the API call lets us evolve them
 *     independently (e.g. rename a UI toggle without breaking shared
 *     links).
 */
export interface AdminAuditFilters {
  statusFilter: AuditStatusFilter;
  failedOnly: boolean;
  retriedOnly: boolean;
  /** Empty string means "no filter". Trimmed; never null so React inputs
   *  remain controlled. */
  clerkUserId: string;
  /** Lower bound on `updatedAt`, ISO-8601 timestamp. Empty string means
   *  "no lower bound". Stored as a normalised ISO string so the URL is
   *  stable across renders and survives a refresh. Invalid values fall
   *  back to "" rather than throwing — a malformed shared link should
   *  still render the unfiltered list. */
  updatedAfter: string;
  /** Upper bound on `updatedAt`, ISO-8601 timestamp. Empty string means
   *  "no upper bound". Same defensive parsing as `updatedAfter`. */
  updatedBefore: string;
  offset: number;
}

export const DEFAULT_ADMIN_AUDIT_FILTERS: AdminAuditFilters = {
  statusFilter: "all",
  failedOnly: false,
  retriedOnly: false,
  clerkUserId: "",
  updatedAfter: "",
  updatedBefore: "",
  offset: 0,
};

/**
 * ISO-8601 shape check, kept in sync with the API server's
 * `parseIsoTimestamp` (`artifacts/api-server/src/routes/adminFoundationAudits.ts`).
 * Both ends of the contract reject the same set of inputs so a shared
 * triage link behaves the same whether it round-trips through the URL
 * parser, the API client, or the API server.
 *
 * Pattern accepts:
 *   - `YYYY-MM-DD` (date-only; midnight UTC)
 *   - `YYYY-MM-DDTHH:mm[:ss[.sss]]` followed by a REQUIRED `Z` or
 *     `±HH:mm` offset (no zoneless datetimes — they're locale-
 *     dependent and would silently shift the SQL window).
 */
const ISO_8601_PATTERN =
  /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2}))?$/;

/**
 * Normalise a raw query-string timestamp to a canonical ISO-8601 string.
 * Returns "" for any value that isn't an ISO-shaped, parseable date so a
 * malformed shared link doesn't surface as "Invalid Date" in the audit
 * query and so the FE/BE acceptance contract stays aligned.
 */
function normaliseIsoTimestamp(raw: string | null): string {
  if (raw === null) return "";
  const trimmed = raw.trim();
  if (trimmed.length === 0) return "";
  if (!ISO_8601_PATTERN.test(trimmed)) return "";
  const ms = Date.parse(trimmed);
  if (!Number.isFinite(ms)) return "";
  return new Date(ms).toISOString();
}

/**
 * Read filter state from a URL search string (with or without leading "?").
 * Defensive: any unrecognised value falls back to the same defaults the
 * page would use on a cold load, so a malformed shared link still renders
 * something sensible (rather than an error or empty list).
 */
export function parseFiltersFromSearch(search: string): AdminAuditFilters {
  const sp = new URLSearchParams(
    search.startsWith("?") ? search.slice(1) : search,
  );
  const rawStatus = sp.get("status");
  const statusFilter: AuditStatusFilter =
    rawStatus === "ready" ||
    rawStatus === "generating" ||
    rawStatus === "error"
      ? rawStatus
      : "all";
  const offsetRaw = Number(sp.get("offset"));
  const offset =
    Number.isFinite(offsetRaw) && offsetRaw >= 0 ? Math.floor(offsetRaw) : 0;
  return {
    statusFilter,
    failedOnly: sp.get("failedOnly") === "true",
    retriedOnly: sp.get("retried") === "true",
    clerkUserId: sp.get("clerkUserId")?.trim() ?? "",
    updatedAfter: normaliseIsoTimestamp(sp.get("updatedAfter")),
    updatedBefore: normaliseIsoTimestamp(sp.get("updatedBefore")),
    offset,
  };
}

/**
 * Serialise the active filters back to a URL search string (no leading
 * "?"). Only emit keys that differ from the page default so the URL stays
 * short and the "shape" of a triage link reads naturally (e.g.
 * `clerkUserId=user_…&retried=true`).
 *
 * Note: the `retried=true` query param matches the API's existing flag,
 * even though the UI control is labelled "Retried only" — this keeps the
 * URL aligned with the underlying API surface.
 */
export function buildSearchFromFilters(filters: AdminAuditFilters): string {
  const sp = new URLSearchParams();
  if (filters.statusFilter !== "all") sp.set("status", filters.statusFilter);
  if (filters.failedOnly) sp.set("failedOnly", "true");
  if (filters.retriedOnly) sp.set("retried", "true");
  if (filters.clerkUserId) sp.set("clerkUserId", filters.clerkUserId);
  if (filters.updatedAfter) sp.set("updatedAfter", filters.updatedAfter);
  if (filters.updatedBefore) sp.set("updatedBefore", filters.updatedBefore);
  if (filters.offset > 0) sp.set("offset", String(filters.offset));
  return sp.toString();
}
