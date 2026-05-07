import { test, expect, type Page } from "@playwright/test";
import { setupClerkTestingToken } from "@clerk/testing/playwright";

import {
  createClerkSessionToken,
  createClerkUser,
  deleteClerkUser,
} from "./clerk-users";

/**
 * End-to-end coverage for the lighter Blueprint placements on `/chart`
 * (task #52). For each scenario we create a fresh Clerk user, seed the
 * user's profile through the real `/api/me/profile` endpoint using a
 * server-minted Clerk session JWT, then sign the same user in inside a
 * real Chromium browser via `@clerk/testing/playwright` and load
 * `/chart`. The DOM assertions verify the per-card four-line shape
 * (intro + sign + house + guidance) for the with-birth-time case and
 * the trimmed shape (no house line, but a guidance line still present)
 * for the no-birth-time case.
 *
 * The tests run against the dev server already exposed at
 * http://localhost:80 by the workspace's API/eso-app workflows.
 */

function uniqueEmail(slug: string): string {
  const stamp = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 8);
  // Clerk's "+clerk_test" addresses are treated as pre-verified test
  // emails and accept the canned verification code `424242` — letting us
  // sign in without round-tripping a real inbox.
  return `e2e-${slug}-${stamp}-${rand}+clerk_test@example.com`;
}

const CLERK_TEST_OTP = "424242";

const PASSWORD = "p@ssw0rd-Esoteric-9!Strong";

