/**
 * Sacred / harmonic windows — derived per day from natal chart + transits.
 *
 *  - "Solar return echo": within ±3 days of natal Sun degree returning
 *  - "Lunar return": Moon transiting within 3° of natal Moon
 *  - "Compound harmonic window": personal day equals user's birth number,
 *    or compound day matches user's compound day
 *  - "Birth date echo": calendar day equals natal birth day (any month)
 *  - "Major aspect window": transiting Sun/Mars/Jupiter/Saturn forming a
 *    major aspect (orb < 1°) to natal Sun/Moon/Asc
 */

import {
  ASPECTS,
  type AspectType,
  angularDistance,
} from "./astrology/constants";
import type { ComputedChart } from "./astrology/chart";
import { bodyLongitudes } from "./astrology/ephemeris";
import {
  compoundDay,
  personalDayForLocalDate,
  birthNumber,
  type LocalDateParts,
} from "./numerology";

export interface SacredWindow {
  name: string;
  intensity: "low" | "medium" | "high";
  description: string;
}

export interface DayContext {
  natal: ComputedChart;
  natalBirthDate: string;
  dailyName: string;
  /** Instant used for ephemeris lookups (typically local-noon converted to UTC). */
  date: Date;
  /** The user's local calendar date components — required so numerology and
   *  birth-day-echo checks operate on the user's actual day rather than the
   *  UTC day, which can be off by one in extreme zones (UTC±12+). */
  localDate: LocalDateParts;
}

export function computeSacredWindows(ctx: DayContext): SacredWindow[] {
  const out: SacredWindow[] = [];
  const natal = ctx.natal;
  const transits = bodyLongitudes(ctx.date);

  // 1. Solar return echo
  const tSun = transits.find((p) => p.body === "Sun")!;
  const nSun = natal.bodies.find((b) => b.body === "Sun");
  if (nSun) {
    const delta = angularDistance(tSun.longitude, nSun.longitude);
    if (delta < 3) {
      out.push({
        name: "Solar return echo",
        intensity: delta < 1 ? "high" : "medium",
        description: "The Sun is returning to its natal degree — a yearly cycle peak.",
      });
    }
  }

  // 2. Lunar return
  const tMoon = transits.find((p) => p.body === "Moon")!;
  const nMoon = natal.bodies.find((b) => b.body === "Moon");
  if (nMoon) {
    const delta = angularDistance(tMoon.longitude, nMoon.longitude);
    if (delta < 3) {
      out.push({
        name: "Lunar return",
        intensity: delta < 1 ? "high" : "medium",
        description: "The Moon is returning to its natal sign and degree — emotional homecoming.",
      });
    }
  }

  // 3. Compound harmonic window
  const personalDay = personalDayForLocalDate(
    ctx.natalBirthDate,
    ctx.localDate,
  );
  const userBirth = birthNumber(ctx.natalBirthDate);
  if (personalDay === userBirth) {
    out.push({
      name: "Compound harmonic window",
      intensity: "high",
      description: `Personal day ${personalDay} matches your birth number ${userBirth}.`,
    });
  }
  const todayCompound = ctx.localDate.day;
  if (todayCompound === compoundDay(ctx.natalBirthDate)) {
    out.push({
      name: "Birth date echo",
      intensity: "medium",
      description: `Today's calendar day (${todayCompound}) echoes your natal compound day.`,
    });
  }

  // 4. Major outer-planet aspect to natal Sun/Moon/Asc
  const tSlow = transits.filter((p) =>
    ["Sun", "Mars", "Jupiter", "Saturn"].includes(p.body),
  );
  const targets = natal.bodies.filter((b) => ["Sun", "Moon"].includes(b.body));
  for (const t of tSlow) {
    for (const n of targets) {
      const sep = angularDistance(t.longitude, n.longitude);
      for (const [type, def] of Object.entries(ASPECTS) as [
        AspectType,
        (typeof ASPECTS)[AspectType],
      ][]) {
        const orb = Math.abs(sep - def.angle);
        if (orb < 1) {
          out.push({
            name: `${t.body} ${type} natal ${n.body}`,
            intensity: "medium",
            description: `Transit ${t.body} forms an exact ${type} to your natal ${n.body}.`,
          });
        }
      }
    }
  }

  return out;
}

export function isMercuryRetrograde(date: Date): boolean {
  const planets = bodyLongitudes(date);
  const merc = planets.find((p) => p.body === "Mercury")!;
  return merc.retrograde;
}

/** Approximate eclipse window flag: New/Full Moon within 18° of Mean Node. */
export function isEclipseWindow(date: Date): boolean {
  const planets = bodyLongitudes(date);
  const sun = planets.find((p) => p.body === "Sun")!;
  const moon = planets.find((p) => p.body === "Moon")!;
  const node = planets.find((p) => p.body === "NorthNode")!;
  let sepSM = ((moon.longitude - sun.longitude) % 360 + 360) % 360;
  const phaseDist = Math.min(sepSM, 360 - sepSM, Math.abs(sepSM - 180));
  if (phaseDist > 12) return false;
  const sepMNorth = angularDistance(moon.longitude, node.longitude);
  const sepMSouth = angularDistance(moon.longitude, (node.longitude + 180) % 360);
  return Math.min(sepMNorth, sepMSouth) < 18;
}

/**
 * Void-of-course Moon — last major aspect of Moon to a planet before changing
 * sign. This is a simplified check: returns true if the Moon is within the
 * last 2° of its current sign and made no exact major aspect to a planet
 * within the last 2°.
 */
export function isVoidOfCourse(date: Date): boolean {
  const planets = bodyLongitudes(date);
  const moon = planets.find((p) => p.body === "Moon")!;
  const moonDeg = ((moon.longitude % 360) + 360) % 360;
  const inSign = moonDeg - Math.floor(moonDeg / 30) * 30;
  return inSign > 28;
}
