/**
 * Jungian shadow profile.
 *
 * The PRD requires five specific named shadows in the Foundation Reading:
 *  1. Contra-Sun shadow — the sign opposite natal Sun (rejected mode of being)
 *  2. Pluto / 12th-house shadow — buried power and unconscious motivation
 *  3. Saturn complex — internalised authority / inadequacy
 *  4. Moon-anima — the inner relational self / the partner one keeps drawing
 *  5. Chiron wound — the place that keeps re-opening so it can be apprenticed
 *
 * Plus emergent shadow seeds from hard aspects to personal planets and from
 * open HD centers, and integration lines (practical bridge actions).
 */

import type { ComputedChart } from "./astrology/chart";
import type { HumanDesignData } from "./humanDesign";

const SIGN_RULER: Record<string, string> = {
  Aries: "Mars",
  Taurus: "Venus",
  Gemini: "Mercury",
  Cancer: "Moon",
  Leo: "Sun",
  Virgo: "Mercury",
  Libra: "Venus",
  Scorpio: "Pluto",
  Sagittarius: "Jupiter",
  Capricorn: "Saturn",
  Aquarius: "Uranus",
  Pisces: "Neptune",
};

const OPPOSITE_SIGN: Record<string, string> = {
  Aries: "Libra",
  Taurus: "Scorpio",
  Gemini: "Sagittarius",
  Cancer: "Capricorn",
  Leo: "Aquarius",
  Virgo: "Pisces",
  Libra: "Aries",
  Scorpio: "Taurus",
  Sagittarius: "Gemini",
  Capricorn: "Cancer",
  Aquarius: "Leo",
  Pisces: "Virgo",
};

const OPPOSITE_THEME: Record<string, string> = {
  Aries: "the cooperative self that compromises rather than initiates",
  Taurus: "the ascetic / transformer who refuses to hold what comforts",
  Gemini: "the convicted believer who wants one truth instead of many",
  Cancer: "the hardened authority that will not be soft in public",
  Leo: "the detached visionary who refuses centre stage",
  Virgo: "the surrendered mystic who refuses to fix or refine",
  Libra: "the unilateral self that will act without consultation",
  Scorpio: "the unattached pleasure-seeker who lets things stay on the surface",
  Sagittarius: "the curious specialist who collects facts instead of meaning",
  Capricorn: "the unguarded child who wants to be held instead of held responsible",
  Aquarius: "the loyal traditionalist who stays inside the room",
  Pisces: "the analytical observer who measures rather than merges",
};

export interface NamedShadow {
  name:
    | "Contra-Sun"
    | "Pluto / 12th-house"
    | "Saturn complex"
    | "Moon-anima"
    | "Chiron wound";
  citation: string;
  theme: string;
  prompt: string;
}

const SQUARE_THEMES: Record<string, string> = {
  "Sun-Saturn": "Authority and self-worth tension",
  "Moon-Saturn": "Inner safety vs. duty",
  "Sun-Pluto": "Power and visibility",
  "Moon-Pluto": "Emotional intensity and control",
  "Mercury-Saturn": "Voice and self-doubt",
  "Venus-Pluto": "Worth, attachment, jealousy",
  "Mars-Saturn": "Initiative blocked by limitation",
  "Mars-Pluto": "Force and survival",
  "Sun-Neptune": "Identity dissolution",
  "Moon-Neptune": "Boundary blur, idealization",
};

const OPEN_CENTER_THEMES: Record<string, string> = {
  Head: "Mental pressure to answer questions that aren't yours",
  Ajna: "Pretending to be certain when you are still tasting the question",
  Throat: "Speaking to be heard rather than from invitation",
  G: "Searching outside for direction and identity",
  Ego: "Proving worth instead of resting in it",
  Sacral: "Saying yes from the wrong center; collapse from over-giving",
  Spleen: "Holding onto what is no longer healthy",
  "Solar Plexus": "Avoiding emotional truth to stay 'fine'",
  Root: "Manufactured urgency",
};

export interface ShadowSeed {
  source: string;
  theme: string;
  prompt: string;
}

export interface JungianData {
  /** Five PRD-specified Jungian shadows, each with a citation and theme. */
  namedShadows: NamedShadow[];
  /** Emergent shadow material from hard aspects + open HD centers. */
  shadowSeeds: ShadowSeed[];
  integrationLines: string[];
}

function placement(
  chart: ComputedChart,
  body: string,
): { sign: string; house: number | null; degree: number } | null {
  const b = chart.bodies.find((p) => p.body === body);
  if (!b) return null;
  return {
    sign: b.sign,
    house: b.house ?? null,
    degree: b.signDegree,
  };
}

function citation(
  body: string,
  p: { sign: string; house: number | null; degree: number },
): string {
  const houseStr = p.house !== null ? ` in the ${ordinal(p.house)} house` : "";
  return `${body} at ${p.degree.toFixed(1)}° ${p.sign}${houseStr}`;
}

