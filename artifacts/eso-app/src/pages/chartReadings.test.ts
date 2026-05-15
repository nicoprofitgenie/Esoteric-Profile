import { describe, expect, it } from "vitest";

import {
  BODY_INFO,
  buildPlacementReading,
  buildAscendantReading,
  signFromLongitude,
  type BodyKey,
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
  it("renders Sun in Leo (9th house) with tightened intro, sign, house, and guidance lines", () => {
    const r = buildPlacementReading("Sun", "Leo", 9)!;
    expect(r.title).toBe("Sun in Leo");
    expect(r.intro).toMatch(/ego/i);
    expect(r.signSentence).toBe(
      "In Leo, your core self is warm, expressive, and unafraid of the spotlight.",
    );
    expect(r.houseSentence).toBe(
      "It plays out in your ninth house — philosophy, faith, education, and the long view.",
    );
    expect(r.guidanceSentence).toMatch(/Lead with this/);
    // Sun guidance is house-driven when a house is present.
    expect(r.guidanceSentence).toContain("travel, study");
  });

  it("renders Moon in Scorpio (1st house) with house-driven guidance", () => {
    const r = buildPlacementReading("Moon", "Scorpio", 1)!;
    expect(r.title).toBe("Moon in Scorpio");
    expect(r.signSentence).toMatch(/emotional inner life is intense, perceptive/);
    expect(r.houseSentence).toMatch(/first house/);
    expect(r.guidanceSentence).toMatch(/^To feel okay,/);
    expect(r.guidanceSentence).toContain("presence");
  });

  it("uses sign-driven guidance for Mercury, Venus, Mars, Jupiter, Saturn, NorthNode, Chiron", () => {
    expect(buildPlacementReading("Mercury", "Gemini", 3)!.guidanceSentence).toMatch(
      /^When in doubt,.*follow your curiosity/,
    );
    expect(buildPlacementReading("Venus", "Taurus", 2)!.guidanceSentence).toMatch(
      /^In love and beauty,.*go slow/,
    );
    expect(buildPlacementReading("Mars", "Aries", 1)!.guidanceSentence).toMatch(
      /^When you take action,.*act on the instinct/,
    );
    expect(buildPlacementReading("Jupiter", "Sagittarius", 9)!.guidanceSentence).toMatch(
      /^You grow when you.*say yes to the bigger horizon/,
    );
    expect(buildPlacementReading("Saturn", "Capricorn", 10)!.guidanceSentence).toMatch(
      /discipline.*play the long game/,
    );
    expect(buildPlacementReading("NorthNode", "Libra", 7)!.guidanceSentence).toMatch(
      /^Your growth edge is to.*weigh the room/,
    );
    expect(buildPlacementReading("Chiron", "Pisces", 12)!.guidanceSentence).toMatch(
      /^Your healing comes when you.*make space to feel/,
    );
  });

  it("uses generational framing in both sign and guidance for outer planets", () => {
    for (const body of ["Uranus", "Neptune", "Pluto"] as BodyKey[]) {
      const r = buildPlacementReading(body, "Capricorn", 3)!;
      expect(r.signSentence).toContain("your entire generation's");
      expect(r.guidanceSentence).toMatch(/generational signature/);
      expect(r.guidanceSentence).not.toMatch(/Lead with this/);
    }

    const sun = buildPlacementReading("Sun", "Capricorn", 3)!;
    expect(sun.signSentence).toContain("your core self");
    expect(sun.signSentence).not.toContain("generation");
    expect(sun.guidanceSentence).not.toMatch(/generational/);
  });

  it("returns a null houseSentence and falls back to sign-driven guidance for Sun/Moon when no birth time is known", () => {
    const sun = buildPlacementReading("Sun", "Leo", null)!;
    expect(sun.houseSentence).toBeNull();
    expect(sun.guidanceSentence).toMatch(/^Lead with this:.*let yourself be seen/);

    const moon = buildPlacementReading("Moon", "Cancer", null)!;
    expect(moon.houseSentence).toBeNull();
    expect(moon.guidanceSentence).toMatch(/^To feel okay,.*honor what you feel/);

    const mercury = buildPlacementReading("Mercury", "Cancer", null)!;
    expect(mercury.houseSentence).toBeNull();
    // Mercury guidance never depends on the house, so it stays the same with or without one.
    expect(mercury.guidanceSentence).toBe(
      buildPlacementReading("Mercury", "Cancer", 5)!.guidanceSentence,
    );
  });

  it("produces a guidance line for every supported body", () => {
    const bodies = Object.keys(BODY_INFO) as BodyKey[];
    for (const body of bodies) {
      const r = buildPlacementReading(body, "Aries", 1)!;
      expect(r.guidanceSentence.length).toBeGreaterThan(0);
    }
  });

  it("returns null for an unknown body or sign", () => {
    expect(buildPlacementReading("Eris", "Leo", 1)).toBeNull();
    expect(buildPlacementReading("Sun", "Ophiuchus", 1)).toBeNull();
  });
});

describe("buildAscendantReading", () => {
  it("renders Ascendant in Scorpio with no house sentence and sign-driven guidance", () => {
    const r = buildAscendantReading("Scorpio")!;
    expect(r.title).toBe("Ascendant in Scorpio");
    expect(r.intro).toMatch(/mask you wear/);
    expect(r.signSentence).toBe(
      "In Scorpio, you tend to come across as intense, perceptive, and drawn to what lies beneath.",
    );
    expect(r.houseSentence).toBeNull();
    expect(r.guidanceSentence).toMatch(/^When you walk into a room,.*go deeper/);
  });

  it("renders the exact shape for Ascendant in Aries", () => {
    const r = buildAscendantReading("Aries")!;
    expect(r).toEqual({
      title: "Ascendant in Aries",
      intro: "The mask you wear when you meet the world.",
      signSentence:
        "In Aries, you tend to come across as bold, direct, and quick to act.",
      houseSentence: null,
      guidanceSentence:
        "When you walk into a room, act on the instinct before you talk yourself out of it.",
    });
    expect(r.guidanceSentence.startsWith("When you walk into a room,")).toBe(true);
    expect(r.guidanceSentence.length).toBeGreaterThan(
      "When you walk into a room,".length,
    );
  });

  it("renders the exact shape for Ascendant in Pisces", () => {
    const r = buildAscendantReading("Pisces")!;
    expect(r).toEqual({
      title: "Ascendant in Pisces",
      intro: "The mask you wear when you meet the world.",
      signSentence:
        "In Pisces, you tend to come across as dreamy, empathetic, and porous to the world around you.",
      houseSentence: null,
      guidanceSentence:
        "When you walk into a room, make space to feel everything, then come back to shore.",
    });
    expect(r.guidanceSentence.startsWith("When you walk into a room,")).toBe(true);
    expect(r.guidanceSentence.length).toBeGreaterThan(
      "When you walk into a room,".length,
    );
  });

  it("returns null for an unknown sign", () => {
    expect(buildAscendantReading("Ophiuchus")).toBeNull();
    expect(buildAscendantReading("NotASign")).toBeNull();
  });
});
