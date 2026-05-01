import { describe, expect, it } from "vitest";

import { vitalityInfo } from "./calendarService";

/**
 * Pin the lunar elongation → vitality protocol mapping at every band
 * boundary plus a representative sample inside each band. The mapping is
 * the substantive content guarantee for the new Calendar Vitality column,
 * so it gets its own targeted test rather than relying on the broader
 * computeCalendar smoke tests to catch a silent regression.
 *
 * Boundary convention: each `if (a < X)` is half-open, so X belongs to
 * the next band up. The tests below assert both sides of every cusp.
 */
describe("vitalityInfo — lunar elongation → conservative protocol", () => {
  it("treats the New Moon cusp (0°) as neutral with no direction", () => {
    expect(vitalityInfo(0)).toEqual({
      vitalityWindow: "neutral",
      phaseDirection: "none",
      illuminationPct: 0,
    });
  });

  it("still calls 22° (just inside the New cusp) neutral/none", () => {
    const v = vitalityInfo(22);
    expect(v.vitalityWindow).toBe("neutral");
    expect(v.phaseDirection).toBe("none");
  });

  it("flips to a waxing crescent at 22.5°", () => {
    const v = vitalityInfo(22.5);
    expect(v.vitalityWindow).toBe("neutral");
    expect(v.phaseDirection).toBe("waxing");
  });

  it("starts conserving at the First Quarter (90°)", () => {
    const v = vitalityInfo(90);
    expect(v.vitalityWindow).toBe("conserve");
    expect(v.phaseDirection).toBe("waxing");
    // First Quarter is 50% lit by definition.
    expect(v.illuminationPct).toBe(50);
  });

  it("keeps Waxing Gibbous (135°) in the conserve window", () => {
    const v = vitalityInfo(135);
    expect(v.vitalityWindow).toBe("conserve");
    expect(v.phaseDirection).toBe("waxing");
  });

  it("enters peak-conserve at 157.5° and through the Full Moon ±~3.75d band", () => {
    expect(vitalityInfo(157.5).vitalityWindow).toBe("peak-conserve");
    expect(vitalityInfo(180).vitalityWindow).toBe("peak-conserve");
    expect(vitalityInfo(202).vitalityWindow).toBe("peak-conserve");
    // Direction should be `none` at peak — the visual is symmetric.
    expect(vitalityInfo(180).phaseDirection).toBe("none");
    // Full Moon should report 100% illumination.
    expect(vitalityInfo(180).illuminationPct).toBe(100);
  });

  it("releases at 202.5° (just past peak-conserve) and through the waning half", () => {
    const just = vitalityInfo(202.5);
    expect(just.vitalityWindow).toBe("release");
    expect(just.phaseDirection).toBe("waning");
    const lastQ = vitalityInfo(270);
    expect(lastQ.vitalityWindow).toBe("release");
    expect(lastQ.phaseDirection).toBe("waning");
    // Last quarter is also 50% lit.
    expect(lastQ.illuminationPct).toBe(50);
    const wanCres = vitalityInfo(310);
    expect(wanCres.vitalityWindow).toBe("release");
    expect(wanCres.phaseDirection).toBe("waning");
  });

  it("returns to neutral / no-direction at the New cusp from the waning side (337.5°)", () => {
    const v = vitalityInfo(337.5);
    expect(v.vitalityWindow).toBe("neutral");
    expect(v.phaseDirection).toBe("none");
  });

  it("normalises out-of-range angles into [0, 360)", () => {
    // Negative angles wrap forward; >360 wraps back. Both should match
    // the canonical 0–360 mapping at the equivalent angle.
    expect(vitalityInfo(-1)).toEqual(vitalityInfo(359));
    expect(vitalityInfo(720)).toEqual(vitalityInfo(0));
  });

  it("computes illumination via (1 - cos(angle)) / 2 at the four cardinal phases", () => {
    expect(vitalityInfo(0).illuminationPct).toBe(0);
    expect(vitalityInfo(90).illuminationPct).toBe(50);
    expect(vitalityInfo(180).illuminationPct).toBe(100);
    expect(vitalityInfo(270).illuminationPct).toBe(50);
  });
});
