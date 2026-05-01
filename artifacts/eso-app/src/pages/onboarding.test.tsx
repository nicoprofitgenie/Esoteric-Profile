import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Router as WouterRouter } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

// `state.*` lets individual tests swap in a custom hook return value
// (e.g. a hanging mutateAsync, or a hand-built location result list)
// while `mocks.*` carries the spy-backed defaults the end-to-end
// tests assert against. Both are hoisted so they're available before
// the `vi.mock` factory runs.
const state = vi.hoisted(() => ({
  upsertProfile: undefined as unknown,
  searchLocations: undefined as unknown,
}));

const mocks = vi.hoisted(() => ({
  upsertMutateAsync: vi.fn(async (_args: { data: unknown }) => {}),
  regenerateMutateAsync: vi.fn(async () => {}),
  searchLocationsSpy: vi.fn(),
  locationResults: [
    {
      name: "New York",
      country: "USA",
      lat: 40.7128,
      lon: -74.006,
      timezone: "America/New_York",
    },
  ],
}));

vi.mock("@workspace/api-client-react", () => ({
  useUpsertMyProfile: () =>
    state.upsertProfile ?? {
      mutate: vi.fn(),
      mutateAsync: mocks.upsertMutateAsync,
      isPending: false,
    },
  useRegenerateMyFoundation: () => ({
    mutate: vi.fn(),
    mutateAsync: mocks.regenerateMutateAsync,
    isPending: false,
  }),
  useSearchLocations: (
    params: { q: string },
    opts?: { query?: { enabled?: boolean } },
  ) => {
    if (state.searchLocations) return state.searchLocations;
    mocks.searchLocationsSpy(params, opts);
    const enabled = opts?.query?.enabled ?? true;
    if (!enabled || !params.q || params.q.length < 2) {
      return { data: undefined, isLoading: false };
    }
    return {
      data: { results: mocks.locationResults },
      isLoading: false,
    };
  },
  getSearchLocationsQueryKey: (params: { q: string }) => [
    "search-locations",
    params.q,
  ],
}));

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
  mocks.upsertMutateAsync.mockClear();
  mocks.regenerateMutateAsync.mockClear();
  mocks.searchLocationsSpy.mockClear();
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

    // Step 6: energy practice — accept the default toggle (true) and
    // continue. The vitality switch is pre-checked so the user can advance
    // without interacting with it.
    expect(
      await screen.findByText(/energy practice/i),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /continue/i }));

    // Step 7: reveal screen → submit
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

