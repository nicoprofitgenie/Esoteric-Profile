import { describe, expect, it } from "vitest";

import {
  DEFAULT_ADMIN_AUDIT_FILTERS,
  buildSearchFromFilters,
  parseFiltersFromSearch,
  type AdminAuditFilters,
} from "./admin-audits-url";

describe("admin-audits URL filter encoding", () => {
  it("returns the page defaults for an empty search string", () => {
    expect(parseFiltersFromSearch("")).toEqual(DEFAULT_ADMIN_AUDIT_FILTERS);
    expect(parseFiltersFromSearch("?")).toEqual(DEFAULT_ADMIN_AUDIT_FILTERS);
  });

  it("emits an empty search string for the default filter set", () => {
    expect(buildSearchFromFilters(DEFAULT_ADMIN_AUDIT_FILTERS)).toBe("");
  });

  it("parses each known filter from the URL", () => {
    const parsed = parseFiltersFromSearch(
      "?status=error&failedOnly=true&retried=true&clerkUserId=user_abc&offset=100",
    );
    expect(parsed).toEqual({
      statusFilter: "error",
      failedOnly: true,
      retriedOnly: true,
      clerkUserId: "user_abc",
      updatedAfter: "",
      updatedBefore: "",
      offset: 100,
    });
  });

  it("trims whitespace from the clerkUserId so a stray newline doesn't kill the result set", () => {
    const parsed = parseFiltersFromSearch(
      "?clerkUserId=" + encodeURIComponent("  user_xyz  "),
    );
    expect(parsed.clerkUserId).toBe("user_xyz");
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
      const parsed = parseFiltersFromSearch(`status=${raw}`);
      expect(parsed.statusFilter).toBe(expected);
    },
  );

  it("clamps a negative or non-numeric offset to 0", () => {
    expect(parseFiltersFromSearch("offset=-50").offset).toBe(0);
    expect(parseFiltersFromSearch("offset=abc").offset).toBe(0);
    expect(parseFiltersFromSearch("offset=12.7").offset).toBe(12);
  });

  it("parses ISO timestamps for updatedAfter / updatedBefore and normalises them", () => {
    const parsed = parseFiltersFromSearch(
      "?updatedAfter=" +
        encodeURIComponent("2026-04-25T12:00:00.000Z") +
        "&updatedBefore=" +
        encodeURIComponent("2026-04-26T12:00:00.000Z"),
    );
    expect(parsed.updatedAfter).toBe("2026-04-25T12:00:00.000Z");
    expect(parsed.updatedBefore).toBe("2026-04-26T12:00:00.000Z");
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
      const parsed = parseFiltersFromSearch(
        "?updatedAfter=" + encodeURIComponent(raw),
      );
      expect(parsed.updatedAfter).toBe(expected);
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
      const parsed = parseFiltersFromSearch(
        "?updatedAfter=" + encodeURIComponent(raw),
      );
      expect(parsed.updatedAfter).toBe("");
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
      offset: 200,
    };
    const search = buildSearchFromFilters(filters);
    expect(parseFiltersFromSearch(search)).toEqual(filters);
  });

  it("omits default values from the encoded URL so shareable links stay short", () => {
    const search = buildSearchFromFilters({
      ...DEFAULT_ADMIN_AUDIT_FILTERS,
      retriedOnly: true,
      clerkUserId: "user_abc",
    });
    // Order matters: URLSearchParams preserves insertion order, which the
    // encoder uses (status, failedOnly, retried, clerkUserId,
    // updatedAfter, updatedBefore, offset).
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
});
