/**
 * Daily Resonance Score — composite 0..100 with PRD weights:
 *   numerology 20, moon sign harmony 20, lunar phase 10,
 *   transits 25, mercury/voids 10, HD authority 10, compound bonus 5
 */

import { DateTime } from "luxon";

import {
  ASPECTS,
  angularDistance,
  signOfLongitude,
  SIGN_ELEMENTS,
} from "./astrology/constants";
import type { ComputedChart } from "./astrology/chart";
import { bodyLongitudes } from "./astrology/ephemeris";
import type { HumanDesignData } from "./humanDesign";
import {
  birthNumber,
  personalDayForLocalDate,
  monthTriad,
  compoundDay,
  type LocalDateParts,
} from "./numerology";
import {
  computeSacredWindows,
  isEclipseWindow,
  isMercuryRetrograde,
  isVoidOfCourse,
  type SacredWindow,
} from "./sacredWindows";

export interface DailyTransit {
  transiting: string;
  natal: string;
  type: string;
  orb: number;
  exact: number;
}

export interface DailyComponents {
  numerology: number;
  moonSign: number;
  lunarPhase: number;
  transits: number;
  mercuryVoid: number;
  hdAuthority: number;
  compoundBonus: number;
}

export interface NextWindow {
  name: string;
  date: string;
  daysUntil: number;
  intensity: "low" | "medium" | "high";
  description: string;
}

export interface DailyFactors {
  personalDay: number;
  moonSign: string;
  moonSignDegree: number;
  lunarPhase: string;
  lunarPhaseAngle: number;
  mercuryRetrograde: boolean;
  voidOfCourse: boolean;
  eclipseWindow: boolean;
  hdAuthorityNote: string;
  sacredWindows: SacredWindow[];
  birthEcho: string | null;
  compoundHarmonic: string | null;
  keyTransits: DailyTransit[];
  suggestedActions: string[];
  contraindication: string;
  nextHighSignalWindow: NextWindow | null;
}

export interface DailyResonance {
  date: string;
  score: number;
  ring: "low" | "medium" | "high";
  narrative: string;
  components: DailyComponents;
  factors: DailyFactors;
}

const ELEMENT_HARMONY: Record<
  "fire" | "earth" | "air" | "water",
  Record<"fire" | "earth" | "air" | "water", number>
> = {
  fire: { fire: 1, air: 0.8, earth: 0.4, water: 0.2 },
  earth: { earth: 1, water: 0.8, fire: 0.4, air: 0.2 },
  air: { air: 1, fire: 0.8, water: 0.4, earth: 0.2 },
  water: { water: 1, earth: 0.8, air: 0.4, fire: 0.2 },
};

function lunarPhaseInfo(sun: number, moon: number) {
  let angle = ((moon - sun) % 360 + 360) % 360;
  let name = "Waning Crescent";
  if (angle < 22.5) name = "New Moon";
  else if (angle < 67.5) name = "Waxing Crescent";
  else if (angle < 112.5) name = "First Quarter";
  else if (angle < 157.5) name = "Waxing Gibbous";
  else if (angle < 202.5) name = "Full Moon";
  else if (angle < 247.5) name = "Waning Gibbous";
  else if (angle < 292.5) name = "Last Quarter";
  return { angle, name };
}

function lunarPhaseScore(angle: number): number {
  // 1.0 at New / Full / Quarter (cardinal points), lower in between
  const cardinalDistance = Math.min(
    angle,
    Math.abs(angle - 90),
    Math.abs(angle - 180),
    Math.abs(angle - 270),
    360 - angle,
  );
  return Math.max(0.4, 1 - cardinalDistance / 45);
}

