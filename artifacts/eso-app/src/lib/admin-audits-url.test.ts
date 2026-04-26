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

  it("round-trips a fully-populated filter set", () => {
    const filters: AdminAuditFilters = {
      statusFilter: "ready",
      failedOnly: true,
      retriedOnly: true,
      clerkUserId: "user_pinned_123",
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
    // encoder uses (status, failedOnly, retried, clerkUserId, offset).
    expect(search).toBe("retried=true&clerkUserId=user_abc");
  });
});
