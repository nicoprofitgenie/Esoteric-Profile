import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { addDays, format, startOfWeek } from "date-fns";

import type { CalendarDay, CalendarPayload } from "@workspace/api-client-react";

const state = vi.hoisted(() => ({
  calendar: undefined as unknown,
  window: undefined as unknown,
}));

vi.mock("@workspace/api-client-react", async () => {
  const { apiMocks } = await import("@/test/api-mocks");
  return {
    useGetMyCalendar: () => state.calendar ?? apiMocks.useGetMyCalendar(),
    useGetMyCalendarWindow: () =>
      state.window ?? apiMocks.useGetMyCalendarWindow(),
    getGetMyCalendarWindowQueryKey: apiMocks.getGetMyCalendarWindowQueryKey,
  };
});

import CalendarPage from "./calendar";

beforeEach(() => {
  state.calendar = undefined;
  state.window = undefined;
});

/**
 * Build a calendar payload covering the week the page will actually render
 * for "today". This keeps the click-through test robust against the system
 * clock, instead of pinning the fixture to a single hard-coded week.
 */
function buildCurrentWeekCalendar(): CalendarPayload {
  const start = startOfWeek(new Date(), { weekStartsOn: 0 });
  const baseDay = (date: string): CalendarDay => ({
    date,
    lunarPhase: "Waxing Gibbous",
    lunarPhaseAngle: 210,
    moonSign: "Cancer",
    mercuryRetrograde: false,
    eclipseWindow: false,
    sacredWindows: [],
    birthEcho: null,
    compoundHarmonic: null,
    dailyScore: 60,
  });
  const days: CalendarDay[] = Array.from({ length: 7 }, (_, i) => {
    const d = addDays(start, i);
    const dateStr = format(d, "yyyy-MM-dd");
    if (i === 1) {
      return {
        ...baseDay(dateStr),
        sacredWindows: [
          {
            name: "Venus-Jupiter Trine",
            intensity: "high",
            description: "Benefic window.",
          },
        ],
      };
    }
    return baseDay(dateStr);
  });
  return {
    start: format(start, "yyyy-MM-dd"),
    end: format(addDays(start, 6), "yyyy-MM-dd"),
    days,
  };
}

describe("Calendar page smoke", () => {
  it("renders the calendar header and weekday grid", () => {
    render(<CalendarPage />);

    expect(screen.getByText(/The Calendar/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Week$/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Month$/i })).toBeInTheDocument();
    // Weekday header row is always present once data has loaded.
    expect(screen.getByText("Sun")).toBeInTheDocument();
    expect(screen.getByText("Sat")).toBeInTheDocument();
  });

  it("renders the loading spinner while the calendar is in flight", () => {
    state.calendar = { data: undefined, isLoading: true };

    const { container } = render(<CalendarPage />);

    // Header still renders; the grid is replaced by an animated spinner.
    expect(screen.getByText(/The Calendar/i)).toBeInTheDocument();
    expect(screen.queryByText("Sun")).not.toBeInTheDocument();
    expect(container.querySelector(".animate-spin")).not.toBeNull();
  });

  it("renders the empty fallback grid when calendar data is missing", () => {
    // No data, not loading: the page still mounts and renders an empty
    // weekday grid rather than throwing on `calendar.days`.
    state.calendar = { data: undefined, isLoading: false };

    render(<CalendarPage />);

    expect(screen.getByText(/The Calendar/i)).toBeInTheDocument();
    expect(screen.getByText("Sun")).toBeInTheDocument();
    expect(screen.getByText("Sat")).toBeInTheDocument();
  });

  it("renders the window-reading error fallback inside the day dialog", async () => {
    // Use a calendar payload anchored to the current week so the rendered
    // grid actually has clickable day cells.
    state.calendar = {
      data: buildCurrentWeekCalendar(),
      isLoading: false,
    };
    state.window = {
      data: undefined,
      isLoading: false,
      isError: true,
    };

    render(<CalendarPage />);

    // Open the day dialog by clicking any rendered day cell. Each day shows
    // its score ("60"), so we click the first such badge — the click bubbles
    // up to the cell's onClick handler.
    const dayScores = await screen.findAllByText("60");
    fireEvent.click(dayScores[0]!);

    const reflectionButton = await screen.findByRole("button", {
      name: /read this day's reflection/i,
    });
    fireEvent.click(reflectionButton);

    await waitFor(() =>
      expect(
        screen.getByText(/Could not load this window's reading/i),
      ).toBeInTheDocument(),
    );
  });
});
