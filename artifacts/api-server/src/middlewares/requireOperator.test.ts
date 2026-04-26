import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Request, Response, NextFunction } from "express";

import type { AuthedRequest } from "./requireAuth";

/**
 * The allowlist is parsed once at module load, so each scenario uses
 * `vi.resetModules()` + dynamic import to re-read OPERATOR_USER_IDS — that
 * guarantees the test for an "empty allowlist" sees an empty allowlist
 * regardless of what the host environment has configured.
 */
async function loadModule(env: { OPERATOR_USER_IDS?: string }) {
  vi.resetModules();
  if (env.OPERATOR_USER_IDS === undefined) {
    vi.stubEnv("OPERATOR_USER_IDS", "");
  } else {
    vi.stubEnv("OPERATOR_USER_IDS", env.OPERATOR_USER_IDS);
  }
  return await import("./requireOperator");
}

function buildRes(): Response & {
  status: ReturnType<typeof vi.fn>;
  json: ReturnType<typeof vi.fn>;
} {
  const res = {} as Response & {
    status: ReturnType<typeof vi.fn>;
    json: ReturnType<typeof vi.fn>;
  };
  res.status = vi.fn().mockReturnValue(res);
  res.json = vi.fn().mockReturnValue(res);
  return res;
}

describe("isOperatorUserId", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("returns false when allowlist is empty", async () => {
    const mod = await loadModule({});
    expect(mod.isOperatorUserId("user_123")).toBe(false);
    expect(mod.isOperatorAllowlistConfigured()).toBe(false);
  });

  it("returns true only for IDs in the allowlist", async () => {
    const mod = await loadModule({
      OPERATOR_USER_IDS: "user_alice, user_bob",
    });
    expect(mod.isOperatorAllowlistConfigured()).toBe(true);
    expect(mod.isOperatorUserId("user_alice")).toBe(true);
    expect(mod.isOperatorUserId("user_bob")).toBe(true);
    expect(mod.isOperatorUserId("user_carol")).toBe(false);
    expect(mod.isOperatorUserId(null)).toBe(false);
    expect(mod.isOperatorUserId(undefined)).toBe(false);
    expect(mod.isOperatorUserId("")).toBe(false);
  });
});

describe("requireOperator middleware", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("returns 503 when allowlist is unconfigured", async () => {
    const { requireOperator } = await loadModule({});
    const req = { userId: "user_123" } as unknown as Request;
    const res = buildRes();
    const next = vi.fn() as unknown as NextFunction;

    requireOperator(req, res, next);

    expect(res.status).toHaveBeenCalledWith(503);
    expect(next).not.toHaveBeenCalled();
  });

  it("returns 403 when authenticated user is not on the allowlist", async () => {
    const { requireOperator } = await loadModule({
      OPERATOR_USER_IDS: "user_alice",
    });
    const req = { userId: "user_carol" } as unknown as AuthedRequest;
    const res = buildRes();
    const next = vi.fn() as unknown as NextFunction;

    requireOperator(req as Request, res, next);

    expect(res.status).toHaveBeenCalledWith(403);
    expect(next).not.toHaveBeenCalled();
  });

  it("calls next() for an authenticated operator", async () => {
    const { requireOperator } = await loadModule({
      OPERATOR_USER_IDS: "user_alice",
    });
    const req = { userId: "user_alice" } as unknown as AuthedRequest;
    const res = buildRes();
    const next = vi.fn() as unknown as NextFunction;

    requireOperator(req as Request, res, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(res.status).not.toHaveBeenCalled();
  });
});
