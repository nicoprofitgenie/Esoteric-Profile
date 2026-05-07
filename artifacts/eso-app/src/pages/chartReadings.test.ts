import { describe, expect, it } from "vitest";

import {
  buildPlacementReading,
  buildAscendantReading,
  signFromLongitude,
} from "./chartReadings";

describe("signFromLongitude", () => {
  it("maps 0° to Aries and 215.5° (Costar example) to Scorpio", () => {
    expect(signFromLongitude(0)).toBe("Aries");
    expect(signFromLongitude(215.5)).toBe("Scorpio");
    expect(signFromLongitude(120)).toBe("Leo");
    expect(signFromLongitude(-1)).toBe("Pisces");
    expect(signFromLongitude(720.5)).toBe("Aries");
  });
});

describe("buildPlacementReading", () => {
  it("renders Sun in Leo (9th house) with body intro, sign sentence, and house sentence", () => {
    const r = buildPlacementReading("Sun", "Leo", 9);
    expect(r).not.toBeNull();
    expect(r!.title).toBe("Sun in Leo");
    expect(r!.intro).toMatch(/Sun shapes your ego/);
    expect(r!.signSentence).toContain("Your Sun is in Leo");
    expect(r!.signSentence).toContain("your core self is");
    expect(r!.signSentence).toContain("warm, expressive");
    expect(r!.houseSentence).toContain("ninth house");
    expect(r!.houseSentence).toContain("philosophy, faith");
  });

  it("renders Moon in Scorpio (1st house)", () => {
    const r = buildPlacementReading("Moon", "Scorpio", 1)!;
    expect(r.title).toBe("Moon in Scorpio");
    expect(r.signSentence).toMatch(/emotional inner life is intense, perceptive/);
    expect(r.houseSentence).toMatch(/first house/);
  });

  it("uses generational framing for outer planets", () => {
    const uranus = buildPlacementReading("Uranus", "Capricorn", 3)!;
    expect(uranus.signSentence).toContain("your entire generation's");
    expect(uranus.signSentence).toContain("rebellious streak");

    const sun = buildPlacementReading("Sun", "Capricorn", 3)!;
    expect(sun.signSentence).toContain("your core self");
    expect(sun.signSentence).not.toContain("generation");
  });

  it("returns a null houseSentence when no birth time is known", () => {
    const r = buildPlacementReading("Mercury", "Cancer", null)!;
    expect(r.title).toBe("Mercury in Cancer");
    expect(r.houseSentence).toBeNull();
  });

  it("returns null for an unknown body or sign", () => {
    expect(buildPlacementReading("Eris", "Leo", 1)).toBeNull();
    expect(buildPlacementReading("Sun", "Ophiuchus", 1)).toBeNull();
  });
});

describe("buildAscendantReading", () => {
  it("renders Ascendant in Scorpio with no house sentence", () => {
    const r = buildAscendantReading("Scorpio")!;
    expect(r.title).toBe("Ascendant in Scorpio");
    expect(r.intro).toMatch(/mask you wear/);
    expect(r.signSentence).toContain("Your Ascendant is in Scorpio");
    expect(r.signSentence).toMatch(/intense, perceptive/);
    expect(r.houseSentence).toBeNull();
  });

  it("returns null for an unknown sign", () => {
    expect(buildAscendantReading("Ophiuchus")).toBeNull();
  });
});
