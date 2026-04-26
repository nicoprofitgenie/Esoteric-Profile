import type { Request, Response, NextFunction } from "express";

import type { AuthedRequest } from "./requireAuth";

/**
 * Cache the parsed allowlist so we don't tokenise the env var on every
 * request. The env var is read once at module load — operators changing the
 * list need a server restart, which matches how every other env-var-driven
 * gate in this codebase behaves.
 */
const OPERATOR_ALLOWLIST: ReadonlySet<string> = new Set(
  (process.env.OPERATOR_USER_IDS ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s.length > 0),
);

/**
 * Pure check used by both the gating middleware and the `/me/is-operator`
 * read endpoint. Lives in the same module as the allowlist so the two
 * surfaces can never disagree about who counts as an operator.
 */
export function isOperatorUserId(userId: string | null | undefined): boolean {
  if (!userId) return false;
  return OPERATOR_ALLOWLIST.has(userId);
}

/** True when at least one operator is configured. Lets the read endpoint
 *  return `false` (UI hides the link) instead of surfacing a 503 when the
 *  allowlist is unset — non-operators should never see signs of the
 *  surface, regardless of whether it's misconfigured or simply empty. */
export function isOperatorAllowlistConfigured(): boolean {
  return OPERATOR_ALLOWLIST.size > 0;
}

/**
 * Gate downstream handlers to a small set of Clerk user IDs configured via
 * the `OPERATOR_USER_IDS` env var (comma-separated). Must be mounted AFTER
 * `requireAuth` so `req.userId` is populated.
 *
 * The empty-allowlist case returns 503 instead of 403 so an operator who has
 * deployed without configuring the env var sees a clear "not configured"
 * signal instead of being told they don't have access (which would suggest
 * the wrong fix).
 */
export function requireOperator(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  if (!isOperatorAllowlistConfigured()) {
    res
      .status(503)
      .json({ error: "Operator surface not configured (OPERATOR_USER_IDS unset)" });
    return;
  }
  const userId = (req as AuthedRequest).userId;
  if (!isOperatorUserId(userId)) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }
  next();
}
