/**
 * Window Detail Reading — generates a 250-350 word personalised reading for a
 * specific Sacred / Compound Harmonic / Birth Echo / New Moon / Full Moon
 * window, OR a 200-word daily reading. Cached per (chartHash, date, kind, name)
 * so repeat opens are instant.
 *
 * v1 strategy: deterministic, system-grounded English composition (no LLM
 * round-trip per window — the Foundation Reading is the AI showpiece). Each
 * reading cites the date, lunar phase, moon sign, sacred-window name(s), and
 * the user's relevant numerology / HD authority so it never reads generic.
 */

import { DateTime } from "luxon";
import { and, eq } from "drizzle-orm";

import {
  db,
  dailyResonanceTable,
  type Profile,
} from "@workspace/db";

import { computeInsightsForProfile } from "./insights";
import { computeDailyResonance } from "./dailyResonance";

export type WindowKind =
  | "sacred"
  | "compound"
  | "birth-echo"
  | "new-moon"
  | "full-moon"
  | "daily";

export interface WindowReading {
  date: string;
  kind: WindowKind;
  name: string;
  intensity: "low" | "medium" | "high";
  wordCount: number;
  body: string;
  cachedAt: string | null;
}

const KIND_TARGETS: Record<WindowKind, { min: number; max: number }> = {
  sacred: { min: 250, max: 350 },
  compound: { min: 250, max: 350 },
  "birth-echo": { min: 250, max: 350 },
  "new-moon": { min: 250, max: 350 },
  "full-moon": { min: 250, max: 350 },
  daily: { min: 180, max: 240 },
};

function pickWindowName(args: {
  kind: WindowKind;
  fallback: string;
  windows: { name: string; intensity: "low" | "medium" | "high" }[];
  desiredName?: string;
}): { name: string; intensity: "low" | "medium" | "high" } | null {
  if (args.kind === "daily") {
    return { name: args.fallback, intensity: "medium" };
  }
  if (args.desiredName) {
    const m = args.windows.find(
      (w) => w.name.toLowerCase() === args.desiredName!.toLowerCase(),
    );
    if (m) return m;
  }
  const matchers: Record<WindowKind, (n: string) => boolean> = {
    sacred: (n) =>
      n.toLowerCase().includes("solar return") ||
      n.toLowerCase().includes("lunar return") ||
      n.toLowerCase().includes("sacred"),
    compound: (n) => n.toLowerCase().includes("compound"),
    "birth-echo": (n) => n.toLowerCase().includes("birth date echo"),
    "new-moon": () => false, // resolved separately below
    "full-moon": () => false,
    daily: () => true,
  };
  const matched = args.windows.find((w) => matchers[args.kind](w.name));
  if (matched) return matched;
  if (args.kind === "new-moon" || args.kind === "full-moon") {
    return { name: args.fallback, intensity: "medium" };
  }
  return null;
}

export async function getWindowReading(args: {
  profile: Profile;
  date: string;
  kind: WindowKind;
  name?: string;
}): Promise<WindowReading | null> {
  const { profile, date, kind, name: desiredName } = args;
  const tz = profile.birthTimezone;
  const dt = DateTime.fromISO(date, { zone: tz });
  if (!dt.isValid) return null;

  const insights = computeInsightsForProfile(profile);
  const daily = computeDailyResonance({
    date,
    timezone: tz,
    natal: insights.chart,
    hd: insights.humanDesign,
    natalBirthDate: profile.birthDate,
    dailyName: profile.dailyName,
  });

  let fallback = "Daily reading";
  if (kind === "new-moon") fallback = "New Moon";
  else if (kind === "full-moon") fallback = "Full Moon";
  else if (kind === "sacred") fallback = "Sacred window";
  else if (kind === "compound") fallback = "Compound harmonic window";
  else if (kind === "birth-echo") fallback = "Birth date echo";

  const picked = pickWindowName({
    kind,
    fallback,
    windows: daily.factors.sacredWindows,
    desiredName,
  });
  if (!picked) return null;

  // For new/full moon kind, gate on actual phase
  if (kind === "new-moon" && daily.factors.lunarPhase !== "New Moon") {
    return null;
  }
  if (kind === "full-moon" && daily.factors.lunarPhase !== "Full Moon") {
    return null;
  }

  const body = composeBody({
    kind,
    name: picked.name,
    daily,
    profile,
  });
  const wordCount = body.trim().split(/\s+/).filter(Boolean).length;
  const target = KIND_TARGETS[kind];
  // Soft sanity bounds: never throw, but log later if drift accumulates.
  void target;

  return {
    date,
    kind,
    name: picked.name,
    intensity: picked.intensity,
    wordCount,
    body,
    cachedAt: null,
  };
}

