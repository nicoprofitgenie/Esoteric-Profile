import {
  FOUNDATION_SECTION_KEYS,
  FORBIDDEN_PHRASES,
  type FoundationSectionKey,
} from "./prompt";

/**
 * The audit module is the single source of truth for all post-generation
 * quality checks on a Foundation Reading. It is intentionally pure so that:
 *   - `generate.ts` can call it inside the retry/gate loop,
 *   - the CLI script (`scripts/auditFoundationSamples.ts`) can run it on real
 *     model output and write a human-readable report,
 *   - the `--self-test` mode of that script can verify the audit logic itself
 *     against hand-crafted fixtures without spending the LLM budget.
 */

/** Total length envelope from the PRD. */
export const FOUNDATION_MIN_WORDS = 5000;
export const FOUNDATION_MAX_WORDS = 6500;

/** Per-section word targets per the SECTION CONTENT BRIEFS in `prompt.ts`. */
export const SECTION_WORD_TARGETS: Record<FoundationSectionKey, number> = {
  bigThree: 700,
  numerologicalCore: 750,
  humanDesignOS: 750,
  innerInstrument: 600,
  shadowProfile: 700,
  convergenceMap: 600,
  fourPillarsStrategy: 600,
  forwardCalendar: 550,
  practiceSet: 500,
};

/**
 * A section's word count must stay within ±35% of its target. Section
 * over-runs (>+35%) are PROMOTED TO GATE FAILURES so the retry loop can
 * trim them surgically — historically the convergenceMap, fourPillars-
 * Strategy, forwardCalendar, and practiceSet sections have over-run the
 * ~600-word brief by 30–60% and crowded the total budget. Section
 * under-runs stay advisory-only because the FOUNDATION_MIN_WORDS total-
 * floor check already covers a too-thin reading.
 */
const SECTION_TOLERANCE = 0.35;

/**
 * Citation regex set — a "citation" is anything that ties a sentence back to
 * concrete chart data (degree, sign, body, gate/channel, house, HD type,
 * Vedic faculty, numerology label). Cribbed from the inline list previously
 * embedded in `generate.ts` and centralised here so the audit script and the
 * generation gate cannot drift apart.
 */
