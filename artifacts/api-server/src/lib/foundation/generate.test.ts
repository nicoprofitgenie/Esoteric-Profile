import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { beforeEach, describe, expect, it, vi } from "vitest";

const __dirname = dirname(fileURLToPath(import.meta.url));

const { mockMessagesCreate } = vi.hoisted(() => ({
  mockMessagesCreate: vi.fn(),
}));

vi.mock("@workspace/integrations-anthropic-ai", () => ({
  anthropic: {
    messages: {
      create: mockMessagesCreate,
    },
  },
}));

import type { Profile } from "@workspace/db";

import { generateFoundationReading } from "./generate";
import {
  FOUNDATION_SECTION_KEYS,
  type FoundationSectionKey,
  type FoundationPromptInputs,
} from "./prompt";
import { SECTION_WORD_TARGETS } from "./audit";
import { computeInsightsForProfile } from "../insights";
import { computeChartHash } from "../chartHash";

function pad(seedText: string, words: number): string {
  const seed = seedText.trim().split(/\s+/).filter(Boolean);
  const out: string[] = [];
  while (out.length < words) {
    out.push(...seed);
  }
  return out.slice(0, words).join(" ");
}

const CITED_SEED =
  "Sun at 12.4° Scorpio in the 4th house anchors the Moon at 8° Cancer; Channel 34-20 lights up the Sacral center. Birth number 4 keeps the apparatus honest. Manas runs through Mercury.";

function buildPassingSections(): Record<FoundationSectionKey, string> {
  const out = {} as Record<FoundationSectionKey, string>;
  for (const key of FOUNDATION_SECTION_KEYS) {
    out[key] = pad(CITED_SEED, SECTION_WORD_TARGETS[key]);
  }
  return out;
}

function toolUseResponse(sections: Record<string, string>) {
  return {
    content: [
      {
        type: "tool_use",
        name: "emit_foundation_reading",
        input: sections,
      },
    ],
    stop_reason: "tool_use",
  };
}

function buildSampleInputs(): FoundationPromptInputs {
  const spec = {
    dailyName: "Alex Rivera",
    birthDate: "1990-11-04",
    birthTime: "14:30",
    birthHasTime: true,
    birthLat: 40.7128,
    birthLon: -74.006,
    birthTimezone: "America/New_York",
    birthLocationName: "New York, NY, USA",
  };
  const chartHash = computeChartHash({
    dailyName: spec.dailyName,
    birthDate: spec.birthDate,
    birthTime: spec.birthTime,
    birthHasTime: spec.birthHasTime,
    birthLat: spec.birthLat,
    birthLon: spec.birthLon,
    birthTimezone: spec.birthTimezone,
  });
  const now = new Date("2026-01-15T00:00:00Z");
  const profile: Profile = {
    id: "sample-alex",
    clerkUserId: "sample-alex",
    dailyName: spec.dailyName,
    legalName: null,
    birthDate: spec.birthDate,
    birthTime: spec.birthTime,
    birthHasTime: spec.birthHasTime,
    birthLat: spec.birthLat,
    birthLon: spec.birthLon,
    birthTimezone: spec.birthTimezone,
    birthLocationName: spec.birthLocationName,
    chartHash,
    onboardingCompleted: true,
    createdAt: now,
    updatedAt: now,
  } as Profile;
  const insights = computeInsightsForProfile(profile);
  return {
    dailyName: profile.dailyName,
    birthDate: profile.birthDate,
    birthHasTime: profile.birthHasTime,
    birthTime: profile.birthTime,
    birthLocationName: profile.birthLocationName,
    chart: insights.chart,
    numerology: insights.numerology,
    hd: insights.humanDesign,
    vedic: insights.vedic,
    jungian: insights.jungian,
    nowUtc: now,
  };
}

