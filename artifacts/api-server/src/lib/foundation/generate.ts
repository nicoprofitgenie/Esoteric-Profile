import { anthropic } from "@workspace/integrations-anthropic-ai";

import {
  FOUNDATION_SYSTEM_PROMPT,
  FOUNDATION_SECTION_KEYS,
  QUARTERLY_REFRESH_KEYS,
  buildFoundationUserPrompt,
  buildFoundationRetryPrompt,
  buildQuarterlyRefreshPrompt,
  type FoundationPromptInputs,
  type FoundationPreviousSections,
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

/**
 * Per-section briefs surfaced as the JSON-schema `description` for each
 * property so the model has the section purpose AND the length target right
 * next to the field name when emitting the tool call. The full prose briefs
 * still live in `FOUNDATION_SYSTEM_PROMPT`; these are condensed reminders.
 */
const SECTION_TOOL_DESCRIPTIONS: Record<FoundationSectionKey, string> = {
  bigThree:
    "Section 1: The Big Three — Sun, Moon, Rising at exact degree, sign, and house. ~700 words.",
  numerologicalCore:
    "Section 2: Numerological core — birth number, expression, compound, three-scholar braid, personal year. ~750 words.",
  humanDesignOS:
    "Section 3: Human Design OS — type, strategy, authority, profile, defined and open centers, channels. ~750 words.",
  innerInstrument:
    "Section 4: Vedic Antahkarana — manas, buddhi, ahamkara, chitta, dominant vs. weakest. ~600 words.",
  shadowProfile:
    "Section 5: Five named shadows — Contra-Sun, Pluto/12th, Saturn, Moon-anima, Chiron. ~700 words.",
  convergenceMap:
    "Section 6: Convergence map — where systems agree and where they diverge. ~600 words; HARD CAP 700.",
  fourPillarsStrategy:
    "Section 7: Four pillars — Daily Machine, Public Identity, Pipeline, Inner Work. EXACTLY four ~150-word paragraphs. ~600 words; HARD CAP 700.",
  forwardCalendar:
    "Section 8: Forward calendar — next 90 days anchored to the as-of date in the Calendar context block. ~550 words.",
  practiceSet:
    "Section 9: Five concrete practices — name, when, why. EXACTLY five ~100-word paragraphs. ~500 words; HARD CAP 600.",
};

const FOUNDATION_TOOL_NAME = "emit_foundation_reading";
const QUARTERLY_REFRESH_TOOL_NAME = "emit_quarterly_refresh";

/**
 * Tool definition for the full nine-section reading. Using the SDK's tool-use
 * mode means the Anthropic API enforces this schema server-side and returns
 * the model's output as an already-parsed JSON object on the `tool_use`
 * block's `input` field. This eliminates the entire "model emitted an
 * unescaped quote at byte 13kb and broke JSON.parse" failure mode that
 * previously cost a full retry round-trip on roughly two of every three
 * generations (see `.audit/REVIEW.md` finding #4).
 */
type SectionTool = {
  name: string;
  description: string;
  input_schema: {
    type: "object";
    properties: Record<string, { type: "string"; description: string }>;
    required: string[];
  };
};

function buildSectionTool(
  name: string,
  description: string,
  keys: readonly FoundationSectionKey[],
): SectionTool {
  const properties: Record<string, { type: "string"; description: string }> =
    {};
  for (const key of keys) {
    properties[key] = {
      type: "string",
      description: SECTION_TOOL_DESCRIPTIONS[key],
    };
  }
  return {
    name,
    description,
    input_schema: {
      type: "object",
      properties,
      required: [...keys],
    },
  };
}

function buildFoundationTool(): SectionTool {
  return buildSectionTool(
    FOUNDATION_TOOL_NAME,
    "Emit the completed nine-section Foundation Reading. Each property value must be the full prose for that section.",
    FOUNDATION_SECTION_KEYS,
  );
}

function buildQuarterlyRefreshTool(): SectionTool {
  return buildSectionTool(
    QUARTERLY_REFRESH_TOOL_NAME,
    "Emit the regenerated quarterly-refresh sections only (forwardCalendar and practiceSet). Sections 1–7 are unchanged and must not be returned.",
    QUARTERLY_REFRESH_KEYS,
  );
}

/**
 * Run a single Anthropic call in tool-use mode and return the structured
 * sections object the model emitted. Errors out (rather than returning a
 * partial result) if the API does not return a tool_use block — under
 * `tool_choice: { type: "tool", name: ... }` the API is contractually
 * required to do so, so a missing block is an upstream incident, not a
 * normal generation failure to retry through.
 *
 * `requestTimeoutMs` lets callers extend the SDK's default 10-minute
 * per-request timeout when they're willing to wait longer (e.g. the
 * offline audit script, which runs three generations in parallel on the
 * same key and so sees individual calls slow well past 10 minutes under
 * contention). Production callers leave this undefined so end-user
 * requests keep the SDK's 10-minute ceiling.
 */
async function callAnthropicWithTool(
  systemPrompt: string,
  userPrompt: string,
  tool: SectionTool,
  requestTimeoutMs?: number,
): Promise<Partial<FoundationSections>> {
  const message = await anthropic.messages.create(
    {
      model: FOUNDATION_MODEL,
      max_tokens: 16000,
      system: systemPrompt,
      tools: [tool],
      tool_choice: { type: "tool", name: tool.name },
      messages: [{ role: "user", content: userPrompt }],
    },
    requestTimeoutMs !== undefined ? { timeout: requestTimeoutMs } : undefined,
  );
  const toolUseBlock = message.content.find(
    (b) => b.type === "tool_use" && b.name === tool.name,
  );
  if (!toolUseBlock || toolUseBlock.type !== "tool_use") {
    throw new Error(
      `Anthropic returned no tool_use block for ${tool.name} (stop_reason=${message.stop_reason}); cannot proceed without structured output.`,
    );
  }
  const input = toolUseBlock.input;
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new Error(
      `Anthropic tool_use block for ${tool.name} returned non-object input (got ${input === null ? "null" : Array.isArray(input) ? "array" : typeof input}).`,
    );
  }
  const sections: Partial<FoundationSections> = {};
  for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
    if (typeof v === "string") {
      sections[k as FoundationSectionKey] = v;
    }
  }
  return sections;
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