async function seedProfileFromNode(
  bearerToken: string,
  body: Record<string, unknown>,
): Promise<void> {
  const res = await fetch("http://localhost:80/api/me/profile", {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${bearerToken}`,
    },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  expect(
    res.ok,
    `PUT /api/me/profile failed (${res.status}): ${text}`,
  ).toBe(true);
  const payload = JSON.parse(text) as { profile: unknown };
  expect(payload.profile).not.toBeNull();
}

async function signInToBrowser(
  page: Page,
  email: string,
  password: string,
): Promise<void> {
  // Inject the Clerk testing token cookie so the dev instance lets us
  // sign in without bot-protection getting in the way.
  await setupClerkTestingToken({ page });
  await page.goto("/sign-in");

  // The Clerk <SignIn /> component renders a multi-step form: first
  // identifier, then password. We drive it through the actual UI so the
  // browser ends up with whatever cookies / localStorage Clerk needs to
  // keep the session alive across navigations.
  const identifier = page.locator('input[name="identifier"]');
  await identifier.waitFor({ state: "visible", timeout: 30_000 });
  await identifier.fill(email);
  await page.getByRole("button", { name: /^continue$/i }).click();

  const passwordInput = page.locator('input[name="password"]');
  await passwordInput.waitFor({ state: "visible", timeout: 30_000 });
  await passwordInput.fill(password);
  await page.getByRole("button", { name: /^continue$/i }).click();

  // Clerk asks "Check your email" on first sign-in from a new device,
  // even with the testing token. Our user emails are `+clerk_test`
  // addresses so we can satisfy the OTP step with the canned code
  // `424242`. If the prompt doesn't appear (e.g. Clerk decides to skip
  // it), we just continue — the next waitForFunction will gate on the
  // session.
  const otpInput = page.locator(
    'input[name="code"], input[autocomplete="one-time-code"], input[inputmode="numeric"]',
  );
  try {
    await otpInput.first().waitFor({ state: "visible", timeout: 8_000 });
    // Clerk sometimes lands on the OTP step without having actually sent
    // a code; if the inline error "You need to send a verification code"
    // is showing — or just to be safe — click "Resend" first so a code
    // is registered before we fill 424242.
    const resend = page.getByRole("button", {
      name: /didn't receive a code\?\s*resend/i,
    });
    if (await resend.isVisible().catch(() => false)) {
      await resend.click().catch(() => {});
      // Give Clerk a moment to record the new code request.
      await page.waitForTimeout(500);
    }
    await otpInput.first().fill(CLERK_TEST_OTP);
    // Clerk auto-submits 6-digit OTP inputs, but click Continue if the
    // button is still around to be safe.
    const cont = page.getByRole("button", { name: /^continue$/i });
    if (await cont.isVisible().catch(() => false)) {
      await cont.click().catch(() => {});
    }
  } catch {
    // No OTP step shown.
  }

  // Wait until Clerk reports a real session before any navigations.
  await page.waitForFunction(
    () =>
      Boolean(
        (
          window as unknown as {
            Clerk?: { loaded?: boolean; session?: unknown };
          }
        ).Clerk?.loaded &&
          (
            window as unknown as { Clerk?: { session?: unknown } }
          ).Clerk?.session,
      ),
    null,
    { timeout: 30_000 },
  );
}

const NEW_YORK = {
  birthDate: "1990-06-15",
  birthLat: 40.7128,
  birthLon: -74.006,
  birthTimezone: "America/New_York",
  birthLocationName: "New York, United States",
  vitalityGuidanceEnabled: false,
  dailyName: "Chart",
};

test.describe("Chart placement cards", () => {
  test("with birth time: each card shows intro + sign + house + guidance", async ({
    page,
  }) => {
    const email = uniqueEmail("with-time");
    const user = await createClerkUser({
      email,
      password: PASSWORD,
      firstName: "Chart",
      lastName: "WithTime",
    });

    try {
      // Seed the user's profile server-side first, so when the browser
      // lands on /chart the page can render the placement cards
      // immediately instead of bouncing to /onboarding.
      const bearer = await createClerkSessionToken(user.id);
      await seedProfileFromNode(bearer, {
        ...NEW_YORK,
        birthHasTime: true,
        birthTime: "14:30",
      });

      await signInToBrowser(page, email, PASSWORD);
      await page.goto("/chart");

      const sun = page.getByTestId("placement-sun");
      await expect(sun).toBeVisible({ timeout: 30_000 });

      // The no-time note must NOT be on the page.
      await expect(page.getByTestId("placements-no-time-note")).toHaveCount(0);

      // Ascendant card is rendered when the birth time is known.
      const ascendant = page.getByTestId("placement-ascendant");
      await expect(ascendant).toBeVisible();
      await expect(ascendant.locator("h3")).toHaveText(/^Ascendant in /);

      // Sun card has all four lines, in order.
      await expect(sun.locator("h3")).toHaveText(/^Sun in [A-Z][a-z]+/);
      const sunParas = sun.locator("p");
      await expect(sunParas).toHaveCount(4);
      await expect(sunParas.nth(0)).toHaveText(
        "Your ego, identity, and the part of you that wants to shine.",
      );
      await expect(sunParas.nth(1)).toHaveText(
        /^In [A-Z][a-z]+, your core self is .+\.$/,
      );
      await expect(sunParas.nth(2)).toHaveText(
        /^It plays out in your [a-z]+ house — .+\.$/,
      );
      const guidance = sunParas.nth(3);
      await expect(guidance).toHaveText(/^Lead with this: .+\.$/);
      await expect(guidance).toHaveClass(/\bitalic\b/);
      const guidanceText = (await guidance.textContent())?.trim() ?? "";
      expect(guidanceText.length).toBeGreaterThan("Lead with this: ".length + 1);
    } finally {
      await deleteClerkUser(user.id);
    }
  });

  test("no birth time: no-time note is shown, no house lines, but guidance lines still render", async ({
    page,
  }) => {
    const email = uniqueEmail("no-time");
    const user = await createClerkUser({
      email,
      password: PASSWORD,
      firstName: "Chart",
      lastName: "NoTime",
    });

    try {
      const bearer = await createClerkSessionToken(user.id);
      await seedProfileFromNode(bearer, {
        ...NEW_YORK,
        birthHasTime: false,
        birthTime: null,
      });

      await signInToBrowser(page, email, PASSWORD);
      await page.goto("/chart");

      const sun = page.getByTestId("placement-sun");
      await expect(sun).toBeVisible({ timeout: 30_000 });

      // No-time note is visible with the expected guidance copy.
      const note = page.getByTestId("placements-no-time-note");
      await expect(note).toBeVisible();
      await expect(note).toContainText(
        "Add a birth time in Settings to unlock house readings.",
      );

      // Ascendant card is NOT rendered.
      await expect(page.getByTestId("placement-ascendant")).toHaveCount(0);

      // Sun card has exactly 3 paragraphs (intro, sign, guidance) and no
      // "It plays out in your" sentence.
      await expect(sun.locator("h3")).toHaveText(/^Sun in [A-Z][a-z]+/);
      const sunParas = sun.locator("p");
      await expect(sunParas).toHaveCount(3);
      await expect(sunParas.nth(0)).toHaveText(
        "Your ego, identity, and the part of you that wants to shine.",
      );
      await expect(sunParas.nth(1)).toHaveText(
        /^In [A-Z][a-z]+, your core self is .+\.$/,
      );
      await expect(sun).not.toContainText("It plays out in your ");
      const sunGuidance = sunParas.nth(2);
      await expect(sunGuidance).toHaveText(/^Lead with this: .+\.$/);
      await expect(sunGuidance).toHaveClass(/\bitalic\b/);

      // A second body card (Moon) also keeps a guidance line as its last
      // paragraph and contains no house sentence.
      const moon = page.getByTestId("placement-moon");
      await expect(moon).toBeVisible();
      const moonParas = moon.locator("p");
      await expect(moonParas).toHaveCount(3);
      await expect(moon).not.toContainText("It plays out in your ");
      const moonGuidance = moonParas.nth(2);
      await expect(moonGuidance).toHaveClass(/\bitalic\b/);
      const moonGuidanceText = (await moonGuidance.textContent())?.trim() ?? "";
      expect(moonGuidanceText.length).toBeGreaterThan(0);
    } finally {
      await deleteClerkUser(user.id);
    }
  });
});
