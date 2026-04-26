import {
  FOUNDATION_SECTION_KEYS,
  FORBIDDEN_PHRASES,
  type FoundationSectionKey,
} from "./prompt";

export const FOUNDATION_MIN_WORDS = 5000;
export const FOUNDATION_MAX_WORDS = 6500;

export type FoundationSections = Record<FoundationSectionKey, string>;

export interface ForbiddenHit {
  phrase: string;
  sectionKey: FoundationSectionKey;
  excerpt: string;
}

export interface SectionAudit {
  key: FoundationSectionKey;
  wordCount: number;
  cited: boolean;
  forbiddenHits: ForbiddenHit[];
}

export interface FoundationAuditReport {
  passed: boolean;
  totalWordCount: number;
  wordCountReason: string | null;
  forbiddenHits: ForbiddenHit[];
  uncitedSectionKeys: FoundationSectionKey[];
  sections: SectionAudit[];
  reasons: string[];
}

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

export function countSectionWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

export function totalWordCount(sections: FoundationSections): number {
  return FOUNDATION_SECTION_KEYS.reduce(
    (acc, key) => acc + countSectionWords(sections[key] ?? ""),
    0,
  );
}

function findForbiddenHits(
  key: FoundationSectionKey,
  text: string,
): ForbiddenHit[] {
  const hits: ForbiddenHit[] = [];
  const lower = text.toLowerCase();
  for (const phrase of FORBIDDEN_PHRASES) {
    let from = 0;
    while (true) {
      const idx = lower.indexOf(phrase, from);
      if (idx === -1) break;
      const start = Math.max(0, idx - 30);
      const end = Math.min(text.length, idx + phrase.length + 30);
      hits.push({
        phrase,
        sectionKey: key,
        excerpt: text.slice(start, end).replace(/\s+/g, " ").trim(),
      });
      from = idx + phrase.length;
    }
  }
  return hits;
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

/**
 * Pure auditor for a Foundation Reading. Used both by the in-line voice gate
 * during generation (`generate.ts`) and by the standalone CLI
 * (`scripts/audit-foundation.ts`) so the rules cannot drift between the two.
 */
export function auditFoundationReading(
  sections: FoundationSections,
): FoundationAuditReport {
  const sectionAudits: SectionAudit[] = [];
  const allHits: ForbiddenHit[] = [];
  const uncited: FoundationSectionKey[] = [];

  for (const key of FOUNDATION_SECTION_KEYS) {
    const text = sections[key] ?? "";
    const wc = countSectionWords(text);
    const hits = findForbiddenHits(key, text);
    const cited = CITATION_PATTERNS.some((re) => re.test(text));
    if (!cited) uncited.push(key);
    allHits.push(...hits);
    sectionAudits.push({
      key,
      wordCount: wc,
      cited,
      forbiddenHits: hits,
    });
  }

  const total = sectionAudits.reduce((acc, s) => acc + s.wordCount, 0);
  const wcReason = wordCountReason(total);
  const passed = allHits.length === 0 && uncited.length === 0 && !wcReason;

  const reasons: string[] = [];
  if (allHits.length > 0) {
    reasons.push(
      `Forbidden phrases found: ${allHits
        .map((h) => `"${h.phrase}" in ${h.sectionKey}`)
        .join("; ")}`,
    );
  }
  if (uncited.length > 0) {
    reasons.push(
      `Sections without any specific placement / number / gate citation: ${uncited.join(", ")}`,
    );
  }
  if (wcReason) reasons.push(wcReason);

  return {
    passed,
    totalWordCount: total,
    wordCountReason: wcReason,
    forbiddenHits: allHits,
    uncitedSectionKeys: uncited,
    sections: sectionAudits,
    reasons,
  };
}

export function formatAuditReport(report: FoundationAuditReport): string {
  const lines: string[] = [];
  lines.push(
    `Foundation Reading audit — ${report.passed ? "PASS" : "FAIL"} (${report.totalWordCount} words; envelope ${FOUNDATION_MIN_WORDS}–${FOUNDATION_MAX_WORDS})`,
  );
  lines.push("");
  lines.push("Per-section breakdown:");
  for (const s of report.sections) {
    const flag = s.cited ? "✓" : "✗ uncited";
    const fb =
      s.forbiddenHits.length > 0
        ? ` ✗ forbidden: ${s.forbiddenHits.map((h) => `"${h.phrase}"`).join(", ")}`
        : "";
    lines.push(`  - ${s.key.padEnd(22)} ${String(s.wordCount).padStart(5)}w  ${flag}${fb}`);
  }
  if (report.forbiddenHits.length > 0) {
    lines.push("");
    lines.push("Forbidden-phrase excerpts:");
    for (const h of report.forbiddenHits) {
      lines.push(`  - [${h.sectionKey}] "${h.phrase}" → …${h.excerpt}…`);
    }
  }
  if (report.wordCountReason) {
    lines.push("");
    lines.push(`Word-count issue: ${report.wordCountReason}`);
  }
  return lines.join("\n");
}
