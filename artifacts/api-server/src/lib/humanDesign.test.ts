import { describe, expect, it } from "vitest";

import { sunEclipticLongitude } from "./astrology/ephemeris";
import { computeHumanDesign, findDesignMoment } from "./humanDesign";

/**
 * Reference charts. Dates are deliberately spread across the seasonal cycle
 * (equinoxes, solstices, perihelion, aphelion) because the Sun's apparent
 * speed varies measurably between them — those are exactly the regions where
 * a sloppy 88-day approximation would shift the design Sun gate.
 *
 * The expected values below were captured from the implementation at the
 * moment this test was written. They are golden values: any drift means
 * either the ephemeris, the design-moment solver, or the gate wheel changed,
 * and that change should be reviewed deliberately.
 *
 * Two fixtures (1990-03-21 and 1995-09-23) were re-pinned when the ephemeris
 * switched from J2000 ecliptic to ecliptic-of-date (EQJ → ECT) so that body
 * longitudes match the convention used by Swiss Ephemeris and the major
 * Human Design calculators. Every fixture's natal AND design Sun gate/line
 * is unchanged across the switch — gate boundaries (~5.625°) are wide enough
 * that an ECT correction never moves the Sun across one. The two fixtures
 * that shifted are border cases where a minor planet (not the Sun) was
 * sitting on a channel-defining gate boundary; the more accurate ECT
 * calculation moved that planet just enough to flip a single channel
 * activation. The downstream type/centers fields are recomputed from the
 * gate set, which is why they shift even though the Sun is steady.
 */
const REFERENCE_CHARTS = [
  {
    name: "Northward equinox 1990-03-21 12:00 UTC",
    date: new Date("1990-03-21T12:00:00Z"),
    expected: {
      type: "Generator",
      authority: "Sacral",
      profile: "1/3",
      natalSunGate: 25,
      natalSunLine: 1,
      designSunGate: 10,
      designSunLine: 3,
      // Throat dropped (and the type demoted from MG → Generator) under ECT
      // because the channel that defined Throat in this chart hung off a
      // Mars activation that was sitting on the gate boundary; the ECT
      // correction shifted Mars just past that boundary.
      definedCenters: ["G", "Sacral"],
      channelsCount: 1,
    },
  },
  {
    name: "Northward solstice 1980-06-21 12:00 UTC",
    date: new Date("1980-06-21T12:00:00Z"),
    expected: {
      type: "Generator",
      authority: "Sacral",
      profile: "1/3",
      natalSunGate: 15,
      natalSunLine: 1,
      designSunGate: 25,
      designSunLine: 3,
      definedCenters: ["G", "Spleen", "Sacral"],
      channelsCount: 2,
    },
  },
  {
    name: "Aphelion 1985-07-04 12:00 UTC",
    date: new Date("1985-07-04T12:00:00Z"),
    expected: {
      type: "Manifesting Generator",
      authority: "Sacral",
      profile: "2/4",
      natalSunGate: 39,
      natalSunLine: 2,
      designSunGate: 21,
      designSunLine: 4,
      definedCenters: ["G", "Throat", "Sacral", "Spleen", "Root"],
      channelsCount: 3,
    },
  },
  {
    name: "Southward equinox 1995-09-23 12:00 UTC",
    date: new Date("1995-09-23T12:00:00Z"),
    expected: {
      type: "Manifesting Generator",
      authority: "Emotional (Solar Plexus)",
      profile: "6/3",
      natalSunGate: 6,
      natalSunLine: 6,
      designSunGate: 15,
      designSunLine: 3,
      // Root dropped under ECT for the same border-case reason as the
      // 1990-03-21 fixture. The type stays MG because Sacral remains
      // defined and the motor-to-throat path is unaffected.
      definedCenters: [
        "G",
        "Sacral",
        "Solar Plexus",
        "Spleen",
        "Throat",
      ],
      channelsCount: 3,
    },
  },
  {
    name: "Perihelion 2000-01-04 12:00 UTC",
    date: new Date("2000-01-04T12:00:00Z"),
    expected: {
      type: "Generator",
      authority: "Emotional (Solar Plexus)",
      profile: "3/5",
      natalSunGate: 38,
      natalSunLine: 3,
      designSunGate: 48,
      designSunLine: 5,
      definedCenters: ["Sacral", "Root", "Spleen", "Solar Plexus"],
      channelsCount: 3,
    },
  },
] as const;

describe("computeHumanDesign — golden reference charts", () => {
  for (const chart of REFERENCE_CHARTS) {
    it(chart.name, () => {
      const hd = computeHumanDesign(chart.date);

      expect(hd.type).toBe(chart.expected.type);
      expect(hd.authority).toBe(chart.expected.authority);
      expect(hd.profile).toBe(chart.expected.profile);

      const natalSun = hd.gates.find(
        (g) => g.body === "Sun" && g.side === "personality",
      );
      const designSun = hd.gates.find(
        (g) => g.body === "Sun" && g.side === "design",
      );
      expect(natalSun, "personality Sun activation").toBeDefined();
      expect(designSun, "design Sun activation").toBeDefined();

      expect(natalSun!.gate).toBe(chart.expected.natalSunGate);
      expect(natalSun!.line).toBe(chart.expected.natalSunLine);
      expect(designSun!.gate).toBe(chart.expected.designSunGate);
      expect(designSun!.line).toBe(chart.expected.designSunLine);

      expect([...hd.definedCenters].sort()).toEqual(
        [...chart.expected.definedCenters].sort(),
      );
      expect(hd.channels).toHaveLength(chart.expected.channelsCount);
    });
  }
});

/**
 * Wrap the signed angular delta to (-180, 180] so we can compare two
 * longitudes without worrying about which side of the 0/360° seam they
 * landed on.
 */
function signedAngularDelta(deg: number): number {
  let d = (((deg + 180) % 360) + 360) % 360 - 180;
  if (d <= -180) d += 360;
  return d;
}

describe("findDesignMoment — Sun is exactly 88° behind natal Sun", () => {
  /**
   * Sweep one mid-month UTC noon birth across a full year. The 88° solar arc
   * is the defining property of the HD design moment, so this is the test
   * that has to hold no matter what — even if the seasonal Sun speed changes
   * by ~7% between perihelion and aphelion. We give a 1e-6° tolerance, which
   * is ~3,800× tighter than the smallest HD subdivision (a "base") and
   * an order of magnitude looser than the solver's own convergence target
   * so noise in the underlying ephemeris cannot flake the test.
   */
  const TOLERANCE_DEG = 1e-6;

  for (let month = 0; month < 12; month++) {
    const birth = new Date(Date.UTC(1985, month, 15, 12, 0, 0));
    const monthLabel = birth.toISOString().slice(0, 10);

    it(`Sun(design) ≈ Sun(natal) − 88°  for ${monthLabel}`, () => {
      const sunBirth = sunEclipticLongitude(birth);
      const designDate = findDesignMoment(birth);
      const sunDesign = sunEclipticLongitude(designDate);
      const diff = signedAngularDelta(sunDesign - (sunBirth - 88));

      expect(Math.abs(diff)).toBeLessThan(TOLERANCE_DEG);

      // And the design moment must land in the past. The Sun's apparent speed
      // varies from ~1.019°/day (perihelion in early January) to ~0.953°/day
      // (aphelion in early July), so 88° corresponds to roughly 86.4–92.3
      // calendar days depending on the season.
      const daysBack = (birth.getTime() - designDate.getTime()) / 86400000;
      expect(daysBack).toBeGreaterThan(86);
      expect(daysBack).toBeLessThan(93);
    });
  }
});
