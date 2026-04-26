import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { Router as WouterRouter } from "wouter";

import { mockDaily } from "@/test/fixtures";

const state = vi.hoisted(() => ({
  profile: undefined as unknown,
  daily: undefined as unknown,
}));

vi.mock("@workspace/api-client-react", async () => {
  const { apiMocks } = await import("@/test/api-mocks");
  return {
    useGetMyProfile: () => state.profile ?? apiMocks.useGetMyProfile(),
    useGetMyDaily: () => state.daily ?? apiMocks.useGetMyDaily(),
    getGetMyDailyQueryKey: apiMocks.getGetMyDailyQueryKey,
  };
});

import Today from "./today";
import { TooltipProvider } from "@/components/ui/tooltip";

function renderToday() {
  return render(
    <WouterRouter base="">
      <TooltipProvider>
        <Today />
      </TooltipProvider>
    </WouterRouter>,
  );
}

beforeEach(() => {
  state.profile = undefined;
  state.daily = undefined;
});

describe("Today page smoke", () => {
  it("renders the day's narrative and resonance score", () => {
    renderToday();

    expect(screen.getByText(/Today's Resonance/i)).toBeInTheDocument();
    expect(screen.getByText(mockDaily.narrative)).toBeInTheDocument();
    expect(screen.getByText(String(mockDaily.score))).toBeInTheDocument();
  });

  it("renders the loading state while profile or daily is in flight", () => {
    state.profile = { data: undefined, isLoading: true };
    state.daily = { data: undefined, isLoading: true, error: null };

    renderToday();

    expect(screen.getByText(/CALCULATING RESONANCE/i)).toBeInTheDocument();
  });

  it("renders the error fallback when the daily query fails", () => {
    state.daily = {
      data: undefined,
      isLoading: false,
      error: new Error("boom"),
    };

    renderToday();

    expect(
      screen.getByText(/Unable to calculate daily resonance/i),
    ).toBeInTheDocument();
  });
});
