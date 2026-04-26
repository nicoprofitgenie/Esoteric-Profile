import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

import { mockInsights } from "@/test/fixtures";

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
