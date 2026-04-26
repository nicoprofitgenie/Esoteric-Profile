import {
  ASPECTS,
  type AspectType,
  type Body,
  SIGNS,
  angularDistance,
  signDegree,
  signOfLongitude,
} from "./constants";
import {
  ascendantLongitude,
  birthToUtc,
  bodyLongitudes,
  midheavenLongitude,
  type BodyState,
} from "./ephemeris";

export interface ComputedBodyPosition {
  body: Body;
  longitude: number;
  sign: string;
  signDegree: number;
  house: number | null;
  retrograde: boolean;
}

export interface ComputedAspect {
  a: Body;
  b: Body;
  type: AspectType;
  orb: number;
  exact: number;
}

export interface ComputedChart {
  hasTime: boolean;
  ascendant: number | null;
  midheaven: number | null;
  houses: number[];
  bodies: ComputedBodyPosition[];
  aspects: ComputedAspect[];
  utc: Date;
}

export function whichWholeSignHouse(
  longitude: number,
  ascendant: number | null,
): number | null {
  if (ascendant === null) return null;
  const ascSignIdx = Math.floor(ascendant / 30);
  const lonSignIdx = Math.floor(((longitude % 360) + 360) % 360 / 30);
  return ((lonSignIdx - ascSignIdx + 12) % 12) + 1;
}

export function wholeSignHouseCusps(ascendant: number | null): number[] {
  if (ascendant === null) {
    return Array.from({ length: 12 }, (_, i) => i * 30);
  }
  const ascSignIdx = Math.floor(ascendant / 30);
  const start = ascSignIdx * 30;
  return Array.from({ length: 12 }, (_, i) => (start + i * 30) % 360);
}

function computeAspects(bodies: BodyState[]): ComputedAspect[] {
  const aspects: ComputedAspect[] = [];
  for (let i = 0; i < bodies.length; i++) {
    for (let j = i + 1; j < bodies.length; j++) {
      const a = bodies[i]!;
      const b = bodies[j]!;
      const sep = angularDistance(a.longitude, b.longitude);
      let best: { type: AspectType; orb: number } | null = null;
      for (const [type, def] of Object.entries(ASPECTS) as [
        AspectType,
        (typeof ASPECTS)[AspectType],
      ][]) {
        const orb = Math.abs(sep - def.angle);
        if (orb <= def.orb && (!best || orb < best.orb)) {
          best = { type, orb };
        }
      }
      if (best) {
        aspects.push({
          a: a.body,
          b: b.body,
          type: best.type,
          orb: Number(best.orb.toFixed(2)),
          exact: ASPECTS[best.type].angle,
        });
      }
    }
  }
  return aspects;
}

export function computeNatalChart(input: {
  birthDate: string;
  birthTime: string | null;
  birthHasTime: boolean;
  birthTimezone: string;
  birthLat: number;
  birthLon: number;
}): ComputedChart {
  const utc = birthToUtc(
    input.birthDate,
    input.birthTime,
    input.birthHasTime,
    input.birthTimezone,
  );
  const bodies = bodyLongitudes(utc);
  const ascendant = input.birthHasTime
    ? ascendantLongitude(utc, input.birthLat, input.birthLon)
    : null;
  const midheaven = input.birthHasTime
    ? midheavenLongitude(utc, input.birthLon)
    : null;
  const houses = wholeSignHouseCusps(ascendant);
  const positions: ComputedBodyPosition[] = bodies.map((b) => ({
    body: b.body,
    longitude: Number(b.longitude.toFixed(4)),
    sign: signOfLongitude(b.longitude),
    signDegree: Number(signDegree(b.longitude).toFixed(4)),
    house: whichWholeSignHouse(b.longitude, ascendant),
    retrograde: b.retrograde,
  }));
  const aspects = computeAspects(bodies);
  return {
    hasTime: input.birthHasTime,
    ascendant: ascendant !== null ? Number(ascendant.toFixed(4)) : null,
    midheaven: midheaven !== null ? Number(midheaven.toFixed(4)) : null,
    houses: houses.map((h) => Number(h.toFixed(4))),
    bodies: positions,
    aspects,
    utc,
  };
}

export { SIGNS };
