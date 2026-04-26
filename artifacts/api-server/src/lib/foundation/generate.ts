import { anthropic } from "@workspace/integrations-anthropic-ai";

import {
  FOUNDATION_SYSTEM_PROMPT,
  FOUNDATION_SECTION_KEYS,
  FORBIDDEN_PHRASES,
  QUARTERLY_REFRESH_KEYS,
  buildFoundationUserPrompt,
  buildFoundationRetryPrompt,
  buildQuarterlyRefreshPrompt,
  type FoundationPromptInputs,
  type FoundationSectionKey,
} from "./prompt";
import { logger } from "../logger";

export const FOUNDATION_MODEL = "claude-sonnet-4-5";

/** PRD reading length envelope. Hard-rejected outside this range. */
export const FOUNDATION_MIN_WORDS = 5000;
export const FOUNDATION_MAX_WORDS = 6500;

export type FoundationSections = Record<FoundationSectionKey, string>;

export interface FoundationGenerationResult {
  sections: FoundationSections;
  wordCount: number;
  model: string;
  voiceGate: VoiceGateReport;
}

export type FoundationInputs = FoundationPromptInputs;

interface VoiceGateReport {
  passed: boolean;
  retried: boolean;
  forbiddenHits: { phrase: string; sectionKey: FoundationSectionKey }[];
  uncitedSectionKeys: FoundationSectionKey[];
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

function countWords(sections: Record<string, string>): number {
  return Object.values(sections).reduce(
    (acc, text) => acc + text.trim().split(/\s+/).filter(Boolean).length,
    0,
  );
}

/**
 * Regex catching at-least-one citation per section. A "citation" is any of:
 *   - "<degree>° <Sign>"  (e.g. "12.4° Scorpio")
 *   - a Sign name in any section
 *   - "Channel 34-20" / "Gate 34"
 *   - "<n>th house" / "house n"
 *   - a single bare digit referring to numerology (Birth number 8, etc.)
 *   - the word "House", "Center", "Profile", "Strategy", "Authority"
 *
 * The intent is not strict parsing — it is to ensure the writer didn't drift
 * into pure platitude on a section.
 */
const CITATION_PATTERNS: RegExp[] = [
  /\b\d{1,2}(\.\d+)?°/,
  /\b(Aries|Taurus|Gemini|Cancer|Leo|Virgo|Libra|Scorpio|Sagittarius|Capricorn|Aquarius|Pisces)\b/i,
  /\b(Sun|Moon|Mercury|Venus|Mars|Jupiter|Saturn|Uranus|Neptune|Pluto|Chiron|Ascendant|Rising|Midheaven|North Node)\b/,
  /\b(Channel|Gate)\s+\d/i,
  /\b\d{1,2}(st|nd|rd|th)\s+house\b/i,
  /\bhouse\s+\d{1,2}\b/i,
  /\b(Manas|Buddhi|Ahamkara|Chitta|Nakshatra|Tithi)\b/,
  /\b(Manifestor|Generator|Manifesting Generator|Projector|Reflector)\b/,
  /\b(Sacral|Splenic|Emotional|Lunar) Authority\b/i,
  /\b(open|defined)\s+(Throat|Head|Ajna|Heart|G|Ego|Sacral|Spleen|Solar Plexus|Root)\s+center\b/i,
  /\b(Birth (number|day|date)|Compound (number|day)|Life Path|Personal (Year|Day)|Personal year)\b/i,
];

function evaluateVoiceGate(sections: FoundationSections): VoiceGateReport {
  const forbiddenHits: { phrase: string; sectionKey: FoundationSectionKey }[] =
    [];
  const uncited: FoundationSectionKey[] = [];

  for (const key of FOUNDATION_SECTION_KEYS) {
    const text = sections[key] ?? "";
    const lower = text.toLowerCase();
    for (const phrase of FORBIDDEN_PHRASES) {
      if (lower.includes(phrase)) {
        forbiddenHits.push({ phrase, sectionKey: key });
      }
    }
    const cited = CITATION_PATTERNS.some((re) => re.test(text));
    if (!cited) uncited.push(key);
  }
  return {
    passed: forbiddenHits.length === 0 && uncited.length === 0,
    retried: false,
    forbiddenHits,
    uncitedSectionKeys: uncited,
  };
}

function reasonsFromGate(report: VoiceGateReport): string[] {
  const out: string[] = [];
  if (report.forbiddenHits.length > 0) {
    out.push(
      `Forbidden phrases found: ${report.forbiddenHits
        .map((h) => `"${h.phrase}" in ${h.sectionKey}`)
        .join("; ")}`,
    );
  }
  if (report.uncitedSectionKeys.length > 0) {
    out.push(
      `Sections without any specific placement / number / gate citation: ${report.uncitedSectionKeys.join(", ")}`,
    );
  }
  return out;
}

async function callAnthropic(
  systemPrompt: string,
  userPrompt: string,
): Promise<string> {
  const message = await anthropic.messages.create({
    model: FOUNDATION_MODEL,
    max_tokens: 16000,
    system: systemPrompt,
    messages: [{ role: "user", content: userPrompt }],
  });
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

function wordCountReason(words: number): string | null {
  if (words < FOUNDATION_MIN_WORDS) {
    return `Reading is ${words} words; PRD requires at least ${FOUNDATION_MIN_WORDS} (target ${FOUNDATION_MIN_WORDS}–${FOUNDATION_MAX_WORDS}). Expand sections that feel sparse — especially convergenceMap, fourPillarsStrategy, and forwardCalendar — without adding filler.`;
  }
  if (words > FOUNDATION_MAX_WORDS) {
    return `Reading is ${words} words; PRD caps at ${FOUNDATION_MAX_WORDS}. Tighten by removing repeated framings between sections — keep all citations.`;
  }
  return null;
}

export async function generateFoundationReading(
  inputs: FoundationInputs,
): Promise<FoundationGenerationResult> {
  const userPrompt = buildFoundationUserPrompt(inputs);
  const firstText = await callAnthropic(FOUNDATION_SYSTEM_PROMPT, userPrompt);
  let sections = parseFullSections(firstText);
  let gate = evaluateVoiceGate(sections);
  let words = countWords(sections);
  const firstWordReason = wordCountReason(words);

  if (!gate.passed || firstWordReason) {
    const reasons = reasonsFromGate(gate);
    if (firstWordReason) reasons.push(firstWordReason);
    logger.warn(
      {
        reasons,
        forbiddenHits: gate.forbiddenHits,
        uncited: gate.uncitedSectionKeys,
        wordCount: words,
      },
      "Foundation reading failed quality gate; retrying once with feedback",
    );
    const retryPrompt = buildFoundationRetryPrompt(inputs, reasons);
    const retryText = await callAnthropic(
      FOUNDATION_SYSTEM_PROMPT,
      retryPrompt,
    );
    sections = parseFullSections(retryText);
    gate = { ...evaluateVoiceGate(sections), retried: true };
    words = countWords(sections);
  }

  const finalWordReason = wordCountReason(words);
  if (!gate.passed || finalWordReason) {
    const reasons = reasonsFromGate(gate);
    if (finalWordReason) reasons.push(finalWordReason);
    logger.error(
      {
        reasons,
        forbiddenHits: gate.forbiddenHits,
        uncited: gate.uncitedSectionKeys,
        wordCount: words,
      },
      "Foundation reading rejected by quality gate after retry",
    );
    throw new FoundationQualityGateError(reasons, words);
  }

  return {
    sections,
    wordCount: words,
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
    wordCount: countWords(merged),
    model: FOUNDATION_MODEL,
  };
}

export { FOUNDATION_SECTION_KEYS };