function transitScore(
  natal: ComputedChart,
  date: Date,
): { score: number; topTransits: DailyTransit[] } {
  const transits = bodyLongitudes(date);
  const personals = natal.bodies.filter((b) =>
    ["Sun", "Moon", "Mercury", "Venus", "Mars"].includes(b.body),
  );
  const transitingBodies = transits.filter((t) =>
    ["Sun", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto"].includes(
      t.body,
    ),
  );
  const list: DailyTransit[] = [];
  for (const t of transitingBodies) {
    for (const n of personals) {
      const sep = angularDistance(t.longitude, n.longitude);
      for (const [type, def] of Object.entries(ASPECTS) as [
        keyof typeof ASPECTS,
        (typeof ASPECTS)[keyof typeof ASPECTS],
      ][]) {
        const orb = Math.abs(sep - def.angle);
        if (orb <= def.orb) {
          list.push({
            transiting: t.body,
            natal: n.body,
            type,
            orb: Number(orb.toFixed(2)),
            exact: def.angle,
          });
        }
      }
    }
  }
  list.sort((a, b) => a.orb - b.orb);
  const top = list.slice(0, 6);
  // Score: harmonic aspects raise, hard aspects lower; tighter orb = stronger
  let score = 0.5;
  for (const a of top) {
    const tightness = Math.max(0, 1 - a.orb / 8);
    const polarity =
      a.type === "trine" || a.type === "sextile"
        ? +1
        : a.type === "square" || a.type === "opposition"
          ? -1
          : 0;
    score += polarity * tightness * 0.1;
  }
  return { score: clamp01(score), topTransits: top };
}

function clamp01(n: number): number {
  return Math.max(0, Math.min(1, n));
}

function ring(score: number): "low" | "medium" | "high" {
  if (score >= 70) return "high";
  if (score >= 45) return "medium";
  return "low";
}

export function computeDailyResonance(args: {
  date: string; // YYYY-MM-DD in user's tz
  timezone: string;
  natal: ComputedChart;
  hd: HumanDesignData;
  natalBirthDate: string;
  dailyName: string;
}): DailyResonance {
  const dt = DateTime.fromISO(args.date, { zone: args.timezone });
  const noonUtc = dt.set({ hour: 12 }).toUTC().toJSDate();
  const localDate: LocalDateParts = {
    year: dt.year,
    month: dt.month,
    day: dt.day,
  };

  const transits = bodyLongitudes(noonUtc);
  const tSun = transits.find((p) => p.body === "Sun")!;
  const tMoon = transits.find((p) => p.body === "Moon")!;
  const phase = lunarPhaseInfo(tSun.longitude, tMoon.longitude);
  const moonSignName = signOfLongitude(tMoon.longitude);
  const moonSignDeg = tMoon.longitude - Math.floor(tMoon.longitude / 30) * 30;

  // Numerology component
  const personalDay = personalDayForLocalDate(args.natalBirthDate, localDate);
  const triad = monthTriad(args.natalBirthDate);
  const triadSet = new Set(triad.split("-").map(Number));
  const userBirthNum = birthNumber(args.natalBirthDate);
  const numComponent =
    (personalDay === userBirthNum ? 1 : triadSet.has(personalDay) ? 0.7 : 0.5);

  // Moon sign harmony with natal Sun
  const nSun = args.natal.bodies.find((b) => b.body === "Sun");
  let moonHarmony = 0.6;
  if (nSun) {
    const natalElem = SIGN_ELEMENTS[
      signOfLongitude(nSun.longitude) as keyof typeof SIGN_ELEMENTS
    ];
    const moonElem = SIGN_ELEMENTS[moonSignName as keyof typeof SIGN_ELEMENTS];
    moonHarmony = ELEMENT_HARMONY[natalElem][moonElem];
  }

  // Lunar phase
  const lpScore = lunarPhaseScore(phase.angle);

  // Transits
  const { score: tScore, topTransits } = transitScore(args.natal, noonUtc);

  // Mercury / void
  const merc = isMercuryRetrograde(noonUtc);
  const voc = isVoidOfCourse(noonUtc);
  const mercVoidComponent = merc && voc ? 0.3 : merc ? 0.5 : voc ? 0.6 : 1;

  // HD authority — strong on days with clear lunar/sun alignment per type
  const hdComponent = hdAuthorityScore(args.hd, phase.name);

  // Compound bonus
  const sacredWindows = computeSacredWindows({
    date: noonUtc,
    localDate,
    natal: args.natal,
    natalBirthDate: args.natalBirthDate,
    dailyName: args.dailyName,
  });
  const compoundBonusComponent = sacredWindows.some(
    (w) => w.name === "Compound harmonic window",
  )
    ? 1
    : sacredWindows.some((w) => w.name === "Birth date echo")
      ? 0.7
      : 0.4;

  const components: DailyComponents = {
    numerology: round1(numComponent * 20),
    moonSign: round1(moonHarmony * 20),
    lunarPhase: round1(lpScore * 10),
    transits: round1(tScore * 25),
    mercuryVoid: round1(mercVoidComponent * 10),
    hdAuthority: round1(hdComponent * 10),
    compoundBonus: round1(compoundBonusComponent * 5),
  };
  const score = Math.round(
    components.numerology +
      components.moonSign +
      components.lunarPhase +
      components.transits +
      components.mercuryVoid +
      components.hdAuthority +
      components.compoundBonus,
  );

  const eclipse = isEclipseWindow(noonUtc);
  const birthEcho =
    localDate.day === compoundDay(args.natalBirthDate)
      ? `Today's calendar day echoes your natal compound day (${compoundDay(args.natalBirthDate)}).`
      : null;
  const compoundHarmonic =
    personalDay === userBirthNum
      ? `Personal day ${personalDay} matches your birth number ${userBirthNum}.`
      : null;

  const narrative = buildNarrative({
    score,
    moonSignName,
    phaseName: phase.name,
    merc,
    voc,
    eclipse,
    sacredWindows,
  });

  const suggestedActions = buildSuggestedActions({
    hd: args.hd,
    phaseName: phase.name,
    moonSignName,
    sacredWindows,
    score,
    triadHit: triadSet.has(personalDay),
    personalDayMatchesBirth: personalDay === userBirthNum,
  });
  const contraindication = buildContraindication({
    merc,
    voc,
    eclipse,
    score,
  });
  const nextHighSignalWindow = projectNextHighSignalWindow({
    today: noonUtc,
    timezone: args.timezone,
    natal: args.natal,
    natalBirthDate: args.natalBirthDate,
    dailyName: args.dailyName,
    horizonDays: 60,
  });

  const factors: DailyFactors = {
    personalDay,
    moonSign: moonSignName,
    moonSignDegree: Number(moonSignDeg.toFixed(2)),
    lunarPhase: phase.name,
    lunarPhaseAngle: Number(phase.angle.toFixed(2)),
    mercuryRetrograde: merc,
    voidOfCourse: voc,
    eclipseWindow: eclipse,
    hdAuthorityNote: hdAuthorityNote(args.hd),
    sacredWindows,
    birthEcho,
    compoundHarmonic,
    keyTransits: topTransits,
    suggestedActions,
    contraindication,
    nextHighSignalWindow,
  };

  return {
    date: args.date,
    score,
    ring: ring(score),
    narrative,
    components,
    factors,
  };
}

