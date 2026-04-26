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

export interface CalendarDay {
  date: string;
  lunarPhase: string;
  lunarPhaseAngle: number;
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
