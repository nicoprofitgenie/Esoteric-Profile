import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

import { mockInsights } from "@/test/fixtures";

vi.mock("@workspace/api-client-react", async () => {
  const { apiMocks } = await import("@/test/api-mocks");
  return {
    useGetMyInsights: apiMocks.useGetMyInsights,
  };
});

import Chart from "./chart";
import { TooltipProvider } from "@/components/ui/tooltip";

describe("Chart page smoke", () => {
  it("renders the natal blueprint and breakdown panels", () => {
    render(
      <TooltipProvider>
        <Chart />
      </TooltipProvider>,
    );

    expect(screen.getByText(/The Blueprint/i)).toBeInTheDocument();
    expect(screen.getByText(/Human Design/i)).toBeInTheDocument();
    expect(screen.getByText(/Chaldean Numerology/i)).toBeInTheDocument();
    expect(screen.getByText(mockInsights.humanDesign.type)).toBeInTheDocument();
  });
});
