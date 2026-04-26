import { describe, expect, it } from "vitest";

import { computeVedic } from "./vedic";

/**
 * Reference Vedic computations. These pin the Antahkarana module's output
 * (tithi/paksha, nakshatra + pada, faculty balance) for three reference
 * births spaced across the lunar cycle so we exercise both pakshas and a
 * range of nakshatras.
 *
 * The recorded snapshots below are golden values. Any drift means an
 * underlying change to the Lahiri ayanamsa, the nakshatra wheel, the tithi
 * arithmetic, or the elemental weight mapping that feeds Antahkarana — all
 * of which would shift what end users see in their Vedic reading and should
 * be reviewed deliberately.
 */
const REFERENCE_BIRTHS = [
  {
    name: "1990-03-21 00:00 UTC (krishna paksha, Navami)",
    utc: new Date("1990-03-21T00:00:00Z"),
  },
  {
    name: "1990-04-01 12:00 UTC (shukla paksha, Saptami)",
    utc: new Date("1990-04-01T12:00:00Z"),
  },
  {
    name: "1990-04-12 06:00 UTC (krishna paksha, Dvitiya)",
    utc: new Date("1990-04-12T06:00:00Z"),
  },
] as const;

describe("computeVedic reference snapshots", () => {
  for (const ref of REFERENCE_BIRTHS) {
    it(`matches recorded snapshot — ${ref.name}`, () => {
      const vedic = computeVedic(ref.utc);
      expect(vedic).toMatchSnapshot();
    });
  }
});