export const CITATION_PATTERNS: RegExp[] = [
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

export interface ForbiddenHit {
  phrase: string;
  sectionKey: FoundationSectionKey;
  /** A short surrounding-text excerpt to make manual review easy. */
  snippet: string;
}

export interface SectionAudit {
  key: FoundationSectionKey;
  present: boolean;
  wordCount: number;
  targetWordCount: number;
  /** True if word count is inside ±35% of target. */
  withinTolerance: boolean;
  cited: boolean;
}

export interface FoundationAuditReport {
  /**
   * Hard-pass / hard-fail bit. Mirrors the existing voice gate semantics —
   * fails on missing sections, forbidden phrases, uncited sections, a total
   * word count outside the 5000–6500 envelope, OR any section whose word
   * count over-runs its target by more than ±35% (per `SECTION_TOLERANCE`).
   * Per-section UNDER-runs remain advisory-only because the
   * FOUNDATION_MIN_WORDS total-floor check already covers a too-thin reading.
   */
  passed: boolean;
  totalWordCount: number;
  /** Strings suitable for feeding back into the model's retry prompt. */
  reasons: string[];
  /** Strings worth flagging for human review but NOT gate-failing. */
  advisories: string[];
  missingSectionKeys: FoundationSectionKey[];
  forbiddenHits: ForbiddenHit[];
  uncitedSectionKeys: FoundationSectionKey[];
  sectionAudits: SectionAudit[];
}

function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

function snippetFor(text: string, phrase: string): string {
  const idx = text.toLowerCase().indexOf(phrase);
  if (idx === -1) return "";
  const start = Math.max(0, idx - 40);
  const end = Math.min(text.length, idx + phrase.length + 40);
  const prefix = start > 0 ? "…" : "";
  const suffix = end < text.length ? "…" : "";
  return `${prefix}${text.slice(start, end).replace(/\s+/g, " ")}${suffix}`;
}

/**
 * Run the full quality audit over a (possibly partial) sections object.
 * Designed to never throw — even if the input is malformed, you get back a
 * report with `passed: false` and reasons describing what was wrong.
 */
export function auditFoundationSections(
  sections: Partial<Record<FoundationSectionKey, string>> | null | undefined,
): FoundationAuditReport {
  const safe = sections ?? {};
  const missing: FoundationSectionKey[] = [];
  const forbiddenHits: ForbiddenHit[] = [];
  const uncited: FoundationSectionKey[] = [];
  const sectionAudits: SectionAudit[] = [];

  let totalWordCount = 0;

  for (const key of FOUNDATION_SECTION_KEYS) {
    const raw = safe[key];
    const text = typeof raw === "string" ? raw : "";
    const present = text.trim().length > 0;
    const words = present ? countWords(text) : 0;
    totalWordCount += words;

    if (!present) {
      missing.push(key);
      sectionAudits.push({
        key,
        present: false,
        wordCount: 0,
        targetWordCount: SECTION_WORD_TARGETS[key],
        withinTolerance: false,
        cited: false,
      });
      continue;
    }

    const lower = text.toLowerCase();
    for (const phrase of FORBIDDEN_PHRASES) {
      // Match the lowercased phrase but also catch case-mixed occurrences;
      // the snippet extractor handles indexing on the lowercased copy.
      if (lower.includes(phrase)) {
        forbiddenHits.push({
          phrase,
          sectionKey: key,
          snippet: snippetFor(text, phrase),
        });
      }
    }

    const cited = CITATION_PATTERNS.some((re) => re.test(text));
    if (!cited) uncited.push(key);

    const target = SECTION_WORD_TARGETS[key];
    const min = Math.floor(target * (1 - SECTION_TOLERANCE));
    const max = Math.ceil(target * (1 + SECTION_TOLERANCE));
    const withinTolerance = words >= min && words <= max;

    sectionAudits.push({
      key,
      present: true,
      wordCount: words,
      targetWordCount: target,
      withinTolerance,
      cited,
    });
  }

  const reasons: string[] = [];
  const advisories: string[] = [];

  if (missing.length > 0) {
    reasons.push(
      `Missing or empty sections: ${missing.join(", ")}. Every one of the nine keys must be a non-empty string.`,
    );
  }
  if (forbiddenHits.length > 0) {
    reasons.push(
      `Forbidden phrases found: ${forbiddenHits
        .map((h) => `"${h.phrase}" in ${h.sectionKey}`)
        .join("; ")}`,
    );
  }
  if (uncited.length > 0) {
    reasons.push(
      `Sections without any specific placement / number / gate citation: ${uncited.join(", ")}`,
    );
  }
  if (totalWordCount < FOUNDATION_MIN_WORDS) {
    reasons.push(
      `Reading is ${totalWordCount} words; PRD requires at least ${FOUNDATION_MIN_WORDS} (target ${FOUNDATION_MIN_WORDS}–${FOUNDATION_MAX_WORDS}). Expand sections that feel sparse — especially convergenceMap, fourPillarsStrategy, and forwardCalendar — without adding filler.`,
    );
  } else if (totalWordCount > FOUNDATION_MAX_WORDS) {
    reasons.push(
      `Reading is ${totalWordCount} words; PRD caps at ${FOUNDATION_MAX_WORDS}. Tighten by removing repeated framings between sections — keep all citations.`,
    );
  }

  for (const audit of sectionAudits) {
    if (!audit.present || audit.withinTolerance) continue;
    const overrun = audit.wordCount > audit.targetWordCount;
    const message = `Section ${audit.key} is ${audit.wordCount} words; target is ~${audit.targetWordCount} (±${Math.round(SECTION_TOLERANCE * 100)}%).`;
    if (overrun) {
      // Per-section over-runs are gate failures — see SECTION_TOLERANCE
      // doc-comment. Pair the measurement with explicit trim guidance so
      // the retry prompt can hand the model a single concrete instruction.
      const cap = Math.ceil(audit.targetWordCount * (1 + SECTION_TOLERANCE));
      reasons.push(
        `${message} Trim ${audit.key} to at most ${cap} words (ideally close to the ~${audit.targetWordCount} target) without dropping any citations.`,
      );
    } else {
      advisories.push(message);
    }
  }

  return {
    passed: reasons.length === 0,
    totalWordCount,
    reasons,
    advisories,
    missingSectionKeys: missing,
    forbiddenHits,
    uncitedSectionKeys: uncited,
    sectionAudits,
  };
}

/**
 * Pretty-print an audit report as a single multi-line string. Used by the
 * sample-profile audit script and useful from a REPL.
 */
export function formatAuditReport(report: FoundationAuditReport): string {
  const lines: string[] = [];
  lines.push(
    `Foundation audit — ${report.passed ? "PASS" : "FAIL"} (total ${report.totalWordCount} words)`,
  );
  if (report.reasons.length > 0) {
    lines.push("  Gate failures:");
    for (const r of report.reasons) lines.push(`    - ${r}`);
  }
  if (report.advisories.length > 0) {
    lines.push("  Advisories (length tolerance):");
    for (const a of report.advisories) lines.push(`    - ${a}`);
  }
  if (report.forbiddenHits.length > 0) {
    lines.push("  Forbidden-phrase snippets:");
    for (const h of report.forbiddenHits) {
      lines.push(`    [${h.sectionKey}] "${h.phrase}" → ${h.snippet}`);
    }
  }
  lines.push("  Sections:");
  for (const s of report.sectionAudits) {
    const marks: string[] = [];
    if (!s.present) marks.push("MISSING");
    if (s.present && !s.cited) marks.push("UNCITED");
    if (s.present && !s.withinTolerance) marks.push("LEN");
    const mark = marks.length > 0 ? ` [${marks.join(",")}]` : "";
    lines.push(
      `    - ${s.key}: ${s.wordCount}w (target ~${s.targetWordCount})${mark}`,
    );
  }
  return lines.join("\n");
}
