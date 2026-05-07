import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  render as rtlRender,
  screen,
  type RenderResult,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

// Foundation calls useQueryClient() to seed the GET cache after a
// successful regenerate POST, so the render needs a QueryClient in scope.
function render(ui: React.ReactElement): RenderResult {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return rtlRender(
    <QueryClientProvider client={client}>{ui}</QueryClientProvider>,
  );
}

const state = vi.hoisted(() => ({
  foundation: undefined as unknown,
  regenerate: undefined as unknown,
}));

vi.mock("@workspace/api-client-react", async () => {
  const { apiMocks } = await import("@/test/api-mocks");
  return {
    useGetMyFoundation: () =>
      state.foundation ?? apiMocks.useGetMyFoundation(),
    useRegenerateMyFoundation: () =>
      state.regenerate ?? apiMocks.useRegenerateMyFoundation(),
    getGetMyFoundationQueryKey: apiMocks.getGetMyFoundationQueryKey,
  };
});

import Foundation from "./foundation";

beforeEach(() => {
  state.foundation = undefined;
  state.regenerate = undefined;
});

describe("Foundation page smoke", () => {
  it("renders the foundation reading sections", () => {
    render(<Foundation />);

    expect(screen.getByText(/Foundation Reading/i)).toBeInTheDocument();
    // The Big Three heading appears in both TOC and main content; just
    // check the section is present.
    expect(screen.getAllByText(/The Big Three/i).length).toBeGreaterThan(0);
    expect(
      screen.getByText(/Master 22 Life Path reduced to 4/i),
    ).toBeInTheDocument();
  });

  it("renders the loading state while the foundation is being fetched", () => {
    state.foundation = {
      data: undefined,
      isLoading: true,
      isError: false,
      error: null,
    };

    render(<Foundation />);

    expect(screen.getByText(/^LOADING$/i)).toBeInTheDocument();
  });

  it("renders the error fallback when the foundation status is error", () => {
    state.foundation = {
      data: { status: "error", error: "model timed out", sections: null },
      isLoading: false,
      isError: false,
      error: null,
    };

    render(<Foundation />);

    expect(screen.getByText(/Synthesis Interrupted/i)).toBeInTheDocument();
    expect(screen.getByText(/model timed out/i)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /try again/i }),
    ).toBeInTheDocument();
  });

  it("renders the missing state with a generate CTA", () => {
    state.foundation = {
      data: { status: "missing", sections: null, error: null },
      isLoading: false,
      isError: false,
      error: null,
    };

    render(<Foundation />);

    expect(screen.getByText(/The Blank Canvas/i)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /generate reading/i }),
    ).toBeInTheDocument();
  });

  it("renders the generating state while synthesis is in flight", () => {
    state.foundation = {
      data: { status: "generating", sections: null, error: null },
      isLoading: false,
      isError: false,
      error: null,
    };

    render(<Foundation />);

    expect(screen.getByText(/^Synthesizing$/i)).toBeInTheDocument();
  });
});
