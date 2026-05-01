import { DateTime } from "luxon";

import type { Profile } from "@workspace/db";

import { computeInsightsForProfile } from "./insights";
import { computeDailyResonance } from "./dailyResonance";
import {
  computeSacredWindows,
  isEclipseWindow,
  isMercuryRetrograde,
  type SacredWindow,
} from "./sacredWindows";
import { bodyLongitudes } from "./astrology/ephemeris";
import { signOfLongitude } from "./astrology/constants";
import {
  compoundDay,
  personalDayForLocalDate,
  birthNumber,
  type LocalDateParts,
} from "./numerology";

export type PhaseDirection = "waxing" | "waning" | "none";
export type VitalityWindow =
  | "neutral"
  | "conserve"
  | "peak-conserve"
  | "release";

export interface CalendarDay {
  date: string;
  lunarPhase: string;
  lunarPhaseAngle: number;
  phaseDirection: PhaseDirection;
  illuminationPct: number;
  vitalityWindow: VitalityWindow;
  moonSign: string;
  mercuryRetrograde: boolean;
  eclipseWindow: boolean;
  sacredWindows: SacredWindow[];
  birthEcho: string | null;
  compoundHarmonic: string | null;
  dailyScore: number;
}

function lunarPhaseInfo(sun: number, moon: number) {
  const angle = ((moon - sun) % 360 + 360) % 360;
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

/**
 * Conservative Taoist/Tantric vitality protocol mapped from the elongation
 * angle (Sun→Moon, 0–360°). Used by the Calendar UI to colour cells and to
 * surface a one-line recommendation in the day-detail dialog when the user
 * has opted into vitality guidance.
 *
 * - Waxing half (0–180°):
 *   - 0–22.5° (New cusp)            → neutral, direction `none`
 *   - 22.5–90° (Waxing Crescent)    → neutral, `waxing`
 *   - 90–157.5° (First Q / Wax Gib) → conserve, `waxing`
 *   - 157.5–202.5° (Full Moon ±)    → peak-conserve, direction `none`
 * - Waning half (180–360°):
 *   - 202.5–270° (Wan Gib / Last Q) → release, `waning`
 *   - 270–337.5° (Waning Crescent)  → release, `waning`
 *   - 337.5–360° (New cusp)         → neutral, `none`
 *
 * Illumination is the standard fraction-of-disc-lit formula
 * `(1 - cos(angle)) / 2`, scaled to a 0–100 integer. New=0, quarters=50,
 * Full=100 — which is what users expect to see in a "% lit" column.
 */
export function vitalityInfo(angle: number): {
  vitalityWindow: VitalityWindow;
  phaseDirection: PhaseDirection;
  illuminationPct: number;
} {
  const a = ((angle % 360) + 360) % 360;
  const illuminationPct = Math.round(
    ((1 - Math.cos((a * Math.PI) / 180)) / 2) * 100,
  );
  let vitalityWindow: VitalityWindow;
  let phaseDirection: PhaseDirection;
  if (a < 22.5 || a >= 337.5) {
    vitalityWindow = "neutral";
    phaseDirection = "none";
  } else if (a < 90) {
    vitalityWindow = "neutral";
    phaseDirection = "waxing";
  } else if (a < 157.5) {
    vitalityWindow = "conserve";
    phaseDirection = "waxing";
  } else if (a < 202.5) {
    vitalityWindow = "peak-conserve";
    phaseDirection = "none";
  } else {
    vitalityWindow = "release";
    phaseDirection = "waning";
  }
  return { vitalityWindow, phaseDirection, illuminationPct };
}

export function computeCalendar(args: {
  profile: Profile;
  start: string;
  end: string;
}): { start: string; end: string; days: CalendarDay[] } {
  const { profile, start, end } = args;
  const insights = computeInsightsForProfile(profile);
  const tz = profile.birthTimezone;
  const startDt = DateTime.fromISO(start, { zone: tz });
  const endDt = DateTime.fromISO(end, { zone: tz });
  if (!startDt.isValid || !endDt.isValid) {
    throw new Error("Invalid date range");
  }
  const days: CalendarDay[] = [];
  let cursor = startDt;
  while (cursor <= endDt) {
    const dateStr = cursor.toISODate()!;
    const noonUtc = cursor.set({ hour: 12 }).toUTC().toJSDate();
    const localDate: LocalDateParts = {
      year: cursor.year,
      month: cursor.month,
      day: cursor.day,
    };
    const planets = bodyLongitudes(noonUtc);
    const sun = planets.find((p) => p.body === "Sun")!;
    const moon = planets.find((p) => p.body === "Moon")!;
    const { angle, name } = lunarPhaseInfo(sun.longitude, moon.longitude);
    const vitality = vitalityInfo(angle);
    const sw = computeSacredWindows({
      date: noonUtc,
      localDate,
      natal: insights.chart,
      natalBirthDate: profile.birthDate,
      dailyName: profile.dailyName,
    });
    const personalDay = personalDayForLocalDate(profile.birthDate, localDate);
    const userBirthNum = birthNumber(profile.birthDate);
    const birthEcho =
      localDate.day === compoundDay(profile.birthDate)
        ? `Birth-day echo (compound ${compoundDay(profile.birthDate)}).`
        : null;
    const compoundHarmonic =
      personalDay === userBirthNum
        ? `Personal day ${personalDay} = birth number ${userBirthNum}.`
        : null;
    const daily = computeDailyResonance({
      date: dateStr,
      timezone: tz,
      natal: insights.chart,
      hd: insights.humanDesign,
      natalBirthDate: profile.birthDate,
      dailyName: profile.dailyName,
    });
    days.push({
      date: dateStr,
      lunarPhase: name,
      lunarPhaseAngle: Number(angle.toFixed(2)),
      phaseDirection: vitality.phaseDirection,
      illuminationPct: vitality.illuminationPct,
      vitalityWindow: vitality.vitalityWindow,
      moonSign: signOfLongitude(moon.longitude),
      mercuryRetrograde: isMercuryRetrograde(noonUtc),
      eclipseWindow: isEclipseWindow(noonUtc),
      sacredWindows: sw,
      birthEcho,
      compoundHarmonic,
      dailyScore: daily.score,
    });
    cursor = cursor.plus({ days: 1 });
  }
  return { start, end, days };
}
