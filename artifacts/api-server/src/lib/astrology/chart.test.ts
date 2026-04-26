import { describe, expect, it } from "vitest";

import { computeNatalChart } from "./chart";

/**
 * Reference natal charts. These pin the full natal chart output (bodies,
 * ascendant, midheaven, houses, aspects) for a handful of births that exercise
 * the main code paths:
 *
 *   1. Full data (date + time + location) for a Northern-hemisphere chart.
 *   2. Full data for a Southern-hemisphere, near-equator chart in a different
 *      timezone — exercises non-trivial whole-sign house assignments.
 *   3. No birth time — exercises the `hasTime: false` branch that nulls the
 *      ascendant and midheaven and falls back to a 0°-anchored house cusp ring.
 *
 * The recorded snapshots below are golden values. Any drift means an
 * underlying change to the ephemeris, the ascendant/MC formulas, the whole-
 * sign mapping, the aspect orbs, or the body list — all of which would shift
 * what end users see and should be reviewed deliberately.
 */
const REFERENCE_CHARTS = [
  {
    name: "1990-03-21 07:30 Tokyo (full data, northern hemisphere)",
    input: {
      birthDate: "1990-03-21",
      birthTime: "07:30",
      birthHasTime: true,
      birthTimezone: "Asia/Tokyo",
      birthLat: 35.6762,
      birthLon: 139.6503,
    },
  },
  {
    name: "1985-07-04 14:15 São Paulo (full data, southern hemisphere)",
    input: {
      birthDate: "1985-07-04",
      birthTime: "14:15",
      birthHasTime: true,
      birthTimezone: "America/Sao_Paulo",
      birthLat: -23.5505,
      birthLon: -46.6333,
    },
  },
  {
    name: "1995-09-23 no time New York (hasTime=false fallback)",
    input: {
      birthDate: "1995-09-23",
      birthTime: null,
      birthHasTime: false,
      birthTimezone: "America/New_York",
      birthLat: 40.7128,
      birthLon: -74.006,
    },
  },
] as const;

describe("computeNatalChart reference snapshots", () => {
  for (const ref of REFERENCE_CHARTS) {
    it(`matches recorded snapshot — ${ref.name}`, () => {
      const chart = computeNatalChart(ref.input);
      // Drop `utc` from the snapshot: it's a Date object whose serialized form
      // is brittle across environments and is fully determined by the input.
      // Everything else (placements, angles, houses, aspects) is what we care
      // about pinning.
      const { utc: _utc, ...rest } = chart;
      expect(rest).toMatchSnapshot();
    });
  }

  it("hasTime=false chart has null asc/MC and 0°-anchored fallback houses", () => {
    const chart = computeNatalChart({
      birthDate: "1995-09-23",
      birthTime: null,
      birthHasTime: false,
      birthTimezone: "America/New_York",
      birthLat: 40.7128,
      birthLon: -74.006,
    });
    expect(chart.hasTime).toBe(false);
    expect(chart.ascendant).toBeNull();
    expect(chart.midheaven).toBeNull();
    expect(chart.houses).toEqual([
      0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330,
    ]);
    for (const body of chart.bodies) {
      expect(body.house).toBeNull();
    }
  });
});