/**
 * Optional knobs callers can pass to `generateFoundationReading`.
 *
 * `requestTimeoutMs` overrides the Anthropic SDK's default 10-minute
 * per-request timeout for both the first attempt and the retry. Intended
 * for the offline audit script, which runs multiple generations in
 * parallel on the same key and so sees individual calls slow past the
 * default ceiling. Leave undefined in production paths so end-user
 * requests keep the 10-minute SDK default.
 */
export interface FoundationGenerationOptions {
  requestTimeoutMs?: number;
}

export async function generateFoundationReading(
  inputs: FoundationInputs,
  options: FoundationGenerationOptions = {},
): Promise<FoundationGenerationResult> {
  const { requestTimeoutMs } = options;
  const userPrompt = buildFoundationUserPrompt(inputs);
  const tool = buildFoundationTool();
  const attempts: FoundationAttempt[] = [];
  let sections = await callAnthropicWithTool(
    FOUNDATION_SYSTEM_PROMPT,
    userPrompt,
    tool,
    requestTimeoutMs,
  );
  let audit = auditFoundationSections(sections);
  let retried = false;
  logAudit(audit, { phase: "first", retried });
  attempts.push({ phase: "first", audit, sections });

  if (!audit.passed) {
    logger.warn(
      { reasons: audit.reasons },
      "Foundation reading failed quality gate; retrying once with feedback",
    );
    // Tool-use eliminates the JSON-parse failure class entirely (the API
    // returns the model's tool input as an already-parsed object), so the
    // only retry shape we need is the real audit-failure one. Send the
    // audit reasons plus the verbatim text of the previous attempt's
    // sections. The retry prompt inlines every section that ALREADY
    // PASSES every audit check (length within ±35%, no forbidden phrases,
    // at least one citation) under a "VERBATIM SECTIONS" block and
    // instructs the model to copy them through byte-for-byte. Sections
    // that failed ANY check (length, forbidden, citation) are flagged
    // for rewrite with explicit guidance. This stops the model from
    // over-editing sections it wasn't asked to touch — e.g. trimming a
    // 700w bigThree to 427w just because a different section over-ran.
    const sectionsWithForbidden = new Set<FoundationSectionKey>(
      audit.forbiddenHits.map((h) => h.sectionKey),
    );
    const previousSectionsForRetry = Object.fromEntries(
      audit.sectionAudits
        .filter((s) => s.present)
        .map((s) => {
          // A section is verbatim-eligible iff it cleared every audit
          // gate: length within ±35% (`withinTolerance`), at least one
          // citation (`cited`), and no forbidden phrase (not present in
          // `audit.forbiddenHits`). Anything that failed any gate must
          // be REWRITTEN — copying it through verbatim would either
          // re-introduce the failure or silently leave it in place.
          const verbatimEligible =
            s.withinTolerance &&
            s.cited &&
            !sectionsWithForbidden.has(s.key);
          return [
            s.key,
            {
              text: sections[s.key] ?? "",
              wordCount: s.wordCount,
              verbatimEligible,
            },
          ];
        }),
    ) as FoundationPreviousSections;
    const retryPrompt = buildFoundationRetryPrompt(
      inputs,
      audit.reasons,
      previousSectionsForRetry,
    );
    sections = await callAnthropicWithTool(
      FOUNDATION_SYSTEM_PROMPT,
      retryPrompt,
      tool,
      requestTimeoutMs,
    );
    audit = auditFoundationSections(sections);
    retried = true;
    logAudit(audit, { phase: "retry", retried });
    attempts.push({ phase: "retry", audit, sections });
  }

  if (!audit.passed) {
    logger.error(
      {
        reasons: audit.reasons,
        wordCount: audit.totalWordCount,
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
  const tool = buildQuarterlyRefreshTool();
  const parsed = await callAnthropicWithTool(
    FOUNDATION_SYSTEM_PROMPT,
    userPrompt,
    tool,
  );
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
