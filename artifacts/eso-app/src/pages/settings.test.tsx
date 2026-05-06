import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  fireEvent,
  render as rtlRender,
  screen,
  waitFor,
  type RenderResult,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

import type { ProfileEnvelope } from "@workspace/api-client-react";

// Settings calls useQueryClient() to invalidate the profile cache after a
// successful save, so the render needs a QueryClient in scope.
function render(ui: React.ReactElement): RenderResult {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return rtlRender(
    <QueryClientProvider client={client}>{ui}</QueryClientProvider>,
  );
}

const state = vi.hoisted(() => ({
  profile: undefined as unknown,
}));

const mocks = vi.hoisted(() => ({
  upsertMutateAsync: vi.fn(async (_args: { data: unknown }) => {}),
  upsertIsPending: false as boolean,
}));

vi.mock("@workspace/api-client-react", async () => {
  const { apiMocks } = await import("@/test/api-mocks");
  return {
    useGetMyProfile: () => state.profile ?? apiMocks.useGetMyProfile(),
    useUpsertMyProfile: () => ({
      mutate: vi.fn(),
      mutateAsync: mocks.upsertMutateAsync,
      isPending: mocks.upsertIsPending,
    }),
    getGetMyProfileQueryKey: () => ["my-profile"] as const,
  };
});

import Settings from "./settings";

beforeEach(() => {
  state.profile = undefined;
  mocks.upsertMutateAsync.mockReset();
  mocks.upsertMutateAsync.mockImplementation(async () => {});
  mocks.upsertIsPending = false;
});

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

describe("Settings page", () => {
  it("renders the Calendar preferences section with the onboarding wording", () => {
    state.profile = profileEnv(true);

    render(<Settings />);

    expect(
      screen.getByRole("heading", { level: 1, name: /Settings/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 2, name: /Calendar preferences/i }),
    ).toBeInTheDocument();
    // Same framing as the onboarding "Energy practice" step.
    expect(
      screen.getByText(/Across Taoist and Tantric lineages/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Show vitality guidance on my calendar\?/i),
    ).toBeInTheDocument();
  });

  it("reflects an opted-in profile as a checked toggle", () => {
    state.profile = profileEnv(true);

    render(<Settings />);

    const toggle = screen.getByTestId("settings-vitality-toggle");
    expect(toggle).toHaveAttribute("aria-checked", "true");
  });

  it("reflects an opted-out profile as an unchecked toggle", () => {
    state.profile = profileEnv(false);

    render(<Settings />);

    const toggle = screen.getByTestId("settings-vitality-toggle");
    expect(toggle).toHaveAttribute("aria-checked", "false");
  });

  it("treats the never-asked (null) profile as off", () => {
    state.profile = profileEnv(null);

    render(<Settings />);

    const toggle = screen.getByTestId("settings-vitality-toggle");
    expect(toggle).toHaveAttribute("aria-checked", "false");
  });

  it("persists a flip-on through the profile upsert endpoint", async () => {
    state.profile = profileEnv(false);

    render(<Settings />);

    fireEvent.click(screen.getByTestId("settings-vitality-toggle"));

    await waitFor(() => {
      expect(mocks.upsertMutateAsync).toHaveBeenCalledTimes(1);
    });
    // Sends the full profile body (matching the inline-prompt code path)
    // with the new vitality answer set to TRUE.
    expect(mocks.upsertMutateAsync).toHaveBeenCalledWith({
      data: expect.objectContaining({
        vitalityGuidanceEnabled: true,
        dailyName: "Eleanor",
        birthLat: 40.7128,
        birthTimezone: "America/New_York",
      }),
    });
  });

  it("persists a flip-off through the profile upsert endpoint", async () => {
    state.profile = profileEnv(true);

    render(<Settings />);

    fireEvent.click(screen.getByTestId("settings-vitality-toggle"));

    await waitFor(() => {
      expect(mocks.upsertMutateAsync).toHaveBeenCalledTimes(1);
    });
    expect(mocks.upsertMutateAsync).toHaveBeenCalledWith({
      data: expect.objectContaining({
        vitalityGuidanceEnabled: false,
      }),
    });
  });

  it("surfaces an error message if the save fails", async () => {
    state.profile = profileEnv(false);
    mocks.upsertMutateAsync.mockRejectedValueOnce(new Error("network down"));

    render(<Settings />);

    fireEvent.click(screen.getByTestId("settings-vitality-toggle"));

    expect(
      await screen.findByTestId("settings-vitality-error"),
    ).toBeInTheDocument();
  });
});
