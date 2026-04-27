import {
  Body as AstroBody,
  GeoMoonState,
  GeoVector,
  RotateVector,
  Rotation_EQJ_ECT,
  SiderealTime,
  Vector,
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
  // Rotate from EQJ (J2000 mean equator/equinox) → ECT (true ecliptic of
  // date) so longitudes match Swiss Ephemeris and astro.com tropical
  // calculators rather than the J2000-pinned ecliptic.
  const rot = Rotation_EQJ_ECT(vec.t);
  const ecl = RotateVector(rot, vec);
  let lon = Math.atan2(ecl.y, ecl.x) * (180 / Math.PI);
  return ((lon % 360) + 360) % 360;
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
 *
 * Kept exported because Vedic astrology traditionally uses Rahu = mean node;
 * Western astrology and Human Design now use {@link trueNodeLongitude}.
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

/**
 * True Lunar Node (Moon's instantaneous ascending node) in tropical degrees,
 * referenced to the true ecliptic of date (matching Swiss Ephemeris' true
 * node convention used by modern Human Design calculators).
 *
 * Derivation: the Moon's geocentric state vector gives instantaneous position
 * `r` and velocity `v`. The orbital angular momentum `h = r × v` is normal to
 * the osculating orbital plane. The line of nodes is `ẑ × h = (-h_y, h_x, 0)`
 * in the ecliptic frame, so the ascending node longitude is
 * `atan2(h_x, -h_y)`.
 *
 * The true node can differ from the mean node by up to ~1.7°, which is enough
 * to cross the 5.625° Human Design gate boundaries (and certainly the
 * line/color/tone/base sub-boundaries).
 */
export function trueNodeLongitude(date: Date): number {
  const state = GeoMoonState(date);
  const rot = Rotation_EQJ_ECT(state.t);
  const r = RotateVector(
    rot,
    new Vector(state.x, state.y, state.z, state.t),
  );
  // Velocity transforms with the same rotation matrix as position because
  // the EQJ→ECT rotation depends on time only through the parameter `t`,
  // not through the vector being rotated.
  const v = RotateVector(
    rot,
    new Vector(state.vx, state.vy, state.vz, state.t),
  );
  const hx = r.y * v.z - r.z * v.y;
  const hy = r.z * v.x - r.x * v.z;
  let lon = Math.atan2(hx, -hy) * (180 / Math.PI);
  return ((lon % 360) + 360) % 360;
}

export function bodyLongitudes(date: Date): BodyState[] {
  const result: BodyState[] = [];
  for (const body of BODIES) {
    if (body === "NorthNode") {
      // True node is what modern HD calculators (Swiss Ephemeris) use; can
      // differ from mean node by up to ~1.7°, enough to cross gate / line /
      // color / tone / base boundaries.
      const before = trueNodeLongitude(new Date(date.getTime() - 86400000));
      const after = trueNodeLongitude(new Date(date.getTime() + 86400000));
      const lon = trueNodeLongitude(date);
      // The true node oscillates around the mean and can briefly turn direct,
      // but is retrograde the vast majority of the time.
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

