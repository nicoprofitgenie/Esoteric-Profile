import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";

import { mockInsights } from "@/test/fixtures";
import type { InsightsPayload } from "@workspace/api-client-react";

const state = vi.hoisted(() => ({
  insights: undefined as unknown,
}));

vi.mock("@workspace/api-client-react", async () => {
  const { apiMocks } = await import("@/test/api-mocks");
  return {
    useGetMyInsights: () => state.insights ?? apiMocks.useGetMyInsights(),
  };
});

import Chart from "./chart";
import { TooltipProvider } from "@/components/ui/tooltip";

function renderChart() {
  return render(
    <TooltipProvider>
      <Chart />
    </TooltipProvider>,
  );
}

beforeEach(() => {
  state.insights = undefined;
});

describe("Chart page smoke", () => {
  it("renders the natal blueprint and breakdown panels", () => {
    renderChart();

    expect(screen.getByText(/The Blueprint/i)).toBeInTheDocument();
    expect(screen.getByText(/Human Design/i)).toBeInTheDocument();
    expect(screen.getByText(/Chaldean Numerology/i)).toBeInTheDocument();
    expect(screen.getByText(mockInsights.humanDesign.type)).toBeInTheDocument();
  });

  it("renders the loading state while insights are being fetched", () => {
    state.insights = { data: undefined, isLoading: true };

    renderChart();

    expect(screen.getByText(/LOADING INSIGHTS/i)).toBeInTheDocument();
  });

  it("renders the error fallback when insights are missing", () => {
    state.insights = { data: undefined, isLoading: false };

    renderChart();

    expect(screen.getByText(/Unable to load insights/i)).toBeInTheDocument();
  });
});

// End-to-end coverage for the lighter Blueprint placements introduced in
// task #52. These render the real `Chart` page against fixture insights and
// assert the per-card four-line shape (intro + sign + house + guidance) and
// the no-birth-time fallback (no-time note visible, house line absent,
// guidance line still present). They run as part of the regular eso-app
// Vitest suite so CI fails immediately if the placement card structure
// regresses.
const sunBody = mockInsights.astrology.bodies.find((b) => b.body === "Sun")!;
const moonBody = mockInsights.astrology.bodies.find((b) => b.body === "Moon")!;

function insightsWithTime(): InsightsPayload {
  return {
    ...mockInsights,
    astrology: {
      ...mockInsights.astrology,
      hasTime: true,
      ascendant: 215.5,
      bodies: [
        { ...sunBody, sign: "Gemini", house: 10 },
        { ...moonBody, sign: "Cancer", house: 11 },
      ],
    },
  };
}

function insightsWithoutTime(): InsightsPayload {
  return {
    ...mockInsights,
    astrology: {
      ...mockInsights.astrology,
      hasTime: false,
      ascendant: null,
      bodies: [
        { ...sunBody, sign: "Gemini", house: null },
        { ...moonBody, sign: "Cancer", house: null },
      ],
    },
  };
}

describe("Chart placement cards", () => {
  it("renders intro + sign + house + guidance for the with-birth-time case", () => {
    state.insights = { data: insightsWithTime(), isLoading: false };

    renderChart();

    // No-time note must be absent when we know the birth time.
    expect(screen.queryByTestId("placements-no-time-note")).toBeNull();

    // Ascendant card is only rendered when the birth time is known.
    const asc = screen.getByTestId("placement-ascendant");
    expect(
      within(asc).getByRole("heading", { level: 3 }).textContent,
    ).toMatch(/^Ascendant in /);

    const sun = screen.getByTestId("placement-sun");
    const sunHeading = within(sun).getByRole("heading", { level: 3 });
    expect(sunHeading.textContent).toMatch(/^Sun in Gemini/);

    const sunParagraphs = sun.querySelectorAll("p");
    // intro, sign sentence, house sentence, guidance sentence.
    expect(sunParagraphs.length).toBe(4);

    const [intro, sign, house, guidance] = Array.from(sunParagraphs).map(
      (p) => p.textContent?.trim() ?? "",
    );
    expect(intro).toBe(
      "Your ego, identity, and the part of you that wants to shine.",
    );
    expect(sign).toBe(
      "In Gemini, your core self is curious, quick-witted, and easily bored.",
    );
    expect(house).toMatch(/^It plays out in your tenth house — /);
    expect(house.endsWith(".")).toBe(true);
    expect(guidance).toMatch(/^Lead with this: /);
    expect(guidance.length).toBeGreaterThan("Lead with this: ".length + 1);
    expect(guidance.endsWith(".")).toBe(true);
    // The guidance line is always italic — it's the visual anchor for the
    // new per-body voice and must keep that styling.
    expect(sunParagraphs[3]!.className).toMatch(/\bitalic\b/);
  });

  it("hides house lines but still shows a guidance line in the no-birth-time case", () => {
    state.insights = { data: insightsWithoutTime(), isLoading: false };

    renderChart();

    const note = screen.getByTestId("placements-no-time-note");
    expect(note).toBeInTheDocument();
    expect(note.textContent).toMatch(
      /Add a birth time in Settings to unlock house readings\./,
    );

    // No Ascendant card without a birth time.
    expect(screen.queryByTestId("placement-ascendant")).toBeNull();

    const sun = screen.getByTestId("placement-sun");
    expect(
      within(sun).getByRole("heading", { level: 3 }).textContent,
    ).toMatch(/^Sun in Gemini/);

    const sunParagraphs = sun.querySelectorAll("p");
    // intro, sign sentence, guidance sentence — no house sentence.
    expect(sunParagraphs.length).toBe(3);
    const [intro, sign, guidance] = Array.from(sunParagraphs).map(
      (p) => p.textContent?.trim() ?? "",
    );
    expect(intro).toBe(
      "Your ego, identity, and the part of you that wants to shine.",
    );
    expect(sign).toBe(
      "In Gemini, your core self is curious, quick-witted, and easily bored.",
    );
    // Defensive: nothing inside the Sun card should look like a house line.
    expect(sun.textContent ?? "").not.toMatch(/It plays out in your /);
    expect(guidance).toMatch(/^Lead with this: /);
    expect(guidance.length).toBeGreaterThan("Lead with this: ".length + 1);
    expect(sunParagraphs[2]!.className).toMatch(/\bitalic\b/);

    // A second body card (Moon) should also keep a guidance line as its
    // last paragraph and contain no house sentence.
    const moon = screen.getByTestId("placement-moon");
    const moonParagraphs = moon.querySelectorAll("p");
    expect(moonParagraphs.length).toBe(3);
    expect(moon.textContent ?? "").not.toMatch(/It plays out in your /);
    const moonGuidance = moonParagraphs[2]!;
    expect(moonGuidance.className).toMatch(/\bitalic\b/);
    expect((moonGuidance.textContent ?? "").trim().length).toBeGreaterThan(0);
  });
});
