import { describe, expect, it } from "vitest";

import { computeNatalChart } from "./astrology/chart";
import { computeHumanDesign } from "./humanDesign";
import { computeJungian } from "./jungian";

/**
 * Reference Jungian shadow profiles. These pin the full `computeJungian`
 * output (the five PRD-mandated named shadows — Contra-Sun, Pluto/12th-house,
 * Saturn complex, Moon-anima, Chiron wound — plus the emergent shadow seeds
 * from hard aspects and open HD centers, plus the integration lines) for
 * three reference births chosen to exercise distinct archetypes:
 *
 *   1. 1990-03-21 07:30 Tokyo — late-Pisces / early-Aries Sun (Northern
 *      hemisphere, full chart with houses).
 *   2. 1985-07-04 14:15 São Paulo — Cancer Sun (Southern hemisphere, full
 *      chart with non-trivial whole-sign house assignments).
 *   3. 1995-09-23 (no time) New York — Virgo Sun on the `hasTime: false`
 *      fallback path: ascendant/MC null, every body's house null. Exercises
 *      the citation/houseStr branches that must skip the house qualifier.
 *
 * The recorded snapshots below are golden values. Any drift means an
 * underlying change to the natal-chart placements feeding Jungian, the HD
 * open-center derivation, the SQUARE_THEMES / OPEN_CENTER_THEMES tables, the
 * named-shadow theme strings, or the integration-line heuristics — all of
 * which would shift what end users see in their Foundation Reading and
 * should be reviewed deliberately.
 */
const REFERENCE_BIRTHS = [
  {
    name: "1990-03-21 07:30 Tokyo (full chart, northern hemisphere)",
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
    name: "1985-07-04 14:15 São Paulo (full chart, southern hemisphere)",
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

describe("computeJungian reference snapshots", () => {
  for (const ref of REFERENCE_BIRTHS) {
    it(`matches recorded snapshot — ${ref.name}`, () => {
      const chart = computeNatalChart(ref.input);
      const hd = computeHumanDesign(chart.utc);
      const jungian = computeJungian(chart, hd);
      expect(jungian).toMatchSnapshot();
    });
  }

  it("always emits the five PRD-mandated named shadows when chart has Sun/Moon/Saturn/Pluto/Chiron", () => {
    const chart = computeNatalChart({
      birthDate: "1990-03-21",
      birthTime: "07:30",
      birthHasTime: true,
      birthTimezone: "Asia/Tokyo",
      birthLat: 35.6762,
      birthLon: 139.6503,
    });
    const hd = computeHumanDesign(chart.utc);
    const jungian = computeJungian(chart, hd);
    const names = jungian.namedShadows.map((s) => s.name).sort();
    expect(names).toEqual([
      "Chiron wound",
      "Contra-Sun",
      "Moon-anima",
      "Pluto / 12th-house",
      "Saturn complex",
    ]);
  });
});