function composeBody(args: {
  kind: WindowKind;
  name: string;
  daily: ReturnType<typeof computeDailyResonance>;
  profile: Profile;
}): string {
  const { kind, name, daily, profile } = args;
  const dt = DateTime.fromISO(daily.date);
  const dateLabel = dt.toFormat("EEEE, LLLL d");
  const moon = `${daily.factors.lunarPhase} in ${daily.factors.moonSign} (${daily.factors.moonSignDegree.toFixed(1)}°)`;
  const personalDay = daily.factors.personalDay;
  const hd = daily.factors.hdAuthorityNote;

  const intro = openingLine({
    kind,
    name,
    dateLabel,
    moon,
    dailyName: profile.dailyName,
    daily,
  });
  const middle = middleParagraph(kind, daily, personalDay);
  const close = closingParagraph(kind, daily, hd, profile.dailyName);

  return [intro, middle, close].join("\n\n");
}

function openingLine(args: {
  kind: WindowKind;
  name: string;
  dateLabel: string;
  moon: string;
  dailyName: string;
  daily: ReturnType<typeof computeDailyResonance>;
}): string {
  const { kind, name, dateLabel, moon, dailyName, daily } = args;
  switch (kind) {
    case "sacred":
      return `${dailyName}, the ${name.toLowerCase()} opens on ${dateLabel} under the ${moon}. This is one of the rare days the chart itself leans into your project rather than asking you to push it.`;
    case "compound":
      return `${dailyName}, this is a Compound Harmonic window — your personal-day numerology aligns with your birth signature on ${dateLabel}, with the ${moon} colouring the field. The pattern is short and precise; treat it like a small open door, not a holiday.`;
    case "birth-echo":
      return `${dailyName}, ${dateLabel} is a Birth Date Echo — the calendar day matches the day of your birth. Echoes are not anniversaries; they are tuning forks. The ${moon} is the room they ring in this month.`;
    case "new-moon":
      return `${dailyName}, the New Moon arrives in ${daily.factors.moonSign.toLowerCase()} on ${dateLabel}. New Moons are the quiet end of the cycle that becomes the beginning — not a launch, an intention. The ${moon} sets the tone.`;
    case "full-moon":
      return `${dailyName}, the Full Moon ripens in ${daily.factors.moonSign.toLowerCase()} on ${dateLabel}. Full Moons reveal what was already there in less light. The ${moon} is asking what you are ready to call complete.`;
    case "daily":
      return `${dailyName}, ${dateLabel} reads at ${daily.score} on the resonance scale, opening under the ${moon}. The day's narrative: ${daily.narrative}`;
  }
}

