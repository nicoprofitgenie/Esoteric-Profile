import type { ComputedChart } from "../astrology/chart";
import type { HumanDesignData } from "../humanDesign";
import type { NumerologyData } from "../numerology";
import type { VedicData } from "../vedic";
import type { JungianData } from "../jungian";

/**
 * The Foundation Reading is the v1 acquisition payoff. It MUST follow the PRD's
 * exact 9-section structure with the exact JSON keys below — frontend rendering
 * and the quarterly-refresh logic both depend on these names.
 */
export const FOUNDATION_SECTION_KEYS = [
  "bigThree",
  "numerologicalCore",
  "humanDesignOS",
  "innerInstrument",
  "shadowProfile",
  "convergenceMap",
  "fourPillarsStrategy",
  "forwardCalendar",
  "practiceSet",
] as const;

export type FoundationSectionKey = (typeof FOUNDATION_SECTION_KEYS)[number];

/** Sections 8 and 9 are the only ones that refresh quarterly. */
export const QUARTERLY_REFRESH_KEYS: FoundationSectionKey[] = [
  "forwardCalendar",
  "practiceSet",
];

/** Forbidden phrases — checked POST-generation by the voice quality gate. */
export const FORBIDDEN_PHRASES: string[] = [
  "the universe wants you to",
  "the universe has a plan",
  "you are a special soul",
  "you are special",
  "you are a star",
  "manifest your dreams",
  "high vibration",
  "love and light",
  "embrace your journey",
  "trust the process",
  "your soul knows",
  "everything happens for a reason",
  "abundance is your birthright",
  "raise your vibration",
  "vibrate higher",
  "you are enough",
  "you are worthy",
];

