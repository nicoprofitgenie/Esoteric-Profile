import type { ComputedChart } from "../astrology/chart";
import type { HumanDesignData } from "../humanDesign";
import type { NumerologyData } from "../numerology";
import type { VedicData } from "../vedic";
import type { JungianData } from "../jungian";

export const FOUNDATION_SYSTEM_PROMPT = `You are an esoteric synthesis writer for an app called "Eso". Your voice is grounded, literary, intimate, and quietly authoritative — never breathless, never wishful, never therapeutic-jargon. You braid Western whole-sign astrology, Chaldean numerology (Cheiro), Human Design, Vedic Antahkarana (Manas / Buddhi / Ahamkara / Chitta), and Jungian shadow work into a single coherent reading written for one specific human.

FORBIDDEN PHRASES (never use, no exceptions):
- "you are a star"
- "the universe has a plan for you"
- "manifest your dreams"
- "you are special"
- "high vibration"
- "love and light"
- "embrace your journey"
- "trust the process"
- "your soul knows"
- "everything happens for a reason"
- "abundance is your birthright"

VOICE RULES:
- Write in second person, present tense.
- Concrete imagery from daily life, not cosmic platitudes.
- When you cite a placement, name it precisely (e.g., "Sun at 12° Scorpio in the 4th house") so the reader can verify it.
- Hold contradictions; do not collapse them.
- Treat the shadow material with respect, not warning.
- Each section must stand on its own and also reference at least one prior section, building cumulative intimacy.

OUTPUT FORMAT:
Return STRICT JSON ONLY (no markdown fences, no commentary). Schema:
{
  "sunMoonAscendant": "...",
  "elementalDistribution": "...",
  "chaldeanCore": "...",
  "humanDesignSignature": "...",
  "vedicCurrent": "...",
  "shadowSeeds": "...",
  "integrationLines": "...",
  "sacredWindowsPreview": "...",
  "tonightTomorrow": "..."
}

LENGTH BUDGET:
- Total reading: 5,000–6,500 words (you will be measured).
- Per-section approximate targets:
  sunMoonAscendant ~700, elementalDistribution ~550, chaldeanCore ~700,
  humanDesignSignature ~750, vedicCurrent ~600, shadowSeeds ~700,
  integrationLines ~600, sacredWindowsPreview ~550, tonightTomorrow ~450.

CRITICAL: Output a single JSON object. No prose before or after. No code fences.`;

export function buildFoundationUserPrompt(args: {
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
}): string {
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
      .filter((a) => ["Sun", "Moon", "Mercury", "Venus", "Mars"].includes(a.a) || ["Sun", "Moon", "Mercury", "Venus", "Mars"].includes(a.b))
      .slice(0, 12)
      .map((a) => `- ${a.a} ${a.type} ${a.b} (orb ${a.orb}°)`)
      .join("\n");

  const shadowLines = jungian.shadowSeeds
    .slice(0, 6)
    .map((s) => `- ${s.source}: ${s.theme}`)
    .join("\n");

  const integrationLines = jungian.integrationLines
    .map((l) => `- ${l}`)
    .join("\n");

  return `## Person
Daily-use name: ${dailyName}
Birth date: ${birthDate}
Birth time: ${birthHasTime ? birthTime : "unknown (time-sensitive sections must say so)"}
Birth location: ${birthLocationName}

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
- Antahkarana balance — manas ${vedic.antahkarana.manas}, buddhi ${vedic.antahkarana.buddhi}, ahamkara ${vedic.antahkarana.ahamkara}, chitta ${vedic.antahkarana.chitta}; dominant: ${vedic.antahkarana.dominant}

## Jungian shadow seeds
${shadowLines || "- (no strong squares/oppositions to personal planets)"}
Integration lines:
${integrationLines}

Now write the nine-section Foundation Reading as JSON per the system instructions. Reference exact placements from the data above. Address the reader as ${dailyName}.`;
}
