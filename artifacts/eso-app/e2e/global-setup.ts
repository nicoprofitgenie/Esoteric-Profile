import { clerkSetup } from "@clerk/testing/playwright";

/**
 * Global setup for the eso-app Playwright suite.
 *
 * Calls `clerkSetup` once per run to fetch a Clerk testing token. The
 * token is stitched into every browser context by `setupClerkTestingToken`
 * (called transitively by `clerk.signIn`) so we can sign users in
 * programmatically against the Clerk dev instance without interacting
 * with the sign-in UI or being challenged by bot protection.
 *
 * Requires CLERK_PUBLISHABLE_KEY and CLERK_SECRET_KEY in the environment;
 * both are already set in the workspace dev environment.
 */
export default async function globalSetup() {
  if (!process.env.CLERK_PUBLISHABLE_KEY || !process.env.CLERK_SECRET_KEY) {
    throw new Error(
      "CLERK_PUBLISHABLE_KEY and CLERK_SECRET_KEY must be set to run the eso-app Playwright suite.",
    );
  }
  await clerkSetup();
}