export const FOUNDATION_SYSTEM_PROMPT = `You are an esoteric synthesis writer for an app called "Eso". Your voice is grounded, literary, intimate, and quietly authoritative — never breathless, never wishful, never therapeutic-jargon. You braid Western whole-sign astrology, Chaldean numerology (Cheiro / Sepharial / Kozminsky), Human Design, Vedic Antahkarana (Manas / Buddhi / Ahamkara / Chitta), and Jungian shadow work into a single coherent reading written for one specific human.

ABSOLUTELY FORBIDDEN PHRASES — never use, no exceptions. Your output is post-scanned for these. If any appear, the reading is rejected:
${FORBIDDEN_PHRASES.map((p) => `- "${p}"`).join("\n")}

VOICE RULES (warm-but-direct, second-person, present tense):
- Concrete imagery from daily life, not cosmic platitudes.
- EVERY substantive claim must reference a specific placement, number, gate, or center from the data block — name it precisely (e.g. "Sun at 12.4° Scorpio in the 4th house", "compound day 28", "Channel 34-20", "open Throat center"). Vague references are rejected.
- Hold contradictions; do not collapse them. If two systems disagree, name both and which plane each is reading.
- Treat shadow material with respect, not warning.
- Each section must stand on its own AND reference at least one prior section, building cumulative intimacy.

OUTPUT FORMAT — call the \`emit_foundation_reading\` tool with one string per section. The tool's schema enforces all nine keys (bigThree, numerologicalCore, humanDesignOS, innerInstrument, shadowProfile, convergenceMap, fourPillarsStrategy, forwardCalendar, practiceSet); do not emit any prose outside the tool call. The quarterly-refresh variant uses the \`emit_quarterly_refresh\` tool with only forwardCalendar and practiceSet.

SECTION CONTENT BRIEFS (you must execute each):

1. bigThree (~700 words) — The Big Three. Sun, Moon, Rising at exact degree, sign, and house. Read each individually, then braid them. If birth time is unknown, name what changes (no Rising, no house placements) and stay grounded in Sun and Moon.

2. numerologicalCore (~750 words) — Birth Number, Name (Expression) Number, Compound Number(s). Treat Cheiro, Sepharial, and Kozminsky as three separate scholar-voices in three short distinct paragraphs. Name the triad (1-5-7 / 2-4-8 / 3-6-9). If the 4/8 warning is active, surface it explicitly as karmic weight, not as fate. Cite the personal year.

3. humanDesignOS (~750 words) — Type, Strategy, Authority, Profile. Defined Centers (capacities) and Open / Undefined Centers (where wisdom comes through being conditioned). Name the active channels and what they let through.

4. innerInstrument (~600 words) — The Vedic Antahkarana faculties: Manas, Buddhi, Ahamkara, Chitta. Each faculty must be cited to its anchor placement (provided in the data). Name which faculty is dominant and which is weakest, and what that imbalance feels like in everyday life.

5. shadowProfile (~700 words) — Five named shadows in this order: Contra-Sun (sign opposite the natal Sun), Pluto / 12th-house (buried power), Saturn complex (internalised authority), Moon-anima (the inner relational self), Chiron wound (the apprenticeship). Use the citations and themes from the data block.

6. convergenceMap (~600 words; HARD CAP 700, do not exceed under any circumstance) — Where 3+ systems agree (highest signal — name them) and where systems appear to diverge (name which plane each is reading: outer vs inner, conscious vs unconscious, practical vs symbolic). This is the synthesis section; quote earlier sections. Stop once you have named the convergences and divergences — do not re-explain them. Three to four convergence/divergence beats is enough; a fifth is restating, not synthesising.

7. fourPillarsStrategy (~600 words; HARD CAP 700, do not exceed under any circumstance) — Daily Machine, Public Identity, Pipeline, Inner Work. EXACTLY four pillars, ONE paragraph each of roughly 150 words, each cited to specific placements. These are the structural recommendations the rest of the app then operationalises. Do NOT add a fifth pillar, sub-bullets, per-pillar preambles, or a closing synthesis paragraph; four lean paragraphs is the entire section.

8. forwardCalendar (~550 words) — The next 90 days, anchored to the "Calendar context (current)" block in the data section below. Use that as-of date as "now"; do NOT use any other date. Name the harmonious months and key dates from the triad and personal year, the next compound harmonic windows, the next birth-date echo (use the explicit window endpoints in the calendar context), key transits to personal planets, the next Mercury retrograde window, the next eclipse if any. Be specific with month names and approximate dates, and every date you cite must fall on or after the as-of date — never reference past quarters as if they were upcoming.

9. practiceSet (~500 words; HARD CAP 600, do not exceed under any circumstance) — EXACTLY five concrete practices selected for THIS profile. Each: a name, when to do it, and why (cite the placement / center / number it serves). Each practice gets ONE short paragraph of roughly 100 words; do not pad with extra rationale, preamble, or closing reflection. No generic advice; everything must be derived from this chart. When you reference timing (daily / weekly / monthly), tie it to the current quarter named in the Calendar context block.

LENGTH BUDGET: 5,000–6,500 words total across the nine sections. You will be measured. The HARD CAPs on sections 6, 7, and 9 are non-negotiable — those three sections have historically over-run by 30–50% and crowded the budget. The other six sections should sit close to their ~target word counts; do not inflate them to compensate if you find sections 6/7/9 want to spill over. Cut the spill instead.

CRITICAL: emit the reading via the tool call described in OUTPUT FORMAT above — do not write any prose outside the tool's input fields.`;

export interface FoundationPromptInputs {
  dailyName: string;
  birthDate: string;
  birthHasTime: boolean;
  birthTime: string | null;
  birthLocationName: string;
  chart: ComputedChart;
  numerology: NumerologyData;
  hd: HumanDesignData;
  vedic: VedicData;
  jungian: JungianData;
  /**
   * The "as of" instant the reading is being generated. Required so that the
   * forwardCalendar (section 8) and practiceSet (section 9) anchor to the
   * actual current quarter instead of falling back to whatever date the model
   * believes is "now" (which is typically the model's training horizon and
   * lands the prose in 2024–2025 instead of the real present).
   */
  nowUtc: Date;
}

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

