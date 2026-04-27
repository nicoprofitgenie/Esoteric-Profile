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
  auditFoundationSections,
  FOUNDATION_MIN_WORDS,
  FOUNDATION_MAX_WORDS,
  type FoundationAuditReport,
} from "./audit";
import { logger } from "../logger";

export const FOUNDATION_MODEL = "claude-sonnet-4-5";

export { FOUNDATION_MIN_WORDS, FOUNDATION_MAX_WORDS };

export type FoundationSections = Record<FoundationSectionKey, string>;

/** A single attempt against the model — kept so that callers (the script,
 *  operator UIs) can persist the full first+retry trail for offline review. */
export interface FoundationAttempt {
  phase: "first" | "retry";
  audit: FoundationAuditReport;
  parseError: string | null;
  sections: Partial<FoundationSections>;
}

export interface FoundationGenerationResult {
  sections: FoundationSections;
  wordCount: number;
  model: string;
  audit: FoundationAuditReport;
  retried: boolean;
  attempts: FoundationAttempt[];
}

export type FoundationInputs = FoundationPromptInputs;

/** Thrown when a generation cannot satisfy the PRD voice / length gate after
 *  the single allowed retry. The caller should persist `status="error"` so the
 *  user sees a clear failure rather than a degraded reading. */
export class FoundationQualityGateError extends Error {
  readonly reasons: string[];
  readonly wordCount: number;
  readonly audit: FoundationAuditReport;
  readonly retried: boolean;
  readonly attempts: FoundationAttempt[];
  constructor(audit: FoundationAuditReport, attempts: FoundationAttempt[]) {
    super(
      `Foundation reading rejected by quality gate after retry: ${audit.reasons.join(" | ")}`,
    );
    this.name = "FoundationQualityGateError";
    this.reasons = audit.reasons;
    this.wordCount = audit.totalWordCount;
    this.audit = audit;
    this.attempts = attempts;
    this.retried = attempts.length > 1;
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

/**
 * Parse a raw model response into a (possibly partial) sections object.
 * Returns the parsed object and a parse-error message — never throws — so
 * the caller can hand the result straight to the audit module and produce a
 * structured audit event for malformed output rather than crashing the
 * generation pipeline.
 */
function parseSectionsLenient(rawText: string): {
  sections: Partial<FoundationSections>;
  parseError: string | null;
} {
  const raw = extractJson(rawText);
  try {
    const parsed = JSON.parse(raw) as Partial<FoundationSections>;
    if (parsed === null || typeof parsed !== "object") {
      return {
        sections: {},
        parseError: `Model returned a JSON value of type ${parsed === null ? "null" : typeof parsed}, expected an object with the nine section keys.`,
      };
    }
    return { sections: parsed, parseError: null };
  } catch (err) {
    return {
      sections: {},
      parseError: `Model returned non-JSON response: ${(err as Error).message}`,
    };
  }
}

/**
 * Audit any model attempt — even an unparseable one. The returned report is
 * always a fully-shaped FoundationAuditReport (so it can be logged in the
 * same schema), with `passed: false` and a leading reason describing the
 * parse failure when the JSON is malformed.
 */
export function auditAttempt(rawText: string): {
  sections: Partial<FoundationSections>;
  audit: FoundationAuditReport;
  parseError: string | null;
} {
  const { sections, parseError } = parseSectionsLenient(rawText);
  const baseAudit = auditFoundationSections(sections);
  if (parseError) {
    return {
      sections,
      parseError,
      audit: {
        ...baseAudit,
        passed: false,
        reasons: [parseError, ...baseAudit.reasons],
      },
    };
  }
  return { sections, audit: baseAudit, parseError: null };
}

/**
 * Always log the structured audit, regardless of pass/fail. This is what the
 * task means by "An automated audit ... flags forbidden phrases and
 * word-count violations on every generation": every time we generate, the
 * full report — pass or fail, advisories included — lands in the log stream
 * for downstream review.
 */
function logAudit(
  audit: FoundationAuditReport,
  context: { phase: "first" | "retry"; retried: boolean },
): void {
  const payload = {
    phase: context.phase,
    retried: context.retried,
    passed: audit.passed,
    totalWordCount: audit.totalWordCount,
    reasons: audit.reasons,
    advisories: audit.advisories,
    missingSectionKeys: audit.missingSectionKeys,
    forbiddenHits: audit.forbiddenHits,
    uncitedSectionKeys: audit.uncitedSectionKeys,
    sectionWordCounts: Object.fromEntries(
      audit.sectionAudits.map((s) => [s.key, s.wordCount]),
    ),
  };
  if (audit.passed) {
    logger.info(payload, "Foundation audit passed");
  } else {
    logger.warn(payload, "Foundation audit failed");
  }
}

export async function generateFoundationReading(
  inputs: FoundationInputs,
): Promise<FoundationGenerationResult> {
  const userPrompt = buildFoundationUserPrompt(inputs);
  const firstText = await callAnthropic(FOUNDATION_SYSTEM_PROMPT, userPrompt);
  const attempts: FoundationAttempt[] = [];
  let { sections, audit, parseError } = auditAttempt(firstText);
  let retried = false;
  logAudit(audit, { phase: "first", retried });
  attempts.push({ phase: "first", audit, parseError, sections });

  if (!audit.passed) {
    logger.warn(
      { reasons: audit.reasons, parseError },
      "Foundation reading failed quality gate; retrying once with feedback",
    );
    // Two retry shapes:
    //  1. Parse-error case: the model returned malformed JSON, so we have
    //     no real per-section data — every section is "missing" and total
    //     is 0 words. Feeding the synthesized "expand sections" length
    //     reason to the model would be actively misleading (it would write
    //     a 7,000-word retry on top of an already-too-long first draft).
    //     So we send a JSON-discipline-only retry with no length feedback.
    //  2. Real audit failure: send the audit reasons plus per-section word
    //     counts so the model can trim/expand surgically rather than
    //     rewriting from scratch and over-correcting.
    const isParseFailure = parseError !== null;
    const retryReasons = isParseFailure
      ? [
          `Your previous response was not valid JSON (${parseError}). Output strict JSON only — see the JSON discipline rules below.`,
        ]
      : audit.reasons;
    const previousSectionWordCounts = isParseFailure
      ? undefined
      : (Object.fromEntries(
          audit.sectionAudits
            .filter((s) => s.present)
            .map((s) => [s.key, s.wordCount]),
        ) as Partial<Record<FoundationSectionKey, number>>);
    const retryPrompt = buildFoundationRetryPrompt(
      inputs,
      retryReasons,
      previousSectionWordCounts,
    );
    const retryText = await callAnthropic(
      FOUNDATION_SYSTEM_PROMPT,
      retryPrompt,
    );
    ({ sections, audit, parseError } = auditAttempt(retryText));
    retried = true;
    logAudit(audit, { phase: "retry", retried });
    attempts.push({ phase: "retry", audit, parseError, sections });
  }

  if (!audit.passed) {
    logger.error(
      {
        reasons: audit.reasons,
        wordCount: audit.totalWordCount,
        parseError,
      },
      "Foundation reading rejected by quality gate after retry",
    );
    throw new FoundationQualityGateError(audit, attempts);
  }

  // After a passing audit every section key is present and non-empty (the
  // audit's `missingSectionKeys` check enforces this), so the cast is safe.
  return {
    sections: sections as FoundationSections,
    wordCount: audit.totalWordCount,
    model: FOUNDATION_MODEL,
    audit,
    retried,
    attempts,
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
  const { sections: parsed, parseError } = parseSectionsLenient(text);
  if (parseError) {
    // Audit the (empty) sections so the failure shows up in the same log
    // schema as a normal generation failure, then throw.
    const failAudit = auditFoundationSections({});
    logAudit(
      {
        ...failAudit,
        passed: false,
        reasons: [parseError, ...failAudit.reasons],
      },
      { phase: "first", retried: false },
    );
    throw new Error(`Quarterly refresh ${parseError}`);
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
  // Audit the merged result so refresh runs are also visible in logs even
  // though sections 1–7 are canonical and not regenerated.
  const audit = auditFoundationSections(merged);
  logAudit(audit, { phase: "first", retried: false });
  return {
    sections: merged,
    wordCount: audit.totalWordCount,
    model: FOUNDATION_MODEL,
  };
}

export { FOUNDATION_SECTION_KEYS };
