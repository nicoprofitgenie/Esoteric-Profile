import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { Router as WouterRouter } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

vi.mock("@workspace/api-client-react", async () => {
  const { apiMocks } = await import("@/test/api-mocks");
  return {
    useUpsertMyProfile: apiMocks.useUpsertMyProfile,
    useRegenerateMyFoundation: apiMocks.useRegenerateMyFoundation,
    useSearchLocations: apiMocks.useSearchLocations,
    getSearchLocationsQueryKey: apiMocks.getSearchLocationsQueryKey,
  };
});

import Onboarding from "./onboarding";

function renderOnboarding() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <WouterRouter base="">
        <Onboarding />
      </WouterRouter>
    </QueryClientProvider>,
  );
}

describe("Onboarding page smoke", () => {
  it("renders the welcome step with a Begin CTA", () => {
    renderOnboarding();

    expect(
      screen.getByText(/Welcome to your inner cosmology/i),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /begin/i })).toBeInTheDocument();
  });
});
