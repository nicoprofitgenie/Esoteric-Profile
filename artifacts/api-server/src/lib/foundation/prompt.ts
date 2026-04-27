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

OUTPUT FORMAT — STRICT JSON ONLY (no markdown fences, no commentary). Schema:
{
  "bigThree": "...",
  "numerologicalCore": "...",
  "humanDesignOS": "...",
  "innerInstrument": "...",
  "shadowProfile": "...",
  "convergenceMap": "...",
  "fourPillarsStrategy": "...",
  "forwardCalendar": "...",
  "practiceSet": "..."
}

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

CRITICAL: A single JSON object. No prose before or after. No code fences.

JSON STRING DISCIPLINE: Every section value is one JSON string. Inside that string, escape every literal double-quote as \\" and every newline as \\n. A raw unescaped " or raw line break inside a value will break parsing and the reading will be rejected. Em-dashes, smart quotes, parentheses, and Unicode characters are fine and need no escaping.`;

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

Now write the nine-section Foundation Reading as JSON per the system instructions. Reference exact placements from the data above. Address the reader as ${args.dailyName}.`;
}

/** Per-section word counts from the previous attempt — used by the retry
 *  prompt to give the model a surgical, section-by-section diff so it can
 *  trim or expand the right places instead of rewriting from scratch and
 *  over-correcting (e.g. trimming a 7,000-word draft all the way down to
 *  4,000 words). */
export type FoundationSectionWordCounts = Partial<
  Record<FoundationSectionKey, number>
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

function buildPerSectionTrimGuidance(
  prev: FoundationSectionWordCounts | undefined,
): string {
  if (!prev) return "";
  const lines: string[] = [];
  for (const key of FOUNDATION_SECTION_KEYS) {
    const count = prev[key];
    if (typeof count !== "number") continue;
    const target = SECTION_TARGETS_FOR_RETRY[key];
    const diff = count - target;
    const pct = Math.round((diff / target) * 100);
    const direction =
      Math.abs(pct) <= 15
        ? "OK — keep at roughly this length"
        : pct > 0
          ? `OVER target by ${pct}% — trim to ~${target} words`
          : `UNDER target by ${Math.abs(pct)}% — expand to ~${target} words`;
    lines.push(`- ${key}: previous ${count}w (target ~${target}). ${direction}.`);
  }
  if (lines.length === 0) return "";
  return `\nPER-SECTION WORD COUNT DIFF (your previous attempt vs. the per-section targets — adjust each section as marked rather than rewriting the whole reading from scratch; do NOT collapse a 700-word section to 400 just because the total was over):\n${lines.join("\n")}\n`;
}

export function buildFoundationRetryPrompt(
  args: FoundationPromptInputs,
  reasons: string[],
  previousSectionWordCounts?: FoundationSectionWordCounts,
): string {
  const data = buildDataBlock(args);
  const noTimeNote = !args.birthHasTime
    ? `
- Birth time is unknown for this person, which removes Rising sign and house placements. Compensate by going DEEPER into Sun, Moon, the planetary placements you do have, the numerological core, the Human Design type/profile, the Antahkarana faculties, and the shadow material. Do not let the missing data shorten the reading — write to the full 5,000–6,500 word target.`
    : "";
  const perSection = buildPerSectionTrimGuidance(previousSectionWordCounts);
  return `${data}

Your previous attempt FAILED the voice quality gate for the following reasons:
${reasons.map((r) => `- ${r}`).join("\n")}
${perSection}
Rewrite the entire nine-section reading. This time:
- Remove every forbidden phrase listed in the system instructions.
- Ensure every substantive claim cites a specific placement, number, gate, or center from the data above.
- Keep the warm-but-direct, grounded literary voice.
- Respect the per-section word counts above. If a section was OK, keep it at roughly the same length and same density of citations; do not slash it. Make your edits where the diff actually flagged a problem.${noTimeNote}

JSON DISCIPLINE (the parser is strict):
- Output a single JSON object with exactly the nine schema keys, nothing else — no preamble, no postscript, no code fences.
- Inside every section value, escape every literal double-quote as \\" and every newline as \\n. Em-dashes, smart quotes, and parentheses are fine; raw unescaped " or raw line breaks inside a value will break parsing and the reading will be rejected.

Return strict JSON only.`;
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

Now regenerate ONLY the two refresh sections, consistent with the canonical sections above. Output strict JSON with exactly these two keys:
{
  "forwardCalendar": "...",
  "practiceSet": "..."
}

Voice rules and forbidden phrases from the system instructions still apply. Reference exact placements. Address the reader as ${args.dailyName}.`;
}
