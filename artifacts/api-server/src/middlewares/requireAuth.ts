import type { Request, Response, NextFunction } from "express";
import { getAuth } from "@clerk/express";

export interface AuthedRequest extends Request {
  userId: string;
}

/**
 * Test-only escape hatch: when `TEST_BYPASS_AUTH=1`, the middleware skips the
 * Clerk lookup and injects a fake `userId` (configurable via
 * `TEST_BYPASS_USER_ID`, default `test_user`). This lets request-level vitest
 * suites exercise validation 400 contracts without standing up a real Clerk
 * session. The flag is only honoured outside of `NODE_ENV=production` so it
 * can never be flipped on accidentally in a deployed environment.
 */
export function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  if (
    process.env.NODE_ENV !== "production" &&
    process.env.TEST_BYPASS_AUTH === "1"
  ) {
    (req as AuthedRequest).userId =
      process.env.TEST_BYPASS_USER_ID || "test_user";
    next();
    return;
  }
  const auth = getAuth(req);
  const userId =
    (auth?.sessionClaims as { userId?: string } | undefined)?.userId ||
    auth?.userId;
  if (!userId) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  (req as AuthedRequest).userId = userId;
  next();
}
