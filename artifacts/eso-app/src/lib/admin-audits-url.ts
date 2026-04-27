import type { AuditNotifiedFilter, AuditStatusFilter } from "./admin-audits";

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
  /** Digest watermark slice: "all" omits the filter; "notified" /
   *  "not_notified" map to the API's `?notified=true|false` and survive
   *  in shared URLs as `?notified=true|false`. */
  notifiedFilter: AuditNotifiedFilter;
  offset: number;
}

export const DEFAULT_ADMIN_AUDIT_FILTERS: AdminAuditFilters = {
  statusFilter: "all",
  failedOnly: false,
  retriedOnly: false,
  clerkUserId: "",
  updatedAfter: "",
  updatedBefore: "",
  notifiedFilter: "all",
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
 * Result of parsing a URL search string. Carries both the resulting
 * filters AND a list of any URL keys we silently dropped because their
 * value was unparseable. The page surfaces `ignored` as a dismissible
 * warning so an operator can spot a malformed link from automation
 * (e.g. a script that built `?updatedAfter=04/25/2026`) instead of
 * silently seeing the unfiltered list and assuming the script worked.
 */
export interface ParsedAdminAuditFilters {
  filters: AdminAuditFilters;
  /** URL keys whose value was present but not understood — sorted by the
   *  order they appear in the query string. Each entry is the raw URL
   *  key name (e.g. "updatedAfter", "status") so the warning can name
   *  them precisely. Empty when every supplied key was honoured. */
  ignored: string[];
}

/**
 * Read filter state from a URL search string (with or without leading "?").
 * Defensive: any unrecognised value falls back to the same defaults the
 * page would use on a cold load, so a malformed shared link still renders
 * something sensible (rather than an error or empty list). Records each
 * silently-dropped key in `ignored` so the page can warn the operator.
 */
export function parseFiltersFromSearch(
  search: string,
): ParsedAdminAuditFilters {
  const sp = new URLSearchParams(
    search.startsWith("?") ? search.slice(1) : search,
  );
  const ignored: string[] = [];

  const rawStatus = sp.get("status");
  let statusFilter: AuditStatusFilter = "all";
  if (rawStatus !== null) {
    if (
      rawStatus === "ready" ||
      rawStatus === "generating" ||
      rawStatus === "error"
    ) {
      statusFilter = rawStatus;
    } else {
      // Empty string and unrecognised values both fall back to "all";
      // only flag non-empty ones as operator-visible mistakes (an empty
      // value is more likely a stripped query param than a typo).
      if (rawStatus !== "") ignored.push("status");
    }
  }

  const rawOffset = sp.get("offset");
  let offset = 0;
  if (rawOffset !== null) {
    const n = Number(rawOffset);
    if (Number.isFinite(n) && n >= 0) {
      offset = Math.floor(n);
    } else if (rawOffset !== "") {
      ignored.push("offset");
    }
  }

  const rawUpdatedAfter = sp.get("updatedAfter");
  const updatedAfter = normaliseIsoTimestamp(rawUpdatedAfter);
  if (
    rawUpdatedAfter !== null &&
    rawUpdatedAfter.trim() !== "" &&
    updatedAfter === ""
  ) {
    ignored.push("updatedAfter");
  }

  const rawUpdatedBefore = sp.get("updatedBefore");
  const updatedBefore = normaliseIsoTimestamp(rawUpdatedBefore);
  if (
    rawUpdatedBefore !== null &&
    rawUpdatedBefore.trim() !== "" &&
    updatedBefore === ""
  ) {
    ignored.push("updatedBefore");
  }

  const rawNotified = sp.get("notified");
  let notifiedFilter: AuditNotifiedFilter = "all";
  if (rawNotified !== null) {
    if (rawNotified === "true") notifiedFilter = "notified";
    else if (rawNotified === "false") notifiedFilter = "not_notified";
    else if (rawNotified !== "") ignored.push("notified");
  }

  return {
    filters: {
      statusFilter,
      failedOnly: sp.get("failedOnly") === "true",
      retriedOnly: sp.get("retried") === "true",
      clerkUserId: sp.get("clerkUserId")?.trim() ?? "",
      updatedAfter,
      updatedBefore,
      notifiedFilter,
      offset,
    },
    ignored,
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
  if (filters.notifiedFilter === "notified") sp.set("notified", "true");
  else if (filters.notifiedFilter === "not_notified")
    sp.set("notified", "false");
  if (filters.offset > 0) sp.set("offset", String(filters.offset));
  return sp.toString();
}