function hdAuthorityScore(hd: HumanDesignData, phaseName: string): number {
  // Sacral / Emotional types: every day is a process; smaller variance
  if (hd.authority.startsWith("Emotional")) {
    return 0.6 + (phaseName === "Full Moon" ? 0.2 : 0);
  }
  if (hd.authority === "Sacral") return 0.85;
  if (hd.authority === "Splenic") return 0.8;
  if (hd.authority === "Lunar") {
    return phaseName === "New Moon" || phaseName === "Full Moon" ? 1 : 0.5;
  }
  return 0.7;
}

function hdAuthorityNote(hd: HumanDesignData): string {
  switch (true) {
    case hd.authority.startsWith("Emotional"):
      return "Sit one full wave longer before any decision that matters.";
    case hd.authority === "Sacral":
      return "Trust the gut yes / uh-uh in your body, not the mental rationale.";
    case hd.authority === "Splenic":
      return "First quiet impulse is the truth; second-guessing is a tell.";
    case hd.authority === "Lunar":
      return "Track the question for one full lunar cycle before deciding.";
    default:
      return "Decisions today land cleanest when discussed aloud with a trusted other.";
  }
}

function buildNarrative(args: {
  score: number;
  moonSignName: string;
  phaseName: string;
  merc: boolean;
  voc: boolean;
  eclipse: boolean;
  sacredWindows: SacredWindow[];
}): string {
  const parts: string[] = [];
  parts.push(
    `${args.phaseName} in ${args.moonSignName}. Composite resonance: ${args.score}.`,
  );
  if (args.eclipse) parts.push("An eclipse window is active — the field is loud.");
  if (args.merc) parts.push("Mercury retrograde — review, repair, revisit.");
  if (args.voc) parts.push("Void-of-course Moon — better for letting than launching.");
  if (args.sacredWindows.some((w) => w.intensity === "high")) {
    parts.push("A high-intensity sacred window is open today.");
  }
  return parts.join(" ");
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function buildSuggestedActions(args: {
  hd: HumanDesignData;
  phaseName: string;
  moonSignName: string;
  sacredWindows: SacredWindow[];
  score: number;
  triadHit: boolean;
  personalDayMatchesBirth: boolean;
}): string[] {
  const out: string[] = [];
  if (args.personalDayMatchesBirth) {
    out.push(
      "Personal-day numerology matches your birth number — initiate the one project that has been waiting on a green light.",
    );
  }
  if (args.sacredWindows.some((w) => w.intensity === "high")) {
    out.push(
      "A high-intensity window is open — protect a focused 90-minute block for the most consequential work on your list.",
    );
  }
  if (args.phaseName === "New Moon") {
    out.push(
      "New Moon — write the next-cycle intention by hand and seal it in an envelope.",
    );
  } else if (args.phaseName === "Full Moon") {
    out.push(
      "Full Moon — name what is finished and stage one small, visible release.",
    );
  } else if (
    args.phaseName === "Waxing Gibbous" ||
    args.phaseName === "Waxing Crescent"
  ) {
    out.push("Waxing energy — make one outbound move that requires courage.");
  } else if (args.phaseName === "Waning Gibbous") {
    out.push(
      "Waning gibbous — debrief the last cycle in writing while the lesson is still warm.",
    );
  }
  if (args.hd.authority.startsWith("Emotional")) {
    out.push(
      "Emotional authority: sleep on any decision that arrived in the last 24 hours.",
    );
  } else if (args.hd.authority === "Sacral") {
    out.push("Sacral authority: act on one clear gut yes before noon.");
  } else if (args.hd.authority === "Splenic") {
    out.push(
      "Splenic authority: honour the first quiet impulse without negotiating it.",
    );
  } else {
    out.push(
      "Talk one decision out loud with a trusted other before the day ends.",
    );
  }
  if (args.triadHit && out.length < 2) {
    out.push(
      "Triad-favoured day — schedule the conversation you have been avoiding.",
    );
  }
  if (args.score >= 70 && out.length < 2) {
    out.push("Resonance is high — say yes to one invitation that scares you.");
  }
  return out.slice(0, 2);
}

function buildContraindication(args: {
  merc: boolean;
  voc: boolean;
  eclipse: boolean;
  score: number;
}): string {
  if (args.eclipse) {
    return "Avoid signing contracts or making irreversible declarations — eclipse fields hide information that surfaces later.";
  }
  if (args.merc && args.voc) {
    return "Avoid launching anything new and double-check anything you send — Mercury retrograde stacked on a void Moon doubles re-do risk.";
  }
  if (args.merc) {
    return "Avoid first-draft sends to important parties — review tone and facts twice before pressing publish.";
  }
  if (args.voc) {
    return "Avoid kicking off new initiatives — void-of-course Moon hours rarely take root the way you intend.";
  }
  if (args.score < 45) {
    return "Avoid high-stakes negotiation today; conserve resources for a day with cleaner support.";
  }
  return "Avoid scattering attention across more than two priorities — choose what gets the centre and let the rest wait.";
}

function projectNextHighSignalWindow(args: {
  today: Date;
  timezone: string;
  natal: ComputedChart;
  natalBirthDate: string;
  dailyName: string;
  horizonDays: number;
}): NextWindow | null {
  // Walk the user's local calendar, not the UTC calendar — otherwise users in
  // extreme zones (UTC+13/+14, UTC-12) would see horizons offset by a day.
  const todayLocal = DateTime.fromJSDate(args.today, { zone: args.timezone });
  // Skip today (we already report sacredWindows for today separately).
  for (let offset = 1; offset <= args.horizonDays; offset++) {
    const candidateLocal = todayLocal.plus({ days: offset });
    const candidateNoon = candidateLocal.set({ hour: 12 }).toUTC().toJSDate();
    const localDate: LocalDateParts = {
      year: candidateLocal.year,
      month: candidateLocal.month,
      day: candidateLocal.day,
    };
    const ws = computeSacredWindows({
      date: candidateNoon,
      localDate,
      natal: args.natal,
      natalBirthDate: args.natalBirthDate,
      dailyName: args.dailyName,
    });
    const high =
      ws.find((w) => w.intensity === "high") ??
      ws.find((w) => w.intensity === "medium");
    if (high) {
      const isoDate = candidateLocal.toISODate()!;
      return {
        name: high.name,
        date: isoDate,
        daysUntil: offset,
        intensity: high.intensity,
        description: high.description,
      };
    }
  }
  return null;
}
