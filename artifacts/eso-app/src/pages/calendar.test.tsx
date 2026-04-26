import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

vi.mock("@workspace/api-client-react", async () => {
  const { apiMocks } = await import("@/test/api-mocks");
  return {
    useGetMyCalendar: apiMocks.useGetMyCalendar,
    useGetMyCalendarWindow: apiMocks.useGetMyCalendarWindow,
    getGetMyCalendarWindowQueryKey: apiMocks.getGetMyCalendarWindowQueryKey,
  };
});

import CalendarPage from "./calendar";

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
});
