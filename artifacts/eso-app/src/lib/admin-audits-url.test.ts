import { describe, expect, it } from "vitest";

import {
  DEFAULT_ADMIN_AUDIT_FILTERS,
  buildSearchFromFilters,
  parseFiltersFromSearch,
  type AdminAuditFilters,
} from "./admin-audits-url";

describe("admin-audits URL filter encoding", () => {
  it("returns the page defaults for an empty search string", () => {
    expect(parseFiltersFromSearch("")).toEqual({
      filters: DEFAULT_ADMIN_AUDIT_FILTERS,
      ignored: [],
    });
    expect(parseFiltersFromSearch("?")).toEqual({
      filters: DEFAULT_ADMIN_AUDIT_FILTERS,
      ignored: [],
    });
  });

  it("emits an empty search string for the default filter set", () => {
    expect(buildSearchFromFilters(DEFAULT_ADMIN_AUDIT_FILTERS)).toBe("");
  });

  it("parses each known filter from the URL", () => {
    const { filters, ignored } = parseFiltersFromSearch(
      "?status=error&failedOnly=true&retried=true&clerkUserId=user_abc&offset=100",
    );
    expect(filters).toEqual({
      statusFilter: "error",
      failedOnly: true,
      retriedOnly: true,
      clerkUserId: "user_abc",
      updatedAfter: "",
      updatedBefore: "",
      notifiedFilter: "all",
      offset: 100,
    });
    expect(ignored).toEqual([]);
  });

  it("parses notified=true|false and round-trips through the encoder", () => {
    expect(parseFiltersFromSearch("?notified=true").filters.notifiedFilter).toBe(
      "notified",
    );
    expect(
      parseFiltersFromSearch("?notified=false").filters.notifiedFilter,
    ).toBe("not_notified");
    expect(
      buildSearchFromFilters({
        ...DEFAULT_ADMIN_AUDIT_FILTERS,
        notifiedFilter: "notified",
      }),
    ).toBe("notified=true");
    expect(
      buildSearchFromFilters({
        ...DEFAULT_ADMIN_AUDIT_FILTERS,
        notifiedFilter: "not_notified",
      }),
    ).toBe("notified=false");
  });

  it("trims whitespace from the clerkUserId so a stray newline doesn't kill the result set", () => {
    const { filters } = parseFiltersFromSearch(
      "?clerkUserId=" + encodeURIComponent("  user_xyz  "),
    );
    expect(filters.clerkUserId).toBe("user_xyz");
  });

  it.each([
    ["unknown", "all"],
    ["", "all"],
    ["READY", "all"],
    ["ready", "ready"],
    ["generating", "generating"],
    ["error", "error"],
  ])(
    "falls back to 'all' for unrecognised status values (%s -> %s)",
    (raw, expected) => {
      const { filters } = parseFiltersFromSearch(`status=${raw}`);
      expect(filters.statusFilter).toBe(expected);
    },
  );

  it("clamps a negative or non-numeric offset to 0", () => {
    expect(parseFiltersFromSearch("offset=-50").filters.offset).toBe(0);
    expect(parseFiltersFromSearch("offset=abc").filters.offset).toBe(0);
    expect(parseFiltersFromSearch("offset=12.7").filters.offset).toBe(12);
  });

  it("parses ISO timestamps for updatedAfter / updatedBefore and normalises them", () => {
    const { filters } = parseFiltersFromSearch(
      "?updatedAfter=" +
        encodeURIComponent("2026-04-25T12:00:00.000Z") +
        "&updatedBefore=" +
        encodeURIComponent("2026-04-26T12:00:00.000Z"),
    );
    expect(filters.updatedAfter).toBe("2026-04-25T12:00:00.000Z");
    expect(filters.updatedBefore).toBe("2026-04-26T12:00:00.000Z");
  });

  it.each([
    ["2026-04-25", "2026-04-25T00:00:00.000Z"],
    ["2026-04-25T12:00Z", "2026-04-25T12:00:00.000Z"],
    ["2026-04-25T07:00:00-05:00", "2026-04-25T12:00:00.000Z"],
  ])(
    "normalises zoned ISO variants to a canonical millis-precision UTC string (%s -> %s)",
    (raw, expected) => {
      // Without normalisation, sharing a link would mutate the search
      // string on first parse; with normalisation, the round-trip is
      // stable.
      const { filters } = parseFiltersFromSearch(
        "?updatedAfter=" + encodeURIComponent(raw),
      );
      expect(filters.updatedAfter).toBe(expected);
    },
  );

  it.each([
    ["unparseable text", "not-a-date"],
    ["whitespace only", "   "],
    // Non-ISO formats are rejected here too so the FE acceptance
    // contract stays aligned with the API server's `parseIsoTimestamp`
    // — a shared triage link behaves the same on both ends.
    ["RFC-2822", "Fri, 25 Apr 2026 12:00:00 GMT"],
    ["US locale slash form", "04/25/2026"],
    // Zoneless datetimes are rejected on purpose: `Date.parse` would
    // interpret them in the operator's local zone, which silently
    // shifts the SQL window when the link is opened in a different
    // zone than the one that built it.
    ["datetime without zone", "2026-04-25T12:00"],
    ["datetime with seconds but no zone", "2026-04-25T12:00:00"],
  ])(
    "treats non-ISO updatedAfter (%s) as 'no bound' rather than throwing",
    (_label, raw) => {
      const { filters } = parseFiltersFromSearch(
        "?updatedAfter=" + encodeURIComponent(raw),
      );
      expect(filters.updatedAfter).toBe("");
    },
  );

  it("round-trips a fully-populated filter set", () => {
    const filters: AdminAuditFilters = {
      statusFilter: "ready",
      failedOnly: true,
      retriedOnly: true,
      clerkUserId: "user_pinned_123",
      updatedAfter: "2026-04-25T00:00:00.000Z",
      updatedBefore: "2026-04-26T00:00:00.000Z",
      notifiedFilter: "not_notified",
      offset: 200,
    };
    const search = buildSearchFromFilters(filters);
    expect(parseFiltersFromSearch(search)).toEqual({ filters, ignored: [] });
  });

  it("omits default values from the encoded URL so shareable links stay short", () => {
    const search = buildSearchFromFilters({
      ...DEFAULT_ADMIN_AUDIT_FILTERS,
      retriedOnly: true,
      clerkUserId: "user_abc",
    });
    // Order matters: URLSearchParams preserves insertion order, which the
    // encoder uses (status, failedOnly, retried, clerkUserId,
    // updatedAfter, updatedBefore, notified, offset).
    expect(search).toBe("retried=true&clerkUserId=user_abc");
  });

  it("emits only the time-window keys when the rest are default", () => {
    const search = buildSearchFromFilters({
      ...DEFAULT_ADMIN_AUDIT_FILTERS,
      updatedAfter: "2026-04-25T00:00:00.000Z",
      updatedBefore: "2026-04-26T00:00:00.000Z",
    });
    expect(search).toBe(
      "updatedAfter=" +
        encodeURIComponent("2026-04-25T00:00:00.000Z") +
        "&updatedBefore=" +
        encodeURIComponent("2026-04-26T00:00:00.000Z"),
    );
  });

  describe("ignored filter reporting", () => {
    it("flags a malformed updatedAfter as ignored without throwing", () => {
      const result = parseFiltersFromSearch(
        "?updatedAfter=" + encodeURIComponent("04/25/2026"),
      );
      expect(result.filters.updatedAfter).toBe("");
      expect(result.ignored).toEqual(["updatedAfter"]);
    });

    it("flags a malformed updatedBefore as ignored without throwing", () => {
      const result = parseFiltersFromSearch(
        "?updatedBefore=" + encodeURIComponent("not-a-date"),
      );
      expect(result.filters.updatedBefore).toBe("");
      expect(result.ignored).toEqual(["updatedBefore"]);
    });

    it("reports BOTH bounds when both are malformed", () => {
      const result = parseFiltersFromSearch(
        "?updatedAfter=" +
          encodeURIComponent("nope") +
          "&updatedBefore=" +
          encodeURIComponent("also-nope"),
      );
      expect(result.ignored).toEqual(["updatedAfter", "updatedBefore"]);
    });

    it("flags an unrecognised status value", () => {
      const result = parseFiltersFromSearch("?status=sideways");
      expect(result.filters.statusFilter).toBe("all");
      expect(result.ignored).toEqual(["status"]);
    });

    it("flags a non-numeric offset", () => {
      const result = parseFiltersFromSearch("?offset=abc");
      expect(result.filters.offset).toBe(0);
      expect(result.ignored).toEqual(["offset"]);
    });

    it("flags an unrecognised notified value", () => {
      const result = parseFiltersFromSearch("?notified=maybe");
      expect(result.filters.notifiedFilter).toBe("all");
      expect(result.ignored).toEqual(["notified"]);
    });

    it("does NOT flag an empty value (likely a stripped param, not a typo)", () => {
      // Stripped query-string fragments end up as `?status=` etc; treating
      // those as operator mistakes would be noisy. We only flag values that
      // were present-but-unrecognised.
      const result = parseFiltersFromSearch("?status=&offset=&notified=");
      expect(result.ignored).toEqual([]);
    });

    it("treats whitespace-only updatedAfter as no-bound (not ignored)", () => {
      // Whitespace is the same shape as "stripped param" — silent fallback
      // is the kinder behaviour here. The flag is reserved for values
      // operators would actually want to know about.
      const result = parseFiltersFromSearch(
        "?updatedAfter=" + encodeURIComponent("   "),
      );
      expect(result.filters.updatedAfter).toBe("");
      expect(result.ignored).toEqual([]);
    });

    it("does NOT flag valid filters", () => {
      const result = parseFiltersFromSearch(
        "?status=ready&offset=50&updatedAfter=" +
          encodeURIComponent("2026-04-25T00:00:00.000Z") +
          "&notified=true",
      );
      expect(result.ignored).toEqual([]);
    });
  });
});
