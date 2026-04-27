import type { AddressInfo } from "node:net";
import type { Server } from "node:http";

import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

/**
 * Request-level coverage of the validation contract enforced at the route
 * boundary. We boot the real Express `app` so that every layer in the
 * production request path runs (cors, json body parser, `requireAuth`, the
 * route's own zod schema), and we hit it via real HTTP so the test pins
 * what an actual API client would observe — including the `400` status
 * code AND a body that names the offending field.
 *
 * Authentication is bypassed via the `TEST_BYPASS_AUTH=1` env path baked
 * into `requireAuth`; that flag is gated to non-production NODE_ENV so it
 * cannot leak into a deployed environment.
 *
 * The data layer (`profileService`, `insights`, `dailyResonance`,
 * `windowReading`, `calendarService`) is mocked so the test exercises only
 * the validation contract — no DB writes, no Anthropic calls, no
 * astronomy-engine spin-up — and so a 400 is unambiguously the route's
 * doing rather than a downstream error masquerading as one.
 */

vi.mock("../lib/profileService", () => {
  const fakeProfile = {
    id: "00000000-0000-0000-0000-000000000000",
    clerkUserId: "test_user",
    dailyName: "Test User",
    legalName: null,
    birthDate: "1990-06-15",
    birthTime: "12:00",
    birthHasTime: true,
    birthLat: 40.7128,
    birthLon: -74.006,
    birthTimezone: "America/New_York",
    birthLocationName: "New York, NY",
    chartHash: "test-chart-hash",
    onboardingCompleted: true,
    createdAt: new Date("2024-01-01T00:00:00Z"),
    updatedAt: new Date("2024-01-01T00:00:00Z"),
  };
  return {
    getProfileByUserId: vi.fn(async () => fakeProfile),
    upsertProfile: vi.fn(async (_userId: string, input: unknown) => ({
      ...fakeProfile,
      ...(input as Record<string, unknown>),
    })),
    profileToPayload: (p: unknown) => p,
  };
});

vi.mock("../lib/insights", () => ({
  computeInsightsForProfile: vi.fn(() => ({
    chart: { __test: true },
    humanDesign: { __test: true },
  })),
}));

vi.mock("../lib/dailyResonance", () => ({
  computeDailyResonance: vi.fn(() => ({
    score: 0.5,
    components: {},
    factors: {},
  })),
}));

vi.mock("../lib/windowReading", () => ({
  getCachedDaily: vi.fn(async () => null),
  setCachedDaily: vi.fn(async () => undefined),
  getWindowReading: vi.fn(async () => ({ kind: "sacred", date: "2026-04-25" })),
}));

vi.mock("../lib/calendarService", () => ({
  computeCalendar: vi.fn(() => ({ days: [] })),
}));

let server: Server;
let baseUrl: string;
const previousBypass = process.env.TEST_BYPASS_AUTH;
const previousBypassUser = process.env.TEST_BYPASS_USER_ID;

beforeAll(async () => {
  process.env.TEST_BYPASS_AUTH = "1";
  process.env.TEST_BYPASS_USER_ID = "test_user";
  const { default: app } = await import("../app");
  await new Promise<void>((resolve) => {
    server = app.listen(0, "127.0.0.1", () => resolve());
  });
  const addr = server.address() as AddressInfo;
  baseUrl = `http://127.0.0.1:${addr.port}`;
});

afterAll(async () => {
  if (previousBypass === undefined) {
    delete process.env.TEST_BYPASS_AUTH;
  } else {
    process.env.TEST_BYPASS_AUTH = previousBypass;
  }
  if (previousBypassUser === undefined) {
    delete process.env.TEST_BYPASS_USER_ID;
  } else {
    process.env.TEST_BYPASS_USER_ID = previousBypassUser;
  }
  await new Promise<void>((resolve, reject) => {
    server.close((err) => (err ? reject(err) : resolve()));
  });
});

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  vi.clearAllMocks();
});

interface JsonResponse {
  status: number;
  body: { error?: string } & Record<string, unknown>;
}

