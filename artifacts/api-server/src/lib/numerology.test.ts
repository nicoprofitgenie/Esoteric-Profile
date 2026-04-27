import { describe, expect, it } from "vitest";

import { computeNumerology } from "./numerology";

/**
 * Reference numerology computations. These pin the Chaldean numerology output
 * (life path, expression, soul urge, personality, birth/compound day, monthly
 * triad, personal year, 4/8 warning, and three-scholar readings) for three
 * reference profiles chosen to exercise the master-number compounds 11, 22,
 * and 33 in the life path:
 *
 *   1. 2000-01-08 — life-path compound 11 (master).
 *   2. 2003-08-09 — life-path compound 22 (master).
 *   3. 1988-12-22 — life-path compound 33 (master).
 *
 * Each fixture also pins a fixed `referenceParts` so the personal-year value
 * is deterministic across runs (otherwise it would drift with `new Date()`).
 *
 * The recorded snapshots below are golden values. Any drift means an
 * underlying change to the Chaldean letter table, the reduction algorithm,
 * the four/eight warning logic, or the scholar reading tables — all of which
 * would shift what end users see in their numerology reading and should be
 * reviewed deliberately.
 */
const REFERENCE_PROFILES = [
  {
    name: "Aurora Vance — 2000-01-08 (life-path 11)",
    dailyName: "Aurora Vance",
    birthDateIso: "2000-01-08",
    referenceParts: { year: 2024, month: 6, day: 15 },
  },
  {
    name: "Marcus Leonidas — 2003-08-09 (life-path 22)",
    dailyName: "Marcus Leonidas",
    birthDateIso: "2003-08-09",
    referenceParts: { year: 2024, month: 6, day: 15 },
  },
  {
    name: "Seraphina Quill — 1988-12-22 (life-path 33)",
    dailyName: "Seraphina Quill",
    birthDateIso: "1988-12-22",
    referenceParts: { year: 2024, month: 6, day: 15 },
  },
] as const;

describe("computeNumerology reference snapshots", () => {
  for (const ref of REFERENCE_PROFILES) {
    it(`matches recorded snapshot — ${ref.name}`, () => {
      const numerology = computeNumerology(
        ref.dailyName,
        ref.birthDateIso,
        ref.referenceParts,
      );
      expect(numerology).toMatchSnapshot();
    });
  }

  it("preserves master-number compounds in the life-path field", () => {
    const eleven = computeNumerology("Aurora Vance", "2000-01-08", {
      year: 2024,
      month: 6,
      day: 15,
    });
    const twentyTwo = computeNumerology("Marcus Leonidas", "2003-08-09", {
      year: 2024,
      month: 6,
      day: 15,
    });
    const thirtyThree = computeNumerology("Seraphina Quill", "1988-12-22", {
      year: 2024,
      month: 6,
      day: 15,
    });
    expect(eleven.lifePath).toBe(11);
    expect(twentyTwo.lifePath).toBe(22);
    expect(thirtyThree.lifePath).toBe(33);
  });
});
