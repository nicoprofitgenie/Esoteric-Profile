import { anthropic } from "@workspace/integrations-anthropic-ai";

import {
  FOUNDATION_SYSTEM_PROMPT,
  FOUNDATION_SECTION_KEYS,
  QUARTERLY_REFRESH_KEYS,
  buildFoundationUserPrompt,
  buildFoundationRetryPrompt,
  buildQuarterlyRefreshPrompt,
  type FoundationPromptInputs,
  type FoundationSectionKey,
} from "./prompt";
import {
  auditFoundationReading,
  FOUNDATION_MAX_WORDS,
  FOUNDATION_MIN_WORDS,
  type FoundationAuditReport,
  type FoundationSections,
  type ForbiddenHit,
} from "./audit";
import { logger } from "../logger";

export const FOUNDATION_MODEL = "claude-sonnet-4-5";

export { FOUNDATION_MIN_WORDS, FOUNDATION_MAX_WORDS };
export type { FoundationSections };

export interface FoundationGenerationResult {
  sections: FoundationSections;
  wordCount: number;
  model: string;
  voiceGate: VoiceGateReport;
}

export type FoundationInputs = FoundationPromptInputs;

export interface VoiceGateReport {
  passed: boolean;
  retried: boolean;
  forbiddenHits: ForbiddenHit[];
  uncitedSectionKeys: FoundationSectionKey[];
  audit: FoundationAuditReport;
}

/** Thrown when a generation cannot satisfy the PRD voice / length gate after
 *  the single allowed retry. The caller should persist `status="error"` so the
 *  user sees a clear failure rather than a degraded reading. */
export class FoundationQualityGateError extends Error {
  readonly reasons: string[];
  readonly wordCount: number;
  constructor(reasons: string[], wordCount: number) {
    super(
      `Foundation reading rejected by quality gate after retry: ${reasons.join(" | ")}`,
    );
    this.name = "FoundationQualityGateError";
    this.reasons = reasons;
    this.wordCount = wordCount;
  }
}

function extractJson(text: string): string {
  const trimmed = text.trim();
  if (trimmed.startsWith("{")) return trimmed;
  const fence = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fence?.[1]) return fence[1].trim();
  const first = trimmed.indexOf("{");
  const last = trimmed.lastIndexOf("}");
  if (first !== -1 && last !== -1) return trimmed.slice(first, last + 1);
  return trimmed;
}

function gateFromAudit(
  audit: FoundationAuditReport,
  retried: boolean,
): VoiceGateReport {
  return {
    passed: audit.forbiddenHits.length === 0 && audit.uncitedSectionKeys.length === 0,
    retried,
    forbiddenHits: audit.forbiddenHits,
    uncitedSectionKeys: audit.uncitedSectionKeys,
    audit,
  };
}

async function callAnthropic(
  systemPrompt: string,
  userPrompt: string,
): Promise<string> {
  // The Foundation Reading is 5,000–6,500 words (max_tokens: 16000). At that
  // length the underlying Anthropic call routinely runs >90s, and the
  // non-streaming `messages.create` call can be silently dropped by upstream
  // proxies / load balancers when the connection idles waiting for the full
  // response. Streaming keeps the connection active by emitting deltas as
  // tokens are produced, which both prevents the silent drop and surfaces
  // real errors as proper rejections instead of empty exits.
  const stream = anthropic.messages.stream({
    model: FOUNDATION_MODEL,
    max_tokens: 16000,
    system: systemPrompt,
    messages: [{ role: "user", content: userPrompt }],
  });
  const message = await stream.finalMessage();
  const block = message.content[0];
  if (!block || block.type !== "text") {
    throw new Error("Anthropic returned no text content");
  }
  return block.text;
}

