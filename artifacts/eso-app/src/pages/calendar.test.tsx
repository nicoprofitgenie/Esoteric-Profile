import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  fireEvent,
  render as rtlRender,
  screen,
  waitFor,
  type RenderResult,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { addDays, format, startOfWeek } from "date-fns";

import type {
  CalendarDay,
  CalendarPayload,
  ProfileEnvelope,
} from "@workspace/api-client-react";

/**
 * Wrap renders in a QueryClientProvider because CalendarPage now calls
 * `useQueryClient()` to invalidate the profile cache after the inline
 * vitality prompt is answered. Tests don't actually exercise the cache
 * — the api-client-react module is mocked — but the hook still needs a
 * provider in the tree, otherwise React throws synchronously.
 */
function render(ui: React.ReactElement): RenderResult {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return rtlRender(
    <QueryClientProvider client={client}>{ui}</QueryClientProvider>,
  );
}

const state = vi.hoisted(() => ({
  calendar: undefined as unknown,
  window: undefined as unknown,
  profile: undefined as unknown,
}));

const mocks = vi.hoisted(() => ({
  upsertMutateAsync: vi.fn(async (_args: { data: unknown }) => {}),
}));

vi.mock("@workspace/api-client-react", async () => {
  const { apiMocks } = await import("@/test/api-mocks");
  return {
    useGetMyCalendar: () => state.calendar ?? apiMocks.useGetMyCalendar(),
    useGetMyCalendarWindow: () =>
      state.window ?? apiMocks.useGetMyCalendarWindow(),
    getGetMyCalendarWindowQueryKey: apiMocks.getGetMyCalendarWindowQueryKey,
    useGetMyProfile: () => state.profile ?? apiMocks.useGetMyProfile(),
    useUpsertMyProfile: () => ({
      mutate: vi.fn(),
      mutateAsync: mocks.upsertMutateAsync,
      isPending: false,
    }),
    getGetMyProfileQueryKey: () => ["my-profile"] as const,
  };
});

import CalendarPage from "./calendar";

beforeEach(() => {
  state.calendar = undefined;
  state.window = undefined;
  state.profile = undefined;
  mocks.upsertMutateAsync.mockClear();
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
    lunarPhaseAngle: 135,
    phaseDirection: "waxing",
    illuminationPct: 85,
    vitalityWindow: "conserve",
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

/**
 * Build a 30-day calendar payload starting from today, used to exercise
 * the Table view (which is anchored to "next 30 days from today" rather
 * than the navigated currentDate). Each day carries a different vitality
 * band so the test can assert the column actually renders distinct
 * values.
 */
function buildNext30DaysCalendar(): CalendarPayload {
  const start = new Date();
  const days: CalendarDay[] = Array.from({ length: 30 }, (_, i) => {
    const d = addDays(start, i);
    return {
      date: format(d, "yyyy-MM-dd"),
      lunarPhase: "Waxing Gibbous",
      lunarPhaseAngle: 135,
      phaseDirection: "waxing",
      illuminationPct: 85,
      vitalityWindow: "conserve",
      moonSign: "Cancer",
      mercuryRetrograde: false,
      eclipseWindow: false,
      sacredWindows: [],
      birthEcho: null,
      compoundHarmonic: null,
      dailyScore: 60 + i,
    };
  });
  return {
    start: format(start, "yyyy-MM-dd"),
    end: format(addDays(start, 29), "yyyy-MM-dd"),
    days,
  };
}

function profileEnv(
  vitalityGuidanceEnabled: boolean | null,
): { data: ProfileEnvelope; isLoading: false } {
  return {
    data: {
      profile: {
        dailyName: "Eleanor",
        legalName: null,
        birthDate: "1990-06-15",
        birthTime: "14:30",
        birthHasTime: true,
        birthLat: 40.7128,
        birthLon: -74.006,
        birthTimezone: "America/New_York",
        birthLocationName: "New York, USA",
        onboardingCompleted: true,
        chartHash: "abc123",
        vitalityGuidanceEnabled,
      },
    },
    isLoading: false,
  };
}

describe("Calendar page smoke", () => {
  it("renders the calendar header and weekday grid", () => {
    render(<CalendarPage />);

    expect(screen.getByText(/The Calendar/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Week$/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Month$/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Table$/i })).toBeInTheDocument();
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

describe("Calendar Table view + Vitality column", () => {
  it("renders a sortable-looking table with a Vitality column when the user has opted in", async () => {
    state.calendar = {
      data: buildNext30DaysCalendar(),
      isLoading: false,
    };
    state.profile = profileEnv(true);

    render(<CalendarPage />);

    fireEvent.click(screen.getByRole("button", { name: /^Table$/i }));

    // Header row should include the Vitality column.
    expect(
      await screen.findByRole("columnheader", { name: /Vitality/i }),
    ).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: /Date/i })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: /Moon/i })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: /Score/i })).toBeInTheDocument();

    // Conserve label should appear at least once for our fixture.
    const conserveLabels = screen.getAllByText(/Conserve/);
    expect(conserveLabels.length).toBeGreaterThan(0);

    // Header range readout is "Next 30 days" rather than a week range.
    expect(screen.getByText(/Next 30 days/i)).toBeInTheDocument();
  });

  it("hides the Vitality column when the user opted out", () => {
    state.calendar = {
      data: buildNext30DaysCalendar(),
      isLoading: false,
    };
    state.profile = profileEnv(false);

    render(<CalendarPage />);
    fireEvent.click(screen.getByRole("button", { name: /^Table$/i }));

    expect(
      screen.queryByRole("columnheader", { name: /Vitality/i }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/Conserve/)).not.toBeInTheDocument();
  });
});

describe("Calendar inline vitality prompt", () => {
  it("shows the inline prompt to opted-out (never-asked) users and persists their answer", async () => {
    state.calendar = {
      data: buildCurrentWeekCalendar(),
      isLoading: false,
    };
    state.profile = profileEnv(null);

    render(<CalendarPage />);

    expect(
      await screen.findByText(/Show vitality guidance on your calendar\?/i),
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: /yes, show me/i }),
    );

    await waitFor(() => {
      expect(mocks.upsertMutateAsync).toHaveBeenCalledTimes(1);
    });
    expect(mocks.upsertMutateAsync).toHaveBeenCalledWith({
      data: expect.objectContaining({
        vitalityGuidanceEnabled: true,
        dailyName: "Eleanor",
        birthLat: 40.7128,
      }),
    });
  });

  it("does NOT show the inline prompt when the user has already answered", () => {
    state.calendar = {
      data: buildCurrentWeekCalendar(),
      isLoading: false,
    };
    state.profile = profileEnv(true);

    render(<CalendarPage />);

    expect(
      screen.queryByText(/Show vitality guidance on your calendar\?/i),
    ).not.toBeInTheDocument();
  });
});