function ordinal(n: number): string {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] ?? s[v] ?? s[0]}`;
}

function deriveContraSun(chart: ComputedChart): NamedShadow | null {
  const sun = placement(chart, "Sun");
  if (!sun) return null;
  const opp = OPPOSITE_SIGN[sun.sign] ?? null;
  const theme = OPPOSITE_THEME[sun.sign] ?? "the rejected mode of being";
  if (!opp) return null;
  return {
    name: "Contra-Sun",
    citation: citation("Sun", sun),
    theme: `The ${opp} shadow: ${theme}.`,
    prompt: `Where this week have you treated ${opp.toLowerCase()} qualities as beneath you?`,
  };
}

function derivePlutoTwelfth(chart: ComputedChart): NamedShadow | null {
  const pluto = placement(chart, "Pluto");
  if (!pluto) return null;
  const tenants12 = chart.bodies.filter((b) => b.house === 12);
  if (tenants12.length === 0 && pluto.house !== 12) {
    // Still surface Pluto-by-sign as a low-grade shadow seed
    return {
      name: "Pluto / 12th-house",
      citation: citation("Pluto", pluto),
      theme: `Pluto in ${pluto.sign}: a buried power-pattern that runs your generation; yours runs through ${pluto.sign}'s domain.`,
      prompt: `Where do you arrange the room so this power never has to declare itself?`,
    };
  }
  const tenantsCite = tenants12
    .map((b) => `${b.body} at ${b.signDegree.toFixed(1)}° ${b.sign}`)
    .join(", ");
  const cite =
    pluto.house === 12
      ? citation("Pluto", pluto)
      : `${citation("Pluto", pluto)}; 12th-house tenants: ${tenantsCite || "(empty)"}`;
  return {
    name: "Pluto / 12th-house",
    citation: cite,
    theme:
      "Buried power and unconscious motivation. What runs the room from behind the curtain has to be named to stop ruling.",
    prompt:
      "Name one decision this week that was actually about preserving control, not about the stated reason.",
  };
}

function deriveSaturnComplex(chart: ComputedChart): NamedShadow | null {
  const saturn = placement(chart, "Saturn");
  if (!saturn) return null;
  const ruler = SIGN_RULER[saturn.sign] ?? "—";
  const houseStr =
    saturn.house !== null ? ` in the ${ordinal(saturn.house)} house` : "";
  return {
    name: "Saturn complex",
    citation: citation("Saturn", saturn),
    theme: `The internalised authority lives in ${saturn.sign}${houseStr} (ruled by ${ruler}). What you cannot do is what you have been measuring yourself against.`,
    prompt:
      "Where today did you treat 'not yet good enough' as if it were factual?",
  };
}

function deriveMoonAnima(chart: ComputedChart): NamedShadow | null {
  const moon = placement(chart, "Moon");
  if (!moon) return null;
  return {
    name: "Moon-anima",
    citation: citation("Moon", moon),
    theme: `The inner relational self speaks in the dialect of ${moon.sign}. The partner you keep meeting is wearing this signature, projected outward until you take it back.`,
    prompt:
      `Where do you ask another person to hold the ${moon.sign}-quality you have not yet given yourself?`,
  };
}

function deriveChironWound(chart: ComputedChart): NamedShadow | null {
  const chiron = placement(chart, "Chiron");
  if (!chiron) return null;
  return {
    name: "Chiron wound",
    citation: citation("Chiron", chiron),
    theme:
      `The ${chiron.sign} wound that re-opens in the same shape. It is not a flaw to be cured; it is the apprenticeship that makes you the teacher of it for others.`,
    prompt:
      `Where this week did the old ${chiron.sign} ache flicker — and what would treating it as material instead of wound look like?`,
  };
}

export function computeJungian(
  chart: ComputedChart,
  hd: HumanDesignData,
): JungianData {
  const namedShadows: NamedShadow[] = [
    deriveContraSun(chart),
    derivePlutoTwelfth(chart),
    deriveSaturnComplex(chart),
    deriveMoonAnima(chart),
    deriveChironWound(chart),
  ].filter((s): s is NamedShadow => s !== null);

  const shadowSeeds: ShadowSeed[] = [];

  for (const a of chart.aspects) {
    if (a.type !== "square" && a.type !== "opposition") continue;
    const key1 = `${a.a}-${a.b}`;
    const key2 = `${a.b}-${a.a}`;
    const theme = SQUARE_THEMES[key1] ?? SQUARE_THEMES[key2];
    if (!theme) continue;
    shadowSeeds.push({
      source: `${a.a} ${a.type} ${a.b}`,
      theme,
      prompt: `Where in your week does the ${theme.toLowerCase()} pattern run you on autopilot?`,
    });
  }

  for (const center of hd.openCenters) {
    const theme = OPEN_CENTER_THEMES[center];
    if (!theme) continue;
    shadowSeeds.push({
      source: `Open ${center} center`,
      theme,
      prompt: `Notice once today when ${theme.toLowerCase()}. What would honesty look like instead?`,
    });
  }

  const integrationLines: string[] = [];
  if (hd.openCenters.includes("Throat")) {
    integrationLines.push(
      "Speak only when invited or when the body says yes. Notice the difference.",
    );
  }
  if (hd.openCenters.includes("Solar Plexus")) {
    integrationLines.push(
      "Sit one wave longer before deciding anything that matters.",
    );
  }
  if (
    chart.aspects.some(
      (a) =>
        (a.a === "Sun" && a.b === "Saturn") ||
        (a.a === "Saturn" && a.b === "Sun"),
    )
  ) {
    integrationLines.push(
      "Name one place you have already become the authority you were waiting for.",
    );
  }
  if (integrationLines.length === 0) {
    integrationLines.push(
      "Choose one open center to track this week. Note where you compensate.",
    );
  }

  return { namedShadows, shadowSeeds, integrationLines };
}
