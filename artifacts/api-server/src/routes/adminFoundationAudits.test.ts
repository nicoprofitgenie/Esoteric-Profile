import { describe, expect, it } from "vitest";

import { parseIsoTimestamp } from "./adminFoundationAudits";

/**
 * Focused tests for the time-window query-param parser the admin audit
 * list endpoint uses to build `gte` / `lte` SQL conditions on
 * `foundationReadingsTable.updatedAt`. We verify the parser returns
 * a usable `Date` for canonical ISO timestamps, normalises non-canonical
 * strings, and degrades to `null` for anything malformed (matching the
 * "silently drop invalid filter rather than 500" contract the rest of
 * this route uses for unrecognised query values).
 */
describe("adminFoundationAudits parseIsoTimestamp", () => {
  it("returns a Date for a canonical ISO-8601 string", () => {
    const result = parseIsoTimestamp("2026-04-25T12:00:00.000Z");
    expect(result).toBeInstanceOf(Date);
    expect(result?.toISOString()).toBe("2026-04-25T12:00:00.000Z");
  });

  it.each([
    ["2026-04-25", "2026-04-25T00:00:00.000Z"],
    ["2026-04-25T12:00Z", "2026-04-25T12:00:00.000Z"],
    ["2026-04-25T12:00:00Z", "2026-04-25T12:00:00.000Z"],
    ["2026-04-25T12:00:00.000Z", "2026-04-25T12:00:00.000Z"],
    ["2026-04-25T12:00:00+00:00", "2026-04-25T12:00:00.000Z"],
    ["2026-04-25T07:00:00-05:00", "2026-04-25T12:00:00.000Z"],
  ])(
    "accepts ISO variants with explicit zone (or date-only) and normalises %s to %s",
    (raw, expectedIso) => {
      const result = parseIsoTimestamp(raw);
      expect(result?.toISOString()).toBe(expectedIso);
    },
  );

  it("trims whitespace before parsing so a stray space doesn't kill the filter", () => {
    const result = parseIsoTimestamp("  2026-04-25T12:00:00Z  ");
    expect(result?.toISOString()).toBe("2026-04-25T12:00:00.000Z");
  });

  it.each([
    ["undefined", undefined],
    ["null", null],
    ["empty string", ""],
    ["whitespace only", "   "],
    ["non-string number", 42],
    ["non-string array (Express repeated query)", ["2026-04-25T00:00:00Z"]],
    ["unparseable text", "not-a-date"],
    ["impossible date that still passes the shape check", "2026-13-99"],
    // Non-ISO formats Date.parse would otherwise accept on some runtimes
    // — we deliberately reject these so SQL bounds stay deterministic
    // regardless of which JS engine the API server is running on.
    ["RFC-2822 with named zone", "Fri, 25 Apr 2026 12:00:00 GMT"],
    ["US locale slash form", "04/25/2026"],
    ["unix epoch millis as text", "1745582400000"],
    // Zoneless datetimes are rejected on purpose — `Date.parse` would
    // interpret these in the server's local zone, which is non-
    // deterministic across deploys.
    ["datetime without zone", "2026-04-25T12:00"],
    ["datetime with seconds but no zone", "2026-04-25T12:00:00"],
  ])(
    "returns null for %s so the filter silently degrades to 'no bound'",
    (_label, raw) => {
      expect(parseIsoTimestamp(raw)).toBeNull();
    },
  );
});
