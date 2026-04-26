import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { Router as WouterRouter } from "wouter";

import { mockDaily } from "@/test/fixtures";

vi.mock("@workspace/api-client-react", async () => {
  const { apiMocks } = await import("@/test/api-mocks");
  return {
    useGetMyProfile: apiMocks.useGetMyProfile,
    useGetMyDaily: apiMocks.useGetMyDaily,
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

describe("Today page smoke", () => {
  it("renders the day's narrative and resonance score", () => {
    renderToday();

    expect(screen.getByText(/Today's Resonance/i)).toBeInTheDocument();
    expect(screen.getByText(mockDaily.narrative)).toBeInTheDocument();
    expect(screen.getByText(String(mockDaily.score))).toBeInTheDocument();
  });
});