function parseFullSections(rawText: string): FoundationSections {
  const raw = extractJson(rawText);
  let parsed: Partial<FoundationSections>;
  try {
    parsed = JSON.parse(raw) as Partial<FoundationSections>;
  } catch (err) {
    throw new Error(
      `Anthropic returned non-JSON response: ${(err as Error).message}`,
    );
  }
  for (const key of FOUNDATION_SECTION_KEYS) {
    if (typeof parsed[key] !== "string" || !parsed[key]?.trim()) {
      throw new Error(`Foundation reading missing section: ${key}`);
    }
  }
  return parsed as FoundationSections;
}

/** Call Anthropic and parse the JSON response, retrying once with the same
 *  prompt if the model returns malformed JSON. JSON-parse failures appear
 *  to be intermittent — the same prompt usually parses cleanly on the next
 *  attempt — so a single bounded retry is sufficient.
 */
async function callAndParse(
  systemPrompt: string,
  userPrompt: string,
): Promise<FoundationSections> {
  const text = await callAnthropic(systemPrompt, userPrompt);
  try {
    return parseFullSections(text);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    logger.warn(
      { error: message },
      "Foundation reading failed to parse; retrying once with same prompt",
    );
    const retryText = await callAnthropic(systemPrompt, userPrompt);
    return parseFullSections(retryText);
  }
}

export async function generateFoundationReading(
  inputs: FoundationInputs,
): Promise<FoundationGenerationResult> {
  const userPrompt = buildFoundationUserPrompt(inputs);
  let sections = await callAndParse(FOUNDATION_SYSTEM_PROMPT, userPrompt);
  let audit = auditFoundationReading(sections);
  let gate = gateFromAudit(audit, false);

  if (!audit.passed) {
    logger.warn(
      {
        reasons: audit.reasons,
        forbiddenHits: audit.forbiddenHits,
        uncited: audit.uncitedSectionKeys,
        wordCount: audit.totalWordCount,
      },
      "Foundation reading failed quality gate; retrying once with feedback",
    );
    const retryPrompt = buildFoundationRetryPrompt(inputs, audit.reasons);
    sections = await callAndParse(FOUNDATION_SYSTEM_PROMPT, retryPrompt);
    audit = auditFoundationReading(sections);
    gate = gateFromAudit(audit, true);
  }

  if (!audit.passed) {
    logger.error(
      {
        reasons: audit.reasons,
        forbiddenHits: audit.forbiddenHits,
        uncited: audit.uncitedSectionKeys,
        wordCount: audit.totalWordCount,
      },
      "Foundation reading rejected by quality gate after retry",
    );
    throw new FoundationQualityGateError(audit.reasons, audit.totalWordCount);
  }

  return {
    sections,
    wordCount: audit.totalWordCount,
    model: FOUNDATION_MODEL,
    voiceGate: gate,
  };
}

/**
 * Quarterly refresh — regenerate ONLY sections 8 (forwardCalendar) and 9
 * (practiceSet), leaving sections 1–7 in place as the canonical reading.
 */
export async function refreshForwardSections(
  inputs: FoundationInputs,
  existingSections: FoundationSections,
): Promise<{ sections: FoundationSections; wordCount: number; model: string }> {
  const userPrompt = buildQuarterlyRefreshPrompt(inputs, existingSections);
  const text = await callAnthropic(FOUNDATION_SYSTEM_PROMPT, userPrompt);
  const raw = extractJson(text);
  let parsed: Partial<FoundationSections>;
  try {
    parsed = JSON.parse(raw) as Partial<FoundationSections>;
  } catch (err) {
    throw new Error(
      `Quarterly refresh returned non-JSON: ${(err as Error).message}`,
    );
  }
  for (const key of QUARTERLY_REFRESH_KEYS) {
    if (typeof parsed[key] !== "string" || !parsed[key]?.trim()) {
      throw new Error(`Quarterly refresh missing section: ${key}`);
    }
  }
  const merged: FoundationSections = { ...existingSections };
  for (const key of QUARTERLY_REFRESH_KEYS) {
    merged[key] = parsed[key]!;
  }
  return {
    sections: merged,
    wordCount: auditFoundationReading(merged).totalWordCount,
    model: FOUNDATION_MODEL,
  };
}

export { FOUNDATION_SECTION_KEYS };
