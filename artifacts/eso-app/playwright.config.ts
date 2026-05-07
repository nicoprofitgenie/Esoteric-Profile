import { defineConfig, devices } from "@playwright/test";

/**
 * Playwright config for the eso-app end-to-end suite.
 *
 * The dev server is expected to already be running behind the shared
 * Replit reverse proxy at http://localhost:80 (the workspace's standard
 * `restart_workflow` flow brings it up). We do not start a webServer here
 * to avoid double-starting it during local CI runs.
 *
 * Auth is wired up via @clerk/testing's `clerkSetup` in the global setup
 * file; tests then call `clerk.signIn({ page, emailAddress })` against a
 * user created on the fly through the Clerk Backend API.
 */
export default defineConfig({
  testDir: "./e2e",
  testMatch: /.*\.spec\.ts/,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  timeout: 90_000,
  expect: { timeout: 15_000 },
  globalSetup: "./e2e/global-setup.ts",
  use: {
    baseURL: "http://localhost:80",
    trace: "retain-on-failure",
    actionTimeout: 15_000,
    navigationTimeout: 30_000,
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
});
