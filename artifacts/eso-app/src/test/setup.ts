import "@testing-library/jest-dom/vitest";
import { afterEach, vi } from "vitest";
import { cleanup } from "@testing-library/react";

// jsdom doesn't ship ResizeObserver, but several Radix primitives (Switch,
// Select, etc.) call `new ResizeObserver(...)` on mount during layout
// effects. Without this stub any test that renders one of those components
// throws an unhandled error.
if (typeof globalThis.ResizeObserver === "undefined") {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
}

// Shared Clerk mock: pretend the user is loaded and signed in so that any
// component touching Clerk during a smoke test doesn't blow up. Individual
// tests can still override these via vi.mock().
vi.mock("@clerk/react", () => ({
  useAuth: () => ({ isLoaded: true, isSignedIn: true, userId: "user_test" }),
  useUser: () => ({
    isLoaded: true,
    isSignedIn: true,
    user: { id: "user_test", firstName: "Eleanor" },
  }),
  useClerk: () => ({ addListener: () => () => {} }),
  UserButton: () => null,
  ClerkProvider: ({ children }: { children: React.ReactNode }) => children,
  SignIn: () => null,
  SignUp: () => null,
  SignedIn: ({ children }: { children: React.ReactNode }) => children,
  SignedOut: () => null,
}));

afterEach(() => {
  cleanup();
});
