import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

vi.mock("@workspace/api-client-react", async () => {
  const { apiMocks } = await import("@/test/api-mocks");
  return {
    useGetMyFoundation: apiMocks.useGetMyFoundation,
    useRegenerateMyFoundation: apiMocks.useRegenerateMyFoundation,
    getGetMyFoundationQueryKey: apiMocks.getGetMyFoundationQueryKey,
  };
});

import Foundation from "./foundation";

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
});
