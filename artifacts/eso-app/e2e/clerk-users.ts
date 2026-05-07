/**
 * Tiny wrapper around the Clerk Backend API for the e2e suite.
 *
 * We create a fresh user per test so signing in as that user is deterministic
 * and so we never collide with real dev data. The user is created with a
 * known password so we can sign in via the password strategy from
 * `@clerk/testing/playwright`.
 */
const CLERK_API = "https://api.clerk.com/v1";

function secretKey(): string {
  const key = process.env.CLERK_SECRET_KEY;
  if (!key) throw new Error("CLERK_SECRET_KEY is not set");
  return key;
}

export interface CreatedClerkUser {
  id: string;
  email: string;
  password: string;
}

export async function createClerkUser(opts: {
  email: string;
  password: string;
  firstName?: string;
  lastName?: string;
}): Promise<CreatedClerkUser> {
  const res = await fetch(`${CLERK_API}/users`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${secretKey()}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      email_address: [opts.email],
      password: opts.password,
      first_name: opts.firstName,
      last_name: opts.lastName,
      skip_password_checks: true,
      skip_password_requirement: false,
    }),
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(
      `Failed to create Clerk user (${res.status}): ${body.slice(0, 500)}`,
    );
  }
  const json = (await res.json()) as { id: string };
  return { id: json.id, email: opts.email, password: opts.password };
}

/**
 * Mint a short-lived session JWT for an arbitrary Clerk user via the
 * Clerk Backend API. Used to authenticate Node-side requests against the
 * api-server without involving the browser. The api-server's Clerk
 * middleware accepts this in the `Authorization: Bearer …` header.
 */
export async function createClerkSessionToken(userId: string): Promise<string> {
  const sessionRes = await fetch(`${CLERK_API}/sessions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${secretKey()}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ user_id: userId }),
  });
  if (!sessionRes.ok) {
    const body = await sessionRes.text();
    throw new Error(
      `Failed to create Clerk session (${sessionRes.status}): ${body.slice(0, 500)}`,
    );
  }
  const session = (await sessionRes.json()) as { id: string };
  const tokenRes = await fetch(
    `${CLERK_API}/sessions/${session.id}/tokens`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${secretKey()}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({}),
    },
  );
  if (!tokenRes.ok) {
    const body = await tokenRes.text();
    throw new Error(
      `Failed to mint Clerk session token (${tokenRes.status}): ${body.slice(0, 500)}`,
    );
  }
  const token = (await tokenRes.json()) as { jwt: string };
  return token.jwt;
}

export async function deleteClerkUser(id: string): Promise<void> {
  // Best-effort cleanup; we don't fail the test if Clerk hiccups during
  // teardown — the test outcome is what we care about, and dev tenants
  // tolerate a small accumulation of test users.
  try {
    await fetch(`${CLERK_API}/users/${id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${secretKey()}` },
    });
  } catch {
    /* ignore */
  }
}
