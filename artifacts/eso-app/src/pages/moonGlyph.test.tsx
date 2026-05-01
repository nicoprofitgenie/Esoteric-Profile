import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";

import { MoonGlyph, classifyPhase } from "./calendar";

describe("classifyPhase", () => {
  it.each([
    [0, "new"],
    [359.5, "new"],
    [90, "first-quarter"],
    [180, "full"],
    [270, "last-quarter"],
    [45, "waxing-crescent"],
    [135, "waxing-gibbous"],
    [225, "waning-gibbous"],
    [315, "waning-crescent"],
  ] as const)("classifies %s° as %s", (angle, expected) => {
    expect(classifyPhase(angle)).toBe(expected);
  });

  it("normalises out-of-range angles", () => {
    expect(classifyPhase(-1)).toBe("new");
    expect(classifyPhase(720)).toBe("new");
  });
});

describe("MoonGlyph cardinal rendering", () => {
  function renderGlyph(angle: number) {
    const { container } = render(<MoonGlyph angle={angle} />);
    return container.querySelector("svg")!;
  }

  it("New Moon: dark disc only, no lit overlay", () => {
    const svg = renderGlyph(0);
    expect(svg.getAttribute("data-phase")).toBe("new");
    // Only the background circle should be present.
    expect(svg.querySelectorAll("circle")).toHaveLength(1);
    expect(svg.querySelector("path")).toBeNull();
  });

  it("Full Moon: lit overlay covers the entire disc", () => {
    const svg = renderGlyph(180);
    expect(svg.getAttribute("data-phase")).toBe("full");
    // Background dark circle + a lit circle on top.
    expect(svg.querySelectorAll("circle")).toHaveLength(2);
  });

  it("First Quarter: lit half on the right (sweep=1)", () => {
    const svg = renderGlyph(90);
    expect(svg.getAttribute("data-phase")).toBe("first-quarter");
    const litPath = svg.querySelector("path")!;
    // sweep-flag=1 means the arc curves to the right of the M→endpoint
    // chord — i.e. fills the right half of the disc.
    expect(litPath.getAttribute("d")).toMatch(/A14,14 0 0 1 16,30/);
  });

  it("Last Quarter: lit half on the left (sweep=0)", () => {
    const svg = renderGlyph(270);
    expect(svg.getAttribute("data-phase")).toBe("last-quarter");
    const litPath = svg.querySelector("path")!;
    expect(litPath.getAttribute("d")).toMatch(/A14,14 0 0 0 16,30/);
  });
});

describe("MoonGlyph intermediate phases", () => {
  it("waxing crescent uses outer-sweep=1 (lit limb on the right)", () => {
    const { container } = render(<MoonGlyph angle={45} />);
    const svg = container.querySelector("svg")!;
    expect(svg.getAttribute("data-phase")).toBe("waxing-crescent");
    const d = svg.querySelector("path")!.getAttribute("d")!;
    // First arc starts with `a14,14 0 0,1` — right-side outer limb.
    expect(d).toMatch(/a14,14 0 0,1/);
  });

  it("waning gibbous uses outer-sweep=0 (lit limb on the left)", () => {
    const { container } = render(<MoonGlyph angle={225} />);
    const svg = container.querySelector("svg")!;
    expect(svg.getAttribute("data-phase")).toBe("waning-gibbous");
    const d = svg.querySelector("path")!.getAttribute("d")!;
    expect(d).toMatch(/a14,14 0 0,0/);
  });
});