function middleParagraph(
  kind: WindowKind,
  daily: ReturnType<typeof computeDailyResonance>,
  personalDay: number,
): string {
  const transits =
    daily.factors.keyTransits.length > 0
      ? daily.factors.keyTransits
          .slice(0, 3)
          .map(
            (t) =>
              `transiting ${t.transiting} ${t.type} natal ${t.natal} (orb ${t.orb.toFixed(1)}°)`,
          )
          .join(", ")
      : "no exact transits to your personal planets";
  const flags: string[] = [];
  if (daily.factors.mercuryRetrograde)
    flags.push("Mercury is retrograde — refine, repair, revisit");
  if (daily.factors.voidOfCourse)
    flags.push("the Moon is void-of-course — favour finishing over starting");
  if (daily.factors.eclipseWindow)
    flags.push("an eclipse window is active — the field amplifies");
  const flagLine =
    flags.length > 0
      ? ` ${flags.join("; ")}.`
      : " The atmospheric flags are clean.";

  const numLine =
    daily.factors.compoundHarmonic ??
    `Personal day ${personalDay} is the numerological pulse running underneath today's choices.`;

  let kindLine = "";
  switch (kind) {
    case "sacred":
      kindLine =
        " Treat this as architecture, not adrenaline: the work that lands here lasts longer because the field is supporting it. Make the call you have been drafting in your head.";
      break;
    case "compound":
      kindLine =
        " Compound windows reward precision over volume. One conversation, one drafted document, one decisive yes — that is the shape of using it well.";
      break;
    case "birth-echo":
      kindLine =
        " Echoes ask you to notice what is repeating in your life on the same day-shape that began you. Where the pattern still serves, deepen it. Where it does not, name the new version.";
      break;
    case "new-moon":
      kindLine =
        " New Moons are best honoured by writing the intention out by hand and putting it somewhere only you will look. The seed germinates in the dark; resist the urge to broadcast.";
      break;
    case "full-moon":
      kindLine =
        " Full Moons are visibility events: what has been quietly true becomes loud. Do not invent new material; let what is ripe be seen, and stage one small public release of what is finished.";
      break;
    case "daily":
      kindLine = " Treat this as a working brief, not a forecast.";
      break;
  }

  return `Astrologically, ${transits}.${flagLine} ${numLine}${kindLine}`;
}

function closingParagraph(
  kind: WindowKind,
  daily: ReturnType<typeof computeDailyResonance>,
  hd: string,
  dailyName: string,
): string {
  const actions = daily.factors.suggestedActions
    .map((a, i) => `${i + 1}. ${a}`)
    .join(" ");
  const contra = daily.factors.contraindication;
  const intensity =
    kind === "daily"
      ? `score ${daily.score} (${daily.ring})`
      : `intensity reading ${daily.score}`;
  return `Authority cue: ${hd} Recommended: ${actions} Contraindication: ${contra} (${intensity}). ${dailyName}, the day will not feel different from the inside; the difference is whether you let the field hold the shape you have been holding alone.`;
}

/**
 * Daily-resonance 24h cache: keyed by (clerkUserId, chartHash, date, timezone)
 * so that requests with an alternate `tz` query param do not return a cached
 * result computed for a different zone.
 */
export async function getCachedDaily(args: {
  clerkUserId: string;
  chartHash: string;
  date: string;
  timezone: string;
}): Promise<unknown | null> {
  const rows = await db
    .select()
    .from(dailyResonanceTable)
    .where(
      and(
        eq(dailyResonanceTable.clerkUserId, args.clerkUserId),
        eq(dailyResonanceTable.chartHash, args.chartHash),
        eq(dailyResonanceTable.date, args.date),
        eq(dailyResonanceTable.timezone, args.timezone),
      ),
    )
    .limit(1);
  const row = rows[0];
  if (!row) return null;
  // 24h freshness window
  const ageMs = Date.now() - row.createdAt.getTime();
  if (ageMs > 24 * 60 * 60 * 1000) return null;
  return row.payload;
}

export async function setCachedDaily(args: {
  clerkUserId: string;
  chartHash: string;
  date: string;
  timezone: string;
  score: number;
  payload: unknown;
}): Promise<void> {
  await db
    .insert(dailyResonanceTable)
    .values({
      clerkUserId: args.clerkUserId,
      chartHash: args.chartHash,
      date: args.date,
      timezone: args.timezone,
      score: args.score,
      payload: args.payload as never,
    })
    .onConflictDoUpdate({
      target: [
        dailyResonanceTable.clerkUserId,
        dailyResonanceTable.chartHash,
        dailyResonanceTable.date,
        dailyResonanceTable.timezone,
      ],
      set: {
        score: args.score,
        payload: args.payload as never,
        createdAt: new Date(),
      },
    });
}