async function request(
  method: string,
  path: string,
  body?: unknown,
): Promise<JsonResponse> {
  const init: RequestInit = {
    method,
    headers: { "content-type": "application/json" },
  };
  if (body !== undefined) {
    init.body = JSON.stringify(body);
  }
  const res = await fetch(`${baseUrl}${path}`, init);
  const text = await res.text();
  let parsed: Record<string, unknown> = {};
  if (text.length > 0) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = { error: text };
    }
  }
  return { status: res.status, body: parsed };
}

const VALID_PROFILE_BODY = {
  dailyName: "Test User",
  birthDate: "1990-06-15",
  birthTime: "12:00",
  birthHasTime: true,
  birthLat: 40.7128,
  birthLon: -74.006,
  birthTimezone: "America/New_York",
  birthLocationName: "New York, NY",
};

describe("PUT /api/me/profile validation", () => {
  it("rejects an impossible calendar date (2026-02-31) with 400 naming birthDate", async () => {
    const res = await request("PUT", "/api/me/profile", {
      ...VALID_PROFILE_BODY,
      birthDate: "2026-02-31",
    });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/birthDate/);
  });

  it("rejects an unknown IANA timezone with 400 naming birthTimezone", async () => {
    const res = await request("PUT", "/api/me/profile", {
      ...VALID_PROFILE_BODY,
      birthTimezone: "Foo/Bar",
    });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/birthTimezone/);
  });

  it("rejects a malformed birthTime (25:00) with 400 naming birthTime", async () => {
    const res = await request("PUT", "/api/me/profile", {
      ...VALID_PROFILE_BODY,
      birthTime: "25:00",
    });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/birthTime/);
  });

  it("rejects birthHasTime=true with missing birthTime, naming birthTime", async () => {
    const res = await request("PUT", "/api/me/profile", {
      ...VALID_PROFILE_BODY,
      birthHasTime: true,
      birthTime: null,
    });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/birthTime/);
  });

  it("accepts a happy-path body in UTC with 200", async () => {
    const res = await request("PUT", "/api/me/profile", {
      ...VALID_PROFILE_BODY,
      birthTimezone: "UTC",
    });
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty("profile");
  });

  it("accepts a happy-path body in America/New_York with 200", async () => {
    const res = await request("PUT", "/api/me/profile", {
      ...VALID_PROFILE_BODY,
      birthTimezone: "America/New_York",
    });
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty("profile");
  });
});

describe("GET /api/me/daily validation", () => {
  it("rejects a malformed date with 400 naming date", async () => {
    const res = await request(
      "GET",
      "/api/me/daily?date=2026-13-99&tz=America/New_York",
    );
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/date/);
  });

  it("rejects an unknown IANA timezone with 400 naming tz", async () => {
    const res = await request(
      "GET",
      "/api/me/daily?date=2026-04-25&tz=Foo/Bar",
    );
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/tz/);
  });

  it("returns 200 for a valid date+tz happy path", async () => {
    const res = await request(
      "GET",
      "/api/me/daily?date=2026-04-25&tz=America/New_York",
    );
    expect(res.status).toBe(200);
  });
});

describe("GET /api/me/calendar validation", () => {
  it("rejects start>end with 400 naming end", async () => {
    const res = await request(
      "GET",
      "/api/me/calendar?start=2026-05-01&end=2026-04-01",
    );
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/end/);
  });

  it("rejects a range larger than 62 days with 400 naming end", async () => {
    const res = await request(
      "GET",
      "/api/me/calendar?start=2026-01-01&end=2026-04-30",
    );
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/end/);
  });

  it("rejects a malformed start date with 400 naming start", async () => {
    const res = await request(
      "GET",
      "/api/me/calendar?start=not-a-date&end=2026-04-30",
    );
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/start/);
  });
});

describe("GET /api/me/calendar/window validation", () => {
  it("rejects an unknown window kind with 400 naming kind", async () => {
    const res = await request(
      "GET",
      "/api/me/calendar/window?date=2026-04-25&kind=garbage",
    );
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/kind/);
  });

  it("rejects a malformed date with 400 naming date", async () => {
    const res = await request(
      "GET",
      "/api/me/calendar/window?date=2026-13-99&kind=sacred",
    );
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/date/);
  });
});
