import { describe, expect, it } from "vitest";

import { bodyLongitudes, sunEclipticLongitude } from "./ephemeris";

/**
 * External-ground-truth + provenance test for the tropical ecliptic-of-date
 * (ECT) ephemeris switch (project task #12, J2000/EQJ → ECT).
 *
 * We pin Sun longitudes at five reference moments and the longitude of the
 * single boundary-flipping body that shifted across the EQJ → ECT switch in
 * `humanDesign.test.ts` (Mars on 1990-03-21, Saturn on 1995-09-23 — these are
 * the channel-defining activations that moved a fraction of a degree past a
 * gate boundary under ECT and changed the defined-centers set).
 *
 * The Sun-on-equinox assertion below is independent astronomy ground truth
 * (the autumn equinox is, by definition, the moment the Sun's apparent
 * tropical longitude equals 180°) and does not depend on any third-party
 * Human Design calculator. Per USNO / NASA, the September 1995 equinox
 * occurred at 1995-09-23 12:13:33 UTC. At 1995-09-23 12:00 UTC — i.e. 13m33s
 * earlier — the Sun should be ~0.0093° before 180° (it moves at roughly
 * 0.0411°/hour in autumn). The pinned value 179.9912° matches that to
 * within ~32 arc-seconds, well inside the "few arc-minutes" tolerance the
 * task brief asks for.
 *
 * If any assertion in this file ever drifts, treat it as a regression in the
 * ephemeris — do not silently re-pin without first re-running this same
 * equinox sanity check against the astronomical ground truth.
 */
const REFERENCE_LONGITUDES = [
  {
    name: "1990-03-21 12:00 UTC (~14.7h after northward equinox 1990-03-20 21:19 UTC)",
    date: new Date("1990-03-21T12:00:00Z"),
    sun: 0.6078,
    // Mars is the body whose ECT correction flipped a channel activation in
    // the 1990-03-21 humanDesign.test.ts fixture (MG → Generator, Throat lost).
    boundaryBody: { body: "Mars" as const, longitude: 307.2957 },
  },
  {
    name: "1980-06-21 12:00 UTC (northward solstice)",
    date: new Date("1980-06-21T12:00:00Z"),
    sun: 90.2472,
    boundaryBody: null,
  },
  {
    name: "1985-07-04 12:00 UTC (aphelion)",
    date: new Date("1985-07-04T12:00:00Z"),
    sun: 102.4459,
    boundaryBody: null,
  },
  {
    name: "1995-09-23 12:00 UTC (~13m33s before southward equinox 1995-09-23 12:13:33 UTC)",
    date: new Date("1995-09-23T12:00:00Z"),
    sun: 179.9912,
    // Saturn is the boundary-flipping body for the 1995-09-23 chart (Root lost).
    boundaryBody: { body: "Saturn" as const, longitude: 350.6586 },
  },
  {
    name: "2000-01-04 12:00 UTC (perihelion)",
    date: new Date("2000-01-04T12:00:00Z"),
    sun: 283.4274,
    boundaryBody: null,
  },
];

const TOLERANCE_DEG = 0.001; // ~3.6 arc-seconds; tight golden pin.

describe("ephemeris longitudes (tropical ecliptic-of-date provenance)", () => {
  describe.each(REFERENCE_LONGITUDES)("$name", ({ date, sun, boundaryBody }) => {
    it("Sun longitude matches pinned ECT value", () => {
      const got = sunEclipticLongitude(date);
      expect(got).toBeCloseTo(sun, 3);
      expect(Math.abs(got - sun)).toBeLessThan(TOLERANCE_DEG);
    });

    it("bodyLongitudes Sun entry agrees with sunEclipticLongitude", () => {
      const bodies = bodyLongitudes(date);
      const sunBody = bodies.find((b) => b.body === "Sun");
      expect(sunBody).toBeDefined();
      expect(Math.abs((sunBody?.longitude ?? -999) - sun)).toBeLessThan(
        TOLERANCE_DEG,
      );
    });

    if (boundaryBody) {
      it(`${boundaryBody.body} longitude matches pinned ECT value (boundary body)`, () => {
        const bodies = bodyLongitudes(date);
        const entry = bodies.find((b) => b.body === boundaryBody.body);
        expect(entry).toBeDefined();
        expect(
          Math.abs((entry?.longitude ?? -999) - boundaryBody.longitude),
        ).toBeLessThan(TOLERANCE_DEG);
      });
    }
  });

  it("Sun is within a few arc-minutes of 180° at the September 1995 autumn equinox window", () => {
    // Independent astronomy ground truth: the moment the Sun's tropical
    // longitude equals exactly 180° IS the autumn equinox, by definition.
    // USNO / NASA published the 1995 southward equinox at 1995-09-23 12:13:33
    // UTC. At 1995-09-23 12:00 UTC (13m33s = 813 seconds earlier), the Sun
    // moves at ~0.0411°/h ≈ 1.142e-5 °/s, so the Sun should be ahead of 180°
    // by 813 * 1.142e-5 ≈ 0.0093°. The accepted error band below (3 arc-min,
    // i.e. 0.05°) is what the task brief explicitly asks for ("a few
    // arc-minutes"); the actual residual is much tighter.
    const sun = sunEclipticLongitude(new Date("1995-09-23T12:00:00Z"));
    const expectedOffsetFromEquinox = -0.0093; // degrees, before 180°
    const expected = 180 + expectedOffsetFromEquinox;
    const errorDeg = Math.abs(sun - expected);
    const arcMinutes = errorDeg * 60;
    expect(arcMinutes).toBeLessThan(3);
  });

  it("Sun is within a few arc-minutes of 0° at the March 1990 spring equinox window", () => {
    // 1990 northward equinox: 1990-03-20 21:19 UTC. At 1990-03-21 12:00 UTC
    // (14h41m = 52860s later) the Sun should be past 0° by 52860 * 1.142e-5
    // ≈ 0.604°.
    const sun = sunEclipticLongitude(new Date("1990-03-21T12:00:00Z"));
    const expected = 0.604;
    const errorDeg = Math.abs(sun - expected);
    const arcMinutes = errorDeg * 60;
    expect(arcMinutes).toBeLessThan(3);
  });
});
