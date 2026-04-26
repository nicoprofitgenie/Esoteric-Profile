import {
  Ecliptic,
  Body as AstroBody,
  GeoVector,
  SiderealTime,
} from "astronomy-engine";
import { DateTime } from "luxon";

import { BODIES, type Body } from "./constants";
import { chironGeocentricEclipticLongitude } from "./chiron";

const ASTRO_BODY_MAP: Partial<Record<Body, AstroBody>> = {
  Sun: AstroBody.Sun,
  Moon: AstroBody.Moon,
  Mercury: AstroBody.Mercury,
  Venus: AstroBody.Venus,
  Mars: AstroBody.Mars,
  Jupiter: AstroBody.Jupiter,
  Saturn: AstroBody.Saturn,
  Uranus: AstroBody.Uranus,
  Neptune: AstroBody.Neptune,
  Pluto: AstroBody.Pluto,
};

export interface BodyState {
  body: Body;
  longitude: number;
  retrograde: boolean;
}

function geocentricEclipticLongitude(body: AstroBody, date: Date): number {
  const vec = GeoVector(body, date, /* aberration */ true);
  const ecl = Ecliptic(vec);
  return ((ecl.elon % 360) + 360) % 360;
}

/**
 * Geocentric apparent ecliptic longitude of the Sun (tropical, degrees).
 * Exposed so callers (e.g. Human Design's 88° solar-arc walk-back) can iterate
 * on Sun position without paying for a full multi-body computation per step.
 */
export function sunEclipticLongitude(date: Date): number {
  return geocentricEclipticLongitude(AstroBody.Sun, date);
}

/**
 * Mean Lunar Node (Moon's ascending node) in tropical degrees.
 * Standard astronomical formula (Meeus Astronomical Algorithms, ch. 47).
 */
export function meanNodeLongitude(date: Date): number {
  const T = (date.getTime() / 86400000 + 2440587.5 - 2451545) / 36525;
  let lon =
    125.0445479 -
    1934.1362891 * T +
    0.0020754 * T * T +
    (T * T * T) / 467410 -
    (T * T * T * T) / 60616000;
  lon = ((lon % 360) + 360) % 360;
  return lon;
}

export function bodyLongitudes(date: Date): BodyState[] {
  const result: BodyState[] = [];
  for (const body of BODIES) {
    if (body === "NorthNode") {
      const before = meanNodeLongitude(new Date(date.getTime() - 86400000));
      const after = meanNodeLongitude(new Date(date.getTime() + 86400000));
      const lon = meanNodeLongitude(date);
      // Mean Node is always retrograde
      const retro = motionIsRetrograde(before, after);
      result.push({ body, longitude: lon, retrograde: retro });
      continue;
    }
    if (body === "Chiron") {
      const lon = chironGeocentricEclipticLongitude(date);
      const before = chironGeocentricEclipticLongitude(
        new Date(date.getTime() - 86400000),
      );
      const after = chironGeocentricEclipticLongitude(
        new Date(date.getTime() + 86400000),
      );
      result.push({
        body,
        longitude: lon,
        retrograde: motionIsRetrograde(before, after),
      });
      continue;
    }
    const astro = ASTRO_BODY_MAP[body];
    if (!astro) continue;
    const lon = geocentricEclipticLongitude(astro, date);
    const before = geocentricEclipticLongitude(
      astro,
      new Date(date.getTime() - 86400000),
    );
    const after = geocentricEclipticLongitude(
      astro,
      new Date(date.getTime() + 86400000),
    );
    result.push({
      body,
      longitude: lon,
      retrograde: motionIsRetrograde(before, after),
    });
  }
  return result;
}

function motionIsRetrograde(before: number, after: number): boolean {
  let delta = after - before;
  while (delta > 180) delta -= 360;
  while (delta < -180) delta += 360;
  return delta < 0;
}

/**
 * Compute the tropical Ascendant longitude given a UTC time and observer.
 * Uses the standard formula from Meeus.
 */
export function ascendantLongitude(
  date: Date,
  latDeg: number,
  lonDeg: number,
): number {
  const lstHours = SiderealTime(date) + lonDeg / 15;
  const lst = (((lstHours % 24) + 24) % 24) * 15; // degrees
  const lstRad = (lst * Math.PI) / 180;
  const phi = (latDeg * Math.PI) / 180;
  const eps = (obliquity(date) * Math.PI) / 180;

  const y = -Math.cos(lstRad);
  const x = Math.sin(lstRad) * Math.cos(eps) + Math.tan(phi) * Math.sin(eps);
  let asc = Math.atan2(y, x) * (180 / Math.PI);
  asc = ((asc % 360) + 360) % 360;
  return asc;
}

export function midheavenLongitude(date: Date, lonDeg: number): number {
  const lstHours = SiderealTime(date) + lonDeg / 15;
  const lst = (((lstHours % 24) + 24) % 24) * 15;
  const lstRad = (lst * Math.PI) / 180;
  const eps = (obliquity(date) * Math.PI) / 180;
  let mc =
    Math.atan2(Math.sin(lstRad), Math.cos(lstRad) * Math.cos(eps)) *
    (180 / Math.PI);
  mc = ((mc % 360) + 360) % 360;
  return mc;
}

function obliquity(date: Date): number {
  const T = (date.getTime() / 86400000 + 2440587.5 - 2451545) / 36525;
  return (
    23.43929111 -
    0.013004167 * T -
    0.00000016389 * T * T +
    0.0000005036 * T * T * T
  );
}

/**
 * Convert local (date+time+timezone) → UTC Date. If no time provided, use noon.
 */
export function birthToUtc(
  birthDate: string,
  birthTime: string | null,
  hasTime: boolean,
  timezone: string,
): Date {
  const time = hasTime && birthTime ? birthTime : "12:00";
  const dt = DateTime.fromISO(`${birthDate}T${time}`, { zone: timezone });
  if (!dt.isValid) {
    throw new Error(
      `Invalid birth date/time/timezone: ${birthDate} ${time} ${timezone}`,
    );
  }
  return dt.toUTC().toJSDate();
}