describe("Onboarding wizard end-to-end", () => {
  it("walks the user through every step and submits with the values they entered", async () => {
    const user = userEvent.setup();
    renderOnboarding();

    // Step 1 — Welcome
    await user.click(screen.getByRole("button", { name: /begin/i }));

    // Step 2 — Date
    const dateInput = (await screen.findByLabelText(
      /date \(YYYY-MM-DD\)/i,
    )) as HTMLInputElement;
    fireEvent.change(dateInput, { target: { value: "1990-06-15" } });
    await user.click(screen.getByRole("button", { name: /continue/i }));

    // Step 3 — Time (with the "I know my birth time" toggle on by default)
    expect(
      await screen.findByText(/what time were you born\?/i),
    ).toBeInTheDocument();
    const timeInput = (await screen.findByLabelText(
      /time \(local to birth place\)/i,
    )) as HTMLInputElement;
    fireEvent.change(timeInput, { target: { value: "14:30" } });
    await user.click(screen.getByRole("button", { name: /continue/i }));

    // Step 4 — Location autocomplete
    expect(
      await screen.findByText(/where were you born\?/i),
    ).toBeInTheDocument();
    const searchInput = screen.getByPlaceholderText(
      /search city, state, country/i,
    );
    await user.type(searchInput, "New");

    // The mocked useSearchLocations returns a single match once the
    // debounced query is at least two characters.
    const cityButton = await screen.findByRole(
      "button",
      { name: /New York/i },
      { timeout: 2000 },
    );
    await user.click(cityButton);

    // After picking a city, the timezone helper text appears and the
    // Continue button becomes enabled.
    expect(screen.getByText("America/New_York")).toBeInTheDocument();
    const locationContinue = screen.getByRole("button", { name: /continue/i });
    expect(locationContinue).toBeEnabled();
    await user.click(locationContinue);

    // Step 5 — Daily name
    expect(
      await screen.findByText(/what name do you use day-to-day\?/i),
    ).toBeInTheDocument();
    const nameInput = screen.getByPlaceholderText(/eleanor/i);
    await user.type(nameInput, "Eleanor");
    await user.click(screen.getByRole("button", { name: /continue/i }));

    // Step 6 — Energy practice (vitality opt-in). The switch defaults to
    // true; this test takes the default path so the submitted payload
    // should include vitalityGuidanceEnabled: true.
    expect(
      await screen.findByText(/energy practice/i),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("switch", {
        name: /show vitality guidance on my calendar/i,
      }),
    ).toBeChecked();
    await user.click(screen.getByRole("button", { name: /continue/i }));

    // Step 7 — Reveal: a real submit button fires the form handler
    expect(
      await screen.findByText(/before we reveal your big three/i),
    ).toBeInTheDocument();
    const revealButton = screen.getByRole("button", {
      name: /reveal my big three/i,
    });
    expect(revealButton).toBeEnabled();
    await user.click(revealButton);

    // Step 7 — Generating screen + the two mutations should have run with
    // the values the user typed.
    expect(
      await screen.findByText(/composing your foundation/i),
    ).toBeInTheDocument();

    expect(mocks.upsertMutateAsync).toHaveBeenCalledTimes(1);
    expect(mocks.upsertMutateAsync).toHaveBeenCalledWith({
      data: expect.objectContaining({
        dailyName: "Eleanor",
        birthDate: "1990-06-15",
        birthHasTime: true,
        birthTime: "14:30",
        birthLocationName: "New York, USA",
        birthLat: 40.7128,
        birthLon: -74.006,
        birthTimezone: "America/New_York",
        vitalityGuidanceEnabled: true,
      }),
    });
    expect(mocks.regenerateMutateAsync).toHaveBeenCalledTimes(1);

    // The autocomplete handler should have been driven by the user's typing,
    // i.e. useSearchLocations was invoked with q="New" at some point.
    const sawTypedQuery = mocks.searchLocationsSpy.mock.calls.some(
      ([params]) => params?.q === "New",
    );
    expect(sawTypedQuery).toBe(true);
  });

  it("returns to the reveal step when the profile save fails", async () => {
    // Use a deferred promise so we can hold the wizard on the generating
    // screen, assert the spinner is visible, then reject to drive the
    // catch branch in onSubmit. Without this the rejection settles before
    // the test can observe the brief GENERATING_STEP render.
    let rejectUpsert!: (err: Error) => void;
    const upsertPromise = new Promise<void>((_resolve, reject) => {
      rejectUpsert = reject;
    });
    const rejectingUpsert = vi.fn(() => upsertPromise);
    state.upsertProfile = {
      mutate: vi.fn(),
      mutateAsync: rejectingUpsert,
      isPending: false,
    };

    // Silence the expected console.error from the catch branch so the test
    // output stays clean, and assert the failure is logged.
    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});

    const user = userEvent.setup();
    renderOnboarding();

    // Welcome
    await user.click(screen.getByRole("button", { name: /begin/i }));

    // Date
    const dateInput = (await screen.findByLabelText(
      /date \(YYYY-MM-DD\)/i,
    )) as HTMLInputElement;
    fireEvent.change(dateInput, { target: { value: "1990-06-15" } });
    await user.click(screen.getByRole("button", { name: /continue/i }));

    // Time
    const timeInput = (await screen.findByLabelText(
      /time \(local to birth place\)/i,
    )) as HTMLInputElement;
    fireEvent.change(timeInput, { target: { value: "14:30" } });
    await user.click(screen.getByRole("button", { name: /continue/i }));

    // Location
    await user.type(
      await screen.findByPlaceholderText(/search city, state, country/i),
      "New",
    );
    const cityButton = await screen.findByRole(
      "button",
      { name: /New York/i },
      { timeout: 2000 },
    );
    await user.click(cityButton);
    await user.click(screen.getByRole("button", { name: /continue/i }));

    // Daily name
    await user.type(
      await screen.findByPlaceholderText(/eleanor/i),
      "Eleanor",
    );
    await user.click(screen.getByRole("button", { name: /continue/i }));

    // Energy practice — accept defaults and continue.
    expect(
      await screen.findByText(/energy practice/i),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /continue/i }));

    // Reveal step → submit
    const revealButton = await screen.findByRole("button", {
      name: /reveal my big three/i,
    });
    await user.click(revealButton);

    // The wizard should land on the generating screen while the deferred
    // mutateAsync is still pending.
    expect(
      await screen.findByText(/composing your foundation/i),
    ).toBeInTheDocument();

    // Now reject the in-flight save and let the catch branch run.
    rejectUpsert(new Error("save failed"));

    // Once the rejection settles, we should be back on the reveal step
    // with the submit button available again so the user can retry.
    expect(
      await screen.findByText(/before we reveal your big three/i),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /reveal my big three/i }),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/composing your foundation/i),
    ).not.toBeInTheDocument();

    // The failing save should have been attempted exactly once, and the
    // foundation regeneration must NOT have been called — otherwise we'd
    // be wasting a second mutation on a profile that never persisted.
    expect(rejectingUpsert).toHaveBeenCalledTimes(1);
    expect(mocks.regenerateMutateAsync).not.toHaveBeenCalled();

    expect(consoleErrorSpy).toHaveBeenCalled();
    consoleErrorSpy.mockRestore();
  });

  it("lets the user skip birth time via the toggle and submits without one", async () => {
    const user = userEvent.setup();
    renderOnboarding();

    // Welcome
    await user.click(screen.getByRole("button", { name: /begin/i }));

    // Date
    const dateInput = (await screen.findByLabelText(
      /date \(YYYY-MM-DD\)/i,
    )) as HTMLInputElement;
    fireEvent.change(dateInput, { target: { value: "1990-06-15" } });
    await user.click(screen.getByRole("button", { name: /continue/i }));

    // Time step — flip "I know my birth time" off and confirm the time
    // input disappears in favour of the noon-local-time helper notice.
    expect(
      await screen.findByText(/what time were you born\?/i),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(/time \(local to birth place\)/i),
    ).toBeInTheDocument();

    const timeToggle = screen.getByRole("switch", {
      name: /i know my birth time/i,
    });
    await user.click(timeToggle);

    expect(
      screen.queryByLabelText(/time \(local to birth place\)/i),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText(/we'll compute your chart at noon local time/i),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /continue/i }));

    // Location
    expect(
      await screen.findByText(/where were you born\?/i),
    ).toBeInTheDocument();
    await user.type(
      screen.getByPlaceholderText(/search city, state, country/i),
      "New",
    );
    const cityButton = await screen.findByRole(
      "button",
      { name: /New York/i },
      { timeout: 2000 },
    );
    await user.click(cityButton);
    await user.click(screen.getByRole("button", { name: /continue/i }));

    // Daily name
    expect(
      await screen.findByText(/what name do you use day-to-day\?/i),
    ).toBeInTheDocument();
    await user.type(screen.getByPlaceholderText(/eleanor/i), "Eleanor");
    await user.click(screen.getByRole("button", { name: /continue/i }));

    // Energy practice — accept defaults and continue.
    expect(
      await screen.findByText(/energy practice/i),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /continue/i }));

    // Reveal → submit
    await user.click(
      await screen.findByRole("button", { name: /reveal my big three/i }),
    );

    expect(
      await screen.findByText(/composing your foundation/i),
    ).toBeInTheDocument();
    expect(mocks.upsertMutateAsync).toHaveBeenCalledTimes(1);
    const submittedData = mocks.upsertMutateAsync.mock.calls[0][0]
      .data as Record<string, unknown>;
    expect(submittedData.birthHasTime).toBe(false);
    // The submitted birthTime should be empty/falsy when the user skipped it.
    expect(submittedData.birthTime ?? "").toBe("");
    expect(submittedData).toMatchObject({
      dailyName: "Eleanor",
      birthDate: "1990-06-15",
      birthLocationName: "New York, USA",
      birthLat: 40.7128,
      birthLon: -74.006,
      birthTimezone: "America/New_York",
      vitalityGuidanceEnabled: true,
    });
    expect(mocks.regenerateMutateAsync).toHaveBeenCalledTimes(1);
  });

  it("submits vitalityGuidanceEnabled=false when the user toggles the switch off on the energy-practice step", async () => {
    const user = userEvent.setup();
    renderOnboarding();

    // Welcome
    await user.click(screen.getByRole("button", { name: /begin/i }));

    // Date
    const dateInput = (await screen.findByLabelText(
      /date \(YYYY-MM-DD\)/i,
    )) as HTMLInputElement;
    fireEvent.change(dateInput, { target: { value: "1990-06-15" } });
    await user.click(screen.getByRole("button", { name: /continue/i }));

    // Time
    const timeInput = (await screen.findByLabelText(
      /time \(local to birth place\)/i,
    )) as HTMLInputElement;
    fireEvent.change(timeInput, { target: { value: "14:30" } });
    await user.click(screen.getByRole("button", { name: /continue/i }));

    // Location
    await user.type(
      await screen.findByPlaceholderText(/search city, state, country/i),
      "New",
    );
    const cityButton = await screen.findByRole(
      "button",
      { name: /New York/i },
      { timeout: 2000 },
    );
    await user.click(cityButton);
    await user.click(screen.getByRole("button", { name: /continue/i }));

    // Daily name
    await user.type(
      await screen.findByPlaceholderText(/eleanor/i),
      "Eleanor",
    );
    await user.click(screen.getByRole("button", { name: /continue/i }));

    // Energy practice — flip the switch OFF and continue.
    const vitalityToggle = await screen.findByRole("switch", {
      name: /show vitality guidance on my calendar/i,
    });
    expect(vitalityToggle).toBeChecked();
    await user.click(vitalityToggle);
    expect(vitalityToggle).not.toBeChecked();
    await user.click(screen.getByRole("button", { name: /continue/i }));

    // Reveal → submit
    await user.click(
      await screen.findByRole("button", { name: /reveal my big three/i }),
    );

    expect(
      await screen.findByText(/composing your foundation/i),
    ).toBeInTheDocument();
    expect(mocks.upsertMutateAsync).toHaveBeenCalledTimes(1);
    const submittedData = mocks.upsertMutateAsync.mock.calls[0][0]
      .data as Record<string, unknown>;
    expect(submittedData.vitalityGuidanceEnabled).toBe(false);
  });
});
