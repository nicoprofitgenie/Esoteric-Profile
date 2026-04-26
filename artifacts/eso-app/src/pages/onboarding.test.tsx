import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Router as WouterRouter } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const state = vi.hoisted(() => ({
  upsertProfile: undefined as unknown,
  searchLocations: undefined as unknown,
}));

vi.mock("@workspace/api-client-react", async () => {
  const { apiMocks } = await import("@/test/api-mocks");
  return {
    useUpsertMyProfile: () =>
      state.upsertProfile ?? apiMocks.useUpsertMyProfile(),
    useRegenerateMyFoundation: apiMocks.useRegenerateMyFoundation,
    useSearchLocations: () =>
      state.searchLocations ?? apiMocks.useSearchLocations(),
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

beforeEach(() => {
  state.upsertProfile = undefined;
  state.searchLocations = undefined;
});

describe("Onboarding page smoke", () => {
  it("renders the welcome step with a Begin CTA", () => {
    renderOnboarding();

    expect(
      screen.getByText(/Welcome to your inner cosmology/i),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /begin/i })).toBeInTheDocument();
  });

  it("shows the generating step while submit is in flight", async () => {
    // Make upsertProfile.mutateAsync hang so the page stays parked on
    // GENERATING_STEP after onSubmit fires.
    state.upsertProfile = {
      mutate: vi.fn(),
      mutateAsync: vi.fn(() => new Promise(() => {})),
      isPending: false,
    };
    state.searchLocations = {
      data: {
        results: [
          {
            name: "New York",
            country: "USA",
            lat: 40.7128,
            lon: -74.006,
            timezone: "America/New_York",
          },
        ],
      },
      isLoading: false,
    };

    renderOnboarding();

    // Step 1 → 2 (welcome)
    fireEvent.click(screen.getByRole("button", { name: /^begin$/i }));

    // Step 2: birth date
    const dateInput = await screen.findByLabelText(/date \(yyyy-mm-dd\)/i);
    fireEvent.change(dateInput, { target: { value: "1990-06-15" } });
    fireEvent.click(screen.getByRole("button", { name: /continue/i }));

    // Step 3: birth time (default has-time = true)
    const timeInput = await screen.findByLabelText(/time \(local/i);
    fireEvent.change(timeInput, { target: { value: "14:30" } });
    fireEvent.click(screen.getByRole("button", { name: /continue/i }));

    // Step 4: location — type, wait for the debounced result, click it
    const searchInput = await screen.findByPlaceholderText(/search city/i);
    fireEvent.change(searchInput, { target: { value: "New" } });
    const locationOption = await screen.findByText(
      "New York",
      {},
      { timeout: 2000 },
    );
    fireEvent.click(locationOption);
    fireEvent.click(screen.getByRole("button", { name: /continue/i }));

    // Step 5: daily name
    const nameInput = await screen.findByPlaceholderText(/eleanor/i);
    fireEvent.change(nameInput, { target: { value: "Test User" } });
    fireEvent.click(screen.getByRole("button", { name: /continue/i }));

    // Step 6: reveal screen → submit
    const submitButton = await screen.findByRole("button", {
      name: /reveal my big three/i,
    });
    fireEvent.click(submitButton);

    // Step 7: GENERATING_STEP renders the "Composing your foundation" UI
    // synchronously inside onSubmit, before the awaited mutateAsync settles.
    await waitFor(() =>
      expect(
        screen.getByText(/Composing your foundation/i),
      ).toBeInTheDocument(),
    );
  });
});
