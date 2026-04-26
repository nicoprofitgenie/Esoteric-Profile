import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { Router as WouterRouter } from "wouter";

import Landing from "./landing";
import NotFound from "./not-found";

describe("eso-app smoke", () => {
  it("renders the Landing hero copy and primary CTAs", () => {
    render(
      <WouterRouter base="">
        <Landing />
      </WouterRouter>,
    );

    expect(screen.getByText(/A precise mirror/i)).toBeInTheDocument();
    expect(screen.getByText(/inner life/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /sign in/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /begin/i })).toBeInTheDocument();
  });

  it("renders the NotFound 404 page", () => {
    render(<NotFound />);

    expect(screen.getByText(/404 Page Not Found/i)).toBeInTheDocument();
  });
});