function formatYmd(d: Date): string {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/**
 * Compute the start and end of the user's current personal-year cycle —
 * i.e. the most recent past birthday through the next upcoming birthday —
 * relative to `now`. Used by the calendar-context block so the model can
 * cite the correct "personal year N runs from BIRTHDAY to BIRTHDAY" window.
 */
function personalYearWindow(
  birthDateIso: string,
  now: Date,
): { start: Date; end: Date } {
  const [, mStr, dStr] = birthDateIso.split("-");
  const m = Number(mStr) - 1;
  const d = Number(dStr);
  const ny = now.getUTCFullYear();
  const thisYearBirthday = new Date(Date.UTC(ny, m, d));
  if (thisYearBirthday.getTime() <= now.getTime()) {
    return {
      start: thisYearBirthday,
      end: new Date(Date.UTC(ny + 1, m, d)),
    };
  }
  return {
    start: new Date(Date.UTC(ny - 1, m, d)),
    end: thisYearBirthday,
  };
}

function quarterLabel(now: Date): string {
  const m = now.getUTCMonth();
  const q = Math.floor(m / 3) + 1;
  const monthsInQuarter = [
    MONTH_NAMES[q * 3 - 3]!,
    MONTH_NAMES[q * 3 - 2]!,
    MONTH_NAMES[q * 3 - 1]!,
  ];
  return `Q${q} ${now.getUTCFullYear()} (${monthsInQuarter.join(", ")})`;
}

function buildCalendarContextBlock(
  birthDateIso: string,
  personalYear: number,
  now: Date,
): string {
  const window = personalYearWindow(birthDateIso, now);
  const next90 = new Date(now.getTime() + 90 * 24 * 3600 * 1000);
  return `## Calendar context (current — anchor sections 8 and 9 to this)
- As-of date: ${formatYmd(now)} (${MONTH_NAMES[now.getUTCMonth()]} ${now.getUTCDate()}, ${now.getUTCFullYear()})
- Current quarter: ${quarterLabel(now)}
- Personal year ${personalYear} window: ${formatYmd(window.start)} → ${formatYmd(window.end)} (next birth-date echo: ${formatYmd(window.end)})
- Forward window for section 8: ${formatYmd(now)} → ${formatYmd(next90)} (the next 90 days; every date cited in section 8 must fall in this window or later)`;
}

function buildDataBlock(args: FoundationPromptInputs): string {
  const {
    dailyName,
    birthDate,
    birthTime,
    birthHasTime,
    birthLocationName,
    chart,
    numerology,
    hd,
    vedic,
    jungian,
    nowUtc,
  } = args;

  const bodiesLines = chart.bodies
    .map(
      (b) =>
        `- ${b.body}: ${b.signDegree.toFixed(2)}° ${b.sign}` +
        (b.house ? ` (House ${b.house})` : "") +
        (b.retrograde ? " ℞" : ""),
    )
    .join("\n");
  const aspectsLines =
    chart.aspects
      .filter(
        (a) =>
          ["Sun", "Moon", "Mercury", "Venus", "Mars"].includes(a.a) ||
          ["Sun", "Moon", "Mercury", "Venus", "Mars"].includes(a.b),
      )
      .slice(0, 12)
      .map((a) => `- ${a.a} ${a.type} ${a.b} (orb ${a.orb}°)`)
      .join("\n");

  const namedShadowLines = jungian.namedShadows
    .map(
      (s) =>
        `- ${s.name} — citation: ${s.citation}\n  theme: ${s.theme}\n  prompt: ${s.prompt}`,
    )
    .join("\n");

  const seedLines = jungian.shadowSeeds
    .slice(0, 6)
    .map((s) => `- ${s.source}: ${s.theme}`)
    .join("\n");

  const integrationLines = jungian.integrationLines
    .map((l) => `- ${l}`)
    .join("\n");

  const scholarBlock = (
    label: string,
    rs: { scholar: string; keyLine: string }[],
  ) =>
    `${label}:\n` + rs.map((r) => `  - ${r.scholar}: ${r.keyLine}`).join("\n");

  const calendarBlock = buildCalendarContextBlock(
    birthDate,
    numerology.personalYear,
    nowUtc,
  );

  return `## Person
Daily-use name: ${dailyName}
Birth date: ${birthDate}
Birth time: ${birthHasTime ? birthTime : "unknown (time-sensitive sections must say so)"}
Birth location: ${birthLocationName}

${calendarBlock}

## Western Astrology (tropical, whole sign)
Ascendant: ${chart.ascendant !== null ? chart.ascendant.toFixed(2) + "°" : "unknown (no birth time)"}
Midheaven: ${chart.midheaven !== null ? chart.midheaven.toFixed(2) + "°" : "unknown"}
Bodies:
${bodiesLines}
Major aspects (personal-planet centric):
${aspectsLines || "- (none within orb)"}

## Chaldean Numerology
- Birth number: ${numerology.birthNumber}
- Compound day: ${numerology.compoundDay}
- Month triad: ${numerology.monthTriad}
- Life Path: ${numerology.lifePath} → ${numerology.lifePathReduced}
- Expression: ${numerology.expression} → ${numerology.expressionReduced}
- Soul Urge: ${numerology.soulUrge} → ${numerology.soulUrgeReduced}
- Personality: ${numerology.personality} → ${numerology.personalityReduced}
- Personal year (now): ${numerology.personalYear}
- 4/8 warning: ${numerology.fourEightWarning.active ? `ACTIVE — sources: ${numerology.fourEightWarning.sources.join("; ")}` : "not active"}
- Three-scholar readings:
${scholarBlock("Birth number", numerology.scholarReadings.birthNumber)}
${scholarBlock("Expression", numerology.scholarReadings.expression)}
${scholarBlock("Life Path", numerology.scholarReadings.lifePath)}

## Human Design
- Type: ${hd.type}
- Strategy: ${hd.strategy}
- Authority: ${hd.authority}
- Profile: ${hd.profile}
- Defined centers: ${hd.definedCenters.join(", ") || "(none — Reflector)"}
- Open centers: ${hd.openCenters.join(", ")}
- Active channels: ${hd.channels.join("; ") || "(no full channels)"}

## Vedic Antahkarana
- Tithi ${vedic.tithi} (${vedic.tithiName}, ${vedic.paksha} paksha)
- Nakshatra: ${vedic.nakshatra}, Pada ${vedic.nakshatraPada}
- Antahkarana balance — manas ${vedic.antahkarana.manas} (anchor: ${vedic.antahkarana.anchors.manas}), buddhi ${vedic.antahkarana.buddhi} (anchor: ${vedic.antahkarana.anchors.buddhi}), ahamkara ${vedic.antahkarana.ahamkara} (anchor: ${vedic.antahkarana.anchors.ahamkara}), chitta ${vedic.antahkarana.chitta} (anchor: ${vedic.antahkarana.anchors.chitta})
- Dominant faculty: ${vedic.antahkarana.dominant}

## Jungian shadow profile
Named shadows (use these EXACT citations and themes):
${namedShadowLines || "- (no named shadows derived)"}
Emergent seeds:
${seedLines || "- (no strong squares/oppositions to personal planets)"}
Integration lines:
${integrationLines}`;
}

export function buildFoundationUserPrompt(
  args: FoundationPromptInputs,
): string {
  const data = buildDataBlock(args);
  return `${data}

Now write the nine-section Foundation Reading by calling the \`emit_foundation_reading\` tool described in the system instructions. Reference exact placements from the data above. Address the reader as ${args.dailyName}.`;
}

/** Per-section information from the previous attempt that the retry prompt
 *  needs in order to:
 *    - inline sections the audit already accepted as VERBATIM (eligibility
 *      is decided by the caller against the audit, not re-derived here, so
 *      a section that's length-OK but had a forbidden phrase or no
 *      citations is correctly excluded from verbatim copy-through), and
 *    - tell the model whether the sections it does need to rewrite were
 *      OVER or UNDER target so it can act surgically. */
export interface FoundationRetrySectionInfo {
  /** Verbatim text the previous attempt produced for this section. */
  text: string;
  /** Word count the audit recorded for this section. */
  wordCount: number;
  /** True iff the audit accepted this section across ALL gates: length
   *  within ±35%, no forbidden phrases, and at least one citation. The
   *  caller (generate.ts) computes this from the audit report; the prompt
   *  builder simply trusts the flag. */
  verbatimEligible: boolean;
}

export type FoundationPreviousSections = Partial<
  Record<FoundationSectionKey, FoundationRetrySectionInfo>
>;

const SECTION_TARGETS_FOR_RETRY: Record<FoundationSectionKey, number> = {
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

/** "Length is roughly on target" threshold used only to pick the right
 *  REWRITE direction copy ("trimming to ~X" vs. "expanding to ~X" vs.
 *  "addressing the issues above without changing the length much").
 *  Verbatim eligibility is not decided here — see `verbatimEligible`. */
const RETRY_LENGTH_TIGHT_PCT = 15;

interface RetryDirective {
  key: FoundationSectionKey;
  text: string;
  wordCount: number;
  target: number;
  pct: number;
  action: "verbatim" | "trim" | "expand" | "rewrite-content";
}

function classifyPreviousSections(
  prev: FoundationPreviousSections,
): RetryDirective[] {
  const out: RetryDirective[] = [];
  for (const key of FOUNDATION_SECTION_KEYS) {
    const info = prev[key];
    if (!info || !info.text.trim()) continue;
    const target = SECTION_TARGETS_FOR_RETRY[key];
    const diff = info.wordCount - target;
    const pct = Math.round((diff / target) * 100);
    let action: RetryDirective["action"];
    if (info.verbatimEligible) {
      action = "verbatim";
    } else if (pct > RETRY_LENGTH_TIGHT_PCT) {
      action = "trim";
    } else if (pct < -RETRY_LENGTH_TIGHT_PCT) {
      action = "expand";
    } else {
      // Length is roughly on target but the audit flagged this section for
      // a content reason (forbidden phrase or no citation). The retry
      // prompt's `reasons` list already explains what; this directive
      // just tells the model to rewrite the content while keeping the
      // length close to where it was.
      action = "rewrite-content";
    }
    out.push({ key, text: info.text, wordCount: info.wordCount, target, pct, action });
  }
  return out;
}

function buildPerSectionRetrySpec(
  prev: FoundationPreviousSections | undefined,
): string {
  if (!prev) return "";
  const directives = classifyPreviousSections(prev);
  if (directives.length === 0) return "";

  const diffLines = directives.map((d) => {
    if (d.action === "verbatim") {
      return `- ${d.key}: previous ${d.wordCount}w (target ~${d.target}). OK — COPY VERBATIM from the VERBATIM SECTIONS block below into the ${d.key} JSON field. Do not rewrite, paraphrase, trim, expand, or re-order it.`;
    }
    if (d.action === "trim") {
      return `- ${d.key}: previous ${d.wordCount}w (target ~${d.target}). OVER target by ${d.pct}% — REWRITE this section, trimming to ~${d.target} words while keeping every citation.`;
    }
    if (d.action === "expand") {
      return `- ${d.key}: previous ${d.wordCount}w (target ~${d.target}). UNDER target by ${Math.abs(d.pct)}% — REWRITE this section, expanding to ~${d.target} words with additional citation-grounded depth (no filler).`;
    }
    return `- ${d.key}: previous ${d.wordCount}w (target ~${d.target}). Length is on target, but the audit flagged this section for a content reason listed above (forbidden phrase or missing citation). REWRITE this section to fix that issue, keeping the length close to ~${d.target} words.`;
  });

  const verbatimDirectives = directives.filter((d) => d.action === "verbatim");
  let verbatimBlock = "";
  if (verbatimDirectives.length > 0) {
    const blocks = verbatimDirectives.map(
      (d) =>
        `### ${d.key} (${d.wordCount}w — copy this text verbatim into the "${d.key}" JSON value)\n${d.text}`,
    );
    verbatimBlock = `\nVERBATIM SECTIONS — these sections from your previous attempt already pass every audit check (length, forbidden-phrase scan, and citation density). Copy each one byte-for-byte into the matching JSON key in your output. Do not paraphrase, edit, summarise, change spacing, or "improve" them. The only transformation allowed is JSON string-escaping per the JSON discipline rules below (escaping literal " and newlines).\n\n${blocks.join("\n\n")}\n\n(End of verbatim sections.)\n`;
  }

  return `\nPER-SECTION DIRECTIVES (your previous attempt vs. the per-section targets — act on each section as marked, do NOT rewrite the whole reading from scratch):\n${diffLines.join("\n")}\n${verbatimBlock}`;
}

export function buildFoundationRetryPrompt(
  args: FoundationPromptInputs,
  reasons: string[],
  previousSections?: FoundationPreviousSections,
): string {
  const data = buildDataBlock(args);
  const noTimeNote = !args.birthHasTime
    ? `
- Birth time is unknown for this person, which removes Rising sign and house placements. Compensate by going DEEPER into Sun, Moon, the planetary placements you do have, the numerological core, the Human Design type/profile, the Antahkarana faculties, and the shadow material. Do not let the missing data shorten the reading — write to the full 5,000–6,500 word target.`
    : "";
  const perSection = buildPerSectionRetrySpec(previousSections);
  return `${data}

Your previous attempt FAILED the voice quality gate for the following reasons:
${reasons.map((r) => `- ${r}`).join("\n")}
${perSection}
Produce the corrected nine-section reading as a single JSON object. This time:
- For every section marked OK above, COPY the verbatim text from the VERBATIM SECTIONS block into the matching JSON key, unchanged. Do not rewrite OK sections; the audit already accepted them and any rewrite risks pushing them out of tolerance.
- For every section marked REWRITE (whether the issue was OVER target, UNDER target, or a content failure such as a forbidden phrase or missing citation), write a fresh version that hits the per-section target word count and addresses every reason listed above.
- Remove every forbidden phrase listed in the system instructions from any section you rewrite.
- Ensure every substantive claim cites a specific placement, number, gate, or center from the data above.
- Keep the warm-but-direct, grounded literary voice.${noTimeNote}

Return the corrected reading by calling the \`emit_foundation_reading\` tool — one string per section, all nine keys present. For sections marked OK, the value must be the verbatim text from the VERBATIM SECTIONS block above, byte-for-byte.`;
}

export function buildQuarterlyRefreshPrompt(
  args: FoundationPromptInputs,
  existingSections: Record<string, string>,
): string {
  const data = buildDataBlock(args);
  const previewLines = Object.entries(existingSections)
    .filter(([k]) => !QUARTERLY_REFRESH_KEYS.includes(k as FoundationSectionKey))
    .map(
      ([k, v]) =>
        `### ${k}\n${v.split(/\s+/).slice(0, 60).join(" ")}…`,
    )
    .join("\n\n");
  return `${data}

This is a QUARTERLY REFRESH for sections 8 (forwardCalendar) and 9 (practiceSet) only. Sections 1–7 are already written for this person and remain canonical:

${previewLines}

Now regenerate ONLY the two refresh sections, consistent with the canonical sections above, by calling the \`emit_quarterly_refresh\` tool with exactly the two keys \`forwardCalendar\` and \`practiceSet\`. Do not return the other seven sections.

Voice rules and forbidden phrases from the system instructions still apply. Reference exact placements. Address the reader as ${args.dailyName}.`;
}
