import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
  type Mock,
} from "vitest";

import type { FoundationFailureDigest } from "./digest";

// Mock DB-touching helpers so we can assert the runner's contract with the
// watermark API without standing up a real Postgres in unit tests. Each test
// resets these to known states.
vi.mock("./digest", async () => {
  return {
    buildFoundationFailureDigest: vi.fn(),
    markFoundationDigestNotified: vi.fn(),
  };
});

vi.mock("../resendClient", () => ({
  sendOperatorEmail: vi.fn(),
  getResendCredentials: vi.fn(),
}));

import {
  buildFoundationFailureDigest,
  markFoundationDigestNotified,
} from "./digest";
import { sendOperatorEmail, getResendCredentials } from "../resendClient";
import { runFoundationDigestOnce } from "./digestScheduler";

const buildMock = buildFoundationFailureDigest as unknown as Mock;
const markMock = markFoundationDigestNotified as unknown as Mock;
const sendMock = sendOperatorEmail as unknown as Mock;
const credsMock = getResendCredentials as unknown as Mock;

const NOW = new Date("2026-04-26T12:00:00.000Z");
const SINCE = new Date("2026-04-26T06:00:00.000Z");

function digestWithItems(ids: string[]): FoundationFailureDigest {
  return {
    window: { since: SINCE, until: NOW },
    items: ids.map((id) => ({
      id,
      clerkUserId: "user_x",
      chartHash: "chart_hash_" + id,
      status: "error",
      passed: false,
      retried: true,
      attemptCount: 2,
      wordCount: 4500,
      model: "claude-sonnet-4-5",
      error: "Foundation quality gate failed after retry",
      reasons: ["short"],
      advisories: [],
      forbiddenHits: [],
      uncitedSectionKeys: [],
      missingSectionKeys: [],
      updatedAt: new Date("2026-04-26T11:00:00.000Z"),
    })),
    totals: {
      failures: ids.length,
      gateFailures: ids.length,
      nonGateFailures: 0,
      forbiddenHits: 0,
      advisories: 0,
    },
  };
}

describe("runFoundationDigestOnce — watermark plumbing", () => {
  beforeEach(() => {
    buildMock.mockReset();
    markMock.mockReset();
    sendMock.mockReset();
    credsMock.mockReset();
    credsMock.mockResolvedValue({
      apiKey: "rk_test",
      from: "ops@example.com",
    });
  });

  afterEach(() => {
    delete process.env.OPERATOR_DIGEST_EMAILS;
  });

  it("defaults to applyWatermark=true and forwards it to the digest builder", async () => {
    buildMock.mockResolvedValue(digestWithItems([]));
    await runFoundationDigestOnce({
      recipients: ["ops@example.com"],
      lookbackHours: 6,
      now: NOW,
    });
    expect(buildMock).toHaveBeenCalledWith(NOW, 6, { applyWatermark: true });
  });

  it("forwards applyWatermark=false to the digest builder when opted out", async () => {
    buildMock.mockResolvedValue(digestWithItems([]));
    await runFoundationDigestOnce({
      recipients: ["ops@example.com"],
      lookbackHours: 6,
      now: NOW,
      applyWatermark: false,
    });
    expect(buildMock).toHaveBeenCalledWith(NOW, 6, { applyWatermark: false });
  });

  it("advances the watermark for every digest item after a successful send", async () => {
    buildMock.mockResolvedValue(digestWithItems(["row-a", "row-b", "row-c"]));
    sendMock.mockResolvedValue("msg_123");
    const result = await runFoundationDigestOnce({
      recipients: ["ops@example.com"],
      lookbackHours: 24,
      now: NOW,
    });
    expect(result.sent).toBe(true);
    expect(markMock).toHaveBeenCalledTimes(1);
    expect(markMock).toHaveBeenCalledWith(["row-a", "row-b", "row-c"], NOW);
  });

  it("does NOT advance the watermark when applyWatermark=false (ad-hoc triage)", async () => {
    buildMock.mockResolvedValue(digestWithItems(["row-a"]));
    sendMock.mockResolvedValue("msg_456");
    const result = await runFoundationDigestOnce({
      recipients: ["ops@example.com"],
      lookbackHours: 24,
      now: NOW,
      applyWatermark: false,
    });
    expect(result.sent).toBe(true);
    expect(markMock).not.toHaveBeenCalled();
  });

  it("does NOT advance the watermark when Resend soft-fails (null messageId)", async () => {
    // Operators never saw this digest, so the next cron tick MUST still
    // include these rows. Marking would silently drop them.
    buildMock.mockResolvedValue(digestWithItems(["row-a"]));
    sendMock.mockResolvedValue(null);
    const result = await runFoundationDigestOnce({
      recipients: ["ops@example.com"],
      lookbackHours: 24,
      now: NOW,
    });
    expect(result.sent).toBe(false);
    expect(markMock).not.toHaveBeenCalled();
  });

  it("does NOT advance the watermark when Resend throws", async () => {
    buildMock.mockResolvedValue(digestWithItems(["row-a"]));
    sendMock.mockRejectedValue(new Error("network down"));
    const result = await runFoundationDigestOnce({
      recipients: ["ops@example.com"],
      lookbackHours: 24,
      now: NOW,
    });
    expect(result.sent).toBe(false);
    expect(result.skipReason).toContain("network down");
    expect(markMock).not.toHaveBeenCalled();
  });

  it("never sends — and never marks — when there are no failures in the window", async () => {
    buildMock.mockResolvedValue(digestWithItems([]));
    const result = await runFoundationDigestOnce({
      recipients: ["ops@example.com"],
      lookbackHours: 24,
      now: NOW,
    });
    expect(result.attempted).toBe(false);
    expect(sendMock).not.toHaveBeenCalled();
    expect(markMock).not.toHaveBeenCalled();
  });
});