describe("generateFoundationReading — Anthropic per-request timeout plumbing", () => {
  beforeEach(() => {
    mockMessagesCreate.mockReset();
  });

  it("forwards `requestTimeoutMs` to anthropic.messages.create as the second-arg `{ timeout }` option", async () => {
    mockMessagesCreate.mockResolvedValueOnce(
      toolUseResponse(buildPassingSections()),
    );

    const inputs = buildSampleInputs();
    const result = await generateFoundationReading(inputs, {
      requestTimeoutMs: 1_200_000,
    });

    expect(result.audit.passed).toBe(true);
    expect(result.retried).toBe(false);
    expect(mockMessagesCreate).toHaveBeenCalledTimes(1);
    // The call signature we're pinning is (messageBody, requestOptions).
    // The second argument is what tells the SDK to override its default
    // 10-minute per-request timeout — losing it silently puts the audit
    // script back in the "first attempt times out under contention and
    // drops a profile from .audit/" failure mode that Task #44 fixed.
    const [, options] = mockMessagesCreate.mock.calls[0]!;
    expect(options).toEqual({ timeout: 1_200_000 });
  });

  it("omits the request-options second arg when no `requestTimeoutMs` is passed (production path keeps SDK default)", async () => {
    mockMessagesCreate.mockResolvedValueOnce(
      toolUseResponse(buildPassingSections()),
    );

    const inputs = buildSampleInputs();
    const result = await generateFoundationReading(inputs);

    expect(result.audit.passed).toBe(true);
    expect(mockMessagesCreate).toHaveBeenCalledTimes(1);
    // Production callers must NOT pass an options object — passing
    // `{}` or `{ timeout: undefined }` would still be acceptable to the
    // SDK, but we pin the exact `undefined` here so that the timeout
    // plumbing stays a single, intentional knob rather than something a
    // refactor can quietly start setting on every call.
    const [, options] = mockMessagesCreate.mock.calls[0]!;
    expect(options).toBeUndefined();
  });

  it("carries `requestTimeoutMs` through to the retry call after a failed audit", async () => {
    // First attempt: empty sections — fails the audit on missing-section
    // and total-word-count grounds, so the retry path is exercised.
    mockMessagesCreate.mockResolvedValueOnce(toolUseResponse({}));
    // Retry: passing fixture so the call returns a clean result.
    mockMessagesCreate.mockResolvedValueOnce(
      toolUseResponse(buildPassingSections()),
    );

    const inputs = buildSampleInputs();
    const result = await generateFoundationReading(inputs, {
      requestTimeoutMs: 1_200_000,
    });

    expect(result.retried).toBe(true);
    expect(result.audit.passed).toBe(true);
    expect(mockMessagesCreate).toHaveBeenCalledTimes(2);
    const [, firstOptions] = mockMessagesCreate.mock.calls[0]!;
    const [, retryOptions] = mockMessagesCreate.mock.calls[1]!;
    expect(firstOptions).toEqual({ timeout: 1_200_000 });
    // The retry must inherit the same extended timeout — under
    // parallel-contention, the retry can be just as slow as the first
    // attempt, and silently dropping the option on the retry would
    // re-open the same Task #44 failure mode.
    expect(retryOptions).toEqual({ timeout: 1_200_000 });
  });
});

/**
 * Belt-and-braces guardrail at the audit-script call site itself. The
 * unit tests above pin the generate-layer plumbing; this pins the
 * caller. Without it, a refactor that drops the second argument from
 * the script's `generateFoundationReading(...)` call (or quietly
 * lowers `AUDIT_REQUEST_TIMEOUT_MS` back under the SDK's 10-minute
 * default) would still re-open the Task #44 failure mode that this
 * test was written to prevent.
 *
 * Done as a source-file regex check — rather than importing the
 * script — because `auditFoundationSamples.ts` calls `main()` at
 * module load time, so importing it from a test would trigger a real
 * audit run.
 */
describe("auditFoundationSamples script — extended-timeout call site", () => {
  const SCRIPT_PATH = resolve(
    __dirname,
    "../../scripts/auditFoundationSamples.ts",
  );
  const source = readFileSync(SCRIPT_PATH, "utf8");

  it("declares AUDIT_REQUEST_TIMEOUT_MS as 20 minutes (well above the SDK's 10-min default)", () => {
    expect(source).toMatch(
      /const\s+AUDIT_REQUEST_TIMEOUT_MS\s*=\s*20\s*\*\s*60\s*\*\s*1000\s*;/,
    );
  });

  it("forwards AUDIT_REQUEST_TIMEOUT_MS into generateFoundationReading as `requestTimeoutMs`", () => {
    // The exact options-object literal at the call site. Anything else
    // (a hard-coded ms number, a renamed constant, or — critically —
    // dropping the options arg entirely) would silently regress the
    // protection.
    expect(source).toMatch(
      /generateFoundationReading\([\s\S]*?\{\s*requestTimeoutMs:\s*AUDIT_REQUEST_TIMEOUT_MS\s*,?\s*\}/,
    );
  });
});
