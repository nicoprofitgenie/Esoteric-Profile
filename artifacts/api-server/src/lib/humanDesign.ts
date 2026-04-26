/**
 * Human Design — minimal v1 computation.
 *
 * HD uses a 64-gate wheel mapped onto the 360° tropical zodiac. Personality
 * (conscious) gates come from the natal time; design (unconscious) gates come
 * from the moment when the Sun was exactly 88° of ecliptic longitude before
 * its natal position (the standard HD "design crossing"). The Sun moves
 * roughly 0.9856°/day, so 88° corresponds to ~88 calendar days, but the true
 * offset varies by ±~2 days across the year (faster near perihelion in early
 * January, slower near aphelion in early July). We solve for the exact moment
 * via Newton iteration on Sun longitude rather than approximating with days.
 *
 * Centers, channels, type, authority, profile derivation follow standard
 * Human Design rules. This implementation is intentionally compact and
 * deterministic for v1.
 */

import { bodyLongitudes, sunEclipticLongitude } from "./astrology/ephemeris";

// 64 gates around the 360° wheel, in standard HD order starting at 0° Aries.
// Each gate spans 360/64 = 5.625°. Order from Ra Uru Hu's standard wheel:
const GATE_ORDER: number[] = [
  // 0° Aries onward
  25, 17, 21, 51, 42, 3, 27, 24, 2, 23, 8, 20, 16, 35, 45, 12,
  15, 52, 39, 53, 62, 56, 31, 33, 7, 4, 29, 59, 40, 64, 47, 6,
  46, 18, 48, 57, 32, 50, 28, 44, 1, 43, 14, 34, 9, 5, 26, 11,
  10, 58, 38, 54, 61, 60, 41, 19, 13, 49, 30, 55, 37, 63, 22, 36,
];

export const ALL_CENTERS = [
  "Head",
  "Ajna",
  "Throat",
  "G",
  "Ego",
  "Sacral",
  "Spleen",
  "Solar Plexus",
  "Root",
] as const;
export type Center = (typeof ALL_CENTERS)[number];

// Gate → center mapping (standard HD)
const GATE_CENTERS: Record<number, Center> = {
  // Head
  64: "Head", 61: "Head", 63: "Head",
  // Ajna
  47: "Ajna", 24: "Ajna", 4: "Ajna", 17: "Ajna", 43: "Ajna", 11: "Ajna",
  // Throat
  62: "Throat", 23: "Throat", 56: "Throat", 16: "Throat", 20: "Throat",
  31: "Throat", 8: "Throat", 33: "Throat", 35: "Throat", 12: "Throat",
  45: "Throat",
  // G
  1: "G", 13: "G", 25: "G", 46: "G", 2: "G", 15: "G", 10: "G", 7: "G",
  // Ego (Heart)
  21: "Ego", 40: "Ego", 26: "Ego", 51: "Ego",
  // Sacral
  34: "Sacral", 5: "Sacral", 14: "Sacral", 29: "Sacral", 9: "Sacral",
  3: "Sacral", 42: "Sacral", 27: "Sacral", 59: "Sacral",
  // Spleen
  48: "Spleen", 57: "Spleen", 44: "Spleen", 50: "Spleen", 32: "Spleen",
  28: "Spleen", 18: "Spleen",
  // Solar Plexus
  36: "Solar Plexus", 22: "Solar Plexus", 37: "Solar Plexus", 6: "Solar Plexus",
  49: "Solar Plexus", 55: "Solar Plexus", 30: "Solar Plexus",
  // Root
  53: "Root", 60: "Root", 52: "Root", 19: "Root", 39: "Root", 41: "Root",
  58: "Root", 38: "Root", 54: "Root",
};

// Channels: pairs of gates that complete a channel and define both centers.
const CHANNELS: [number, number, string][] = [
  [1, 8, "Channel of Inspiration"],
  [2, 14, "Channel of the Beat"],
  [3, 60, "Channel of Mutation"],
  [4, 63, "Channel of Logic"],
  [5, 15, "Channel of Rhythm"],
  [6, 59, "Channel of Mating"],
  [7, 31, "Channel of the Alpha"],
  [9, 52, "Channel of Concentration"],
  [10, 20, "Channel of Awakening"],
  [10, 34, "Channel of Exploration"],
  [10, 57, "Channel of Perfected Form"],
  [11, 56, "Channel of Curiosity"],
  [12, 22, "Channel of Openness"],
  [13, 33, "Channel of the Prodigal"],
  [16, 48, "Channel of the Wavelength"],
  [17, 62, "Channel of Acceptance"],
  [18, 58, "Channel of Judgment"],
  [19, 49, "Channel of Synthesis"],
  [20, 34, "Channel of Charisma"],
  [20, 57, "Channel of the Brainwave"],
  [21, 45, "Channel of Money"],
  [23, 43, "Channel of Structuring"],
  [24, 61, "Channel of Awareness"],
  [25, 51, "Channel of Initiation"],
  [26, 44, "Channel of Surrender"],
  [27, 50, "Channel of Preservation"],
  [28, 38, "Channel of Struggle"],
  [29, 46, "Channel of Discovery"],
  [30, 41, "Channel of Recognition"],
  [32, 54, "Channel of Transformation"],
  [34, 57, "Channel of Power"],
  [35, 36, "Channel of Transitoriness"],
  [37, 40, "Channel of Community"],
  [39, 55, "Channel of Emoting"],
  [42, 53, "Channel of Maturation"],
  [47, 64, "Channel of Abstraction"],
];

const HD_BODIES = [
  "Sun",
  "Earth",
  "NorthNode",
  "SouthNode",
  "Moon",
  "Mercury",
  "Venus",
  "Mars",
  "Jupiter",
  "Saturn",
  "Uranus",
  "Neptune",
  "Pluto",
] as const;

export interface HdGate {
  body: string;
  gate: number;
  line: number;
  color: number;
  tone: number;
  base: number;
  side: "personality" | "design";
}

function longitudeToGate(longitude: number): {
  gate: number;
  line: number;
  color: number;
  tone: number;
  base: number;
} {
  const lon = ((longitude % 360) + 360) % 360;
  // Apply HD wheel offset: 0° Aries corresponds to index 0 of GATE_ORDER
  const segment = lon / (360 / 64);
  const gateIdx = Math.floor(segment) % 64;
  const gate = GATE_ORDER[gateIdx]!;
  const within = segment - Math.floor(segment); // 0..1 within the gate
  const line = Math.min(6, Math.floor(within * 6) + 1);
  const lineWithin = within * 6 - Math.floor(within * 6);
  const color = Math.min(6, Math.floor(lineWithin * 6) + 1);
  const colorWithin = lineWithin * 6 - Math.floor(lineWithin * 6);
  const tone = Math.min(6, Math.floor(colorWithin * 6) + 1);
  const toneWithin = colorWithin * 6 - Math.floor(colorWithin * 6);
  const base = Math.min(5, Math.floor(toneWithin * 5) + 1);
  return { gate, line, color, tone, base };
}

function getActivations(date: Date, side: "personality" | "design"): HdGate[] {
  const planets = bodyLongitudes(date);
  const sun = planets.find((p) => p.body === "Sun")!;
  const node = planets.find((p) => p.body === "NorthNode")!;
  const moon = planets.find((p) => p.body === "Moon")!;
  const mercury = planets.find((p) => p.body === "Mercury")!;
  const venus = planets.find((p) => p.body === "Venus")!;
  const mars = planets.find((p) => p.body === "Mars")!;
  const jupiter = planets.find((p) => p.body === "Jupiter")!;
  const saturn = planets.find((p) => p.body === "Saturn")!;
  const uranus = planets.find((p) => p.body === "Uranus")!;
  const neptune = planets.find((p) => p.body === "Neptune")!;
  const pluto = planets.find((p) => p.body === "Pluto")!;

  const earthLon = (sun.longitude + 180) % 360;
  const southLon = (node.longitude + 180) % 360;

  const list: { body: (typeof HD_BODIES)[number]; lon: number }[] = [
    { body: "Sun", lon: sun.longitude },
    { body: "Earth", lon: earthLon },
    { body: "NorthNode", lon: node.longitude },
    { body: "SouthNode", lon: southLon },
    { body: "Moon", lon: moon.longitude },
    { body: "Mercury", lon: mercury.longitude },
    { body: "Venus", lon: venus.longitude },
    { body: "Mars", lon: mars.longitude },
    { body: "Jupiter", lon: jupiter.longitude },
    { body: "Saturn", lon: saturn.longitude },
    { body: "Uranus", lon: uranus.longitude },
    { body: "Neptune", lon: neptune.longitude },
    { body: "Pluto", lon: pluto.longitude },
  ];

  return list.map(({ body, lon }) => {
    const g = longitudeToGate(lon);
    return { body, side, ...g };
  });
}

export interface HumanDesignData {
  type: string;
  authority: string;
  profile: string;
  strategy: string;
  definedCenters: Center[];
  openCenters: Center[];
  gates: HdGate[];
  channels: string[];
}

function defineCentersFromGates(activeGates: Set<number>): {
  defined: Set<Center>;
  channels: string[];
  adjacency: Map<Center, Set<Center>>;
} {
  const defined = new Set<Center>();
  const channels: string[] = [];
  const adjacency = new Map<Center, Set<Center>>();
  for (const [g1, g2, name] of CHANNELS) {
    if (activeGates.has(g1) && activeGates.has(g2)) {
      const c1 = GATE_CENTERS[g1];
      const c2 = GATE_CENTERS[g2];
      if (c1) defined.add(c1);
      if (c2) defined.add(c2);
      channels.push(name);
      if (c1 && c2 && c1 !== c2) {
        if (!adjacency.has(c1)) adjacency.set(c1, new Set());
        if (!adjacency.has(c2)) adjacency.set(c2, new Set());
        adjacency.get(c1)!.add(c2);
        adjacency.get(c2)!.add(c1);
      }
    }
  }
  return { defined, channels, adjacency };
}

function deriveType(
  defined: Set<Center>,
  adjacency: Map<Center, Set<Center>>,
): {
  type: string;
  strategy: string;
} {
  const sacral = defined.has("Sacral");
  const throat = defined.has("Throat");
  const motors = ["Sacral", "Solar Plexus", "Ego", "Root"] as const;
  const motorsDefined = motors.filter((m) => defined.has(m));
  const throatConnectedToMotor =
    throat &&
    motorsDefined.some((m) => isCenterReachable(adjacency, m, "Throat"));

  if (defined.size === 0) {
    return { type: "Reflector", strategy: "Wait a lunar cycle (28 days)" };
  }
  if (sacral) {
    if (throatConnectedToMotor) {
      return {
        type: "Manifesting Generator",
        strategy: "Respond, then inform",
      };
    }
    return { type: "Generator", strategy: "Wait to respond" };
  }
  if (motorsDefined.length > 0 && throatConnectedToMotor) {
    return { type: "Manifestor", strategy: "Inform before acting" };
  }
  return { type: "Projector", strategy: "Wait for the invitation" };
}

/**
 * BFS over the channel-adjacency graph. Two centers are "connected" only if a
 * path of active channels links them (not merely if both are defined).
 */
function isCenterReachable(
  adjacency: Map<Center, Set<Center>>,
  start: Center,
  target: Center,
): boolean {
  if (start === target) return adjacency.has(start);
  if (!adjacency.has(start) || !adjacency.has(target)) return false;
  const visited = new Set<Center>([start]);
  const queue: Center[] = [start];
  while (queue.length > 0) {
    const node = queue.shift()!;
    const neighbors = adjacency.get(node);
    if (!neighbors) continue;
    for (const next of neighbors) {
      if (next === target) return true;
      if (!visited.has(next)) {
        visited.add(next);
        queue.push(next);
      }
    }
  }
  return false;
}

function deriveAuthority(defined: Set<Center>): string {
  if (defined.has("Solar Plexus")) return "Emotional (Solar Plexus)";
  if (defined.has("Sacral")) return "Sacral";
  if (defined.has("Spleen")) return "Splenic";
  if (defined.has("Ego") && defined.has("Throat")) return "Ego Manifested";
  if (defined.has("Ego")) return "Ego Projected";
  if (defined.has("G") && defined.has("Throat")) return "Self-Projected";
  if (defined.size === 0) return "Lunar";
  return "Mental / Environmental";
}

/**
 * The standard Human Design "design crossing": the moment in the past when
 * the Sun's ecliptic longitude was exactly `DESIGN_SOLAR_ARC_DEG` behind its
 * value at birth.
 */
const DESIGN_SOLAR_ARC_DEG = 88;

/**
 * Convergence threshold for the Newton solver, in degrees of solar longitude.
 * 1e-7° ≈ 0.36 milliarcseconds, which is ~2,600× smaller than HD's smallest
 * subdivision (a "base" spans 360/64/6/6/6/5 ≈ 2.6e-4°), so the residual
 * cannot shift any gate/line/color/tone/base. Tighter targets hit the noise
 * floor of astronomy-engine's apparent-Sun calculation and never converge.
 */
const DESIGN_CONVERGENCE_DEG = 1e-7;

const DESIGN_MAX_ITERATIONS = 12;

const SUN_MEAN_MOTION_DEG_PER_DAY = 360 / 365.2422;

function normalizeAngle(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

function shortestSignedDelta(deg: number): number {
  let d = ((deg + 180) % 360 + 360) % 360 - 180;
  // Pin to (-180, 180]
  if (d <= -180) d += 360;
  return d;
}

/**
 * Local Sun speed in degrees per day, by central difference over a 1-day
 * window. Sun is never retrograde geocentrically, but speed varies seasonally
 * (~0.953°/day at aphelion to ~1.019°/day at perihelion), and using the local
 * speed lets Newton converge in a handful of iterations regardless of season.
 */
function sunSpeedDegPerDay(date: Date): number {
  const half = 43200000; // 12 hours in ms
  const before = sunEclipticLongitude(new Date(date.getTime() - half));
  const after = sunEclipticLongitude(new Date(date.getTime() + half));
  return shortestSignedDelta(after - before); // interval is 1 day
}

/**
 * Find the UTC moment at which the Sun was exactly DESIGN_SOLAR_ARC_DEG
 * behind its longitude at `birthDateUtc`, using Newton iteration anchored on
 * the actual Sun ephemeris. Convergence is reached in ≤3 iterations across
 * the entire year in spot checks; if the loop exhausts DESIGN_MAX_ITERATIONS
 * (which has not been observed for any real birth date), the last iterate is
 * returned — at that point it is already accurate to far better than any HD
 * subdivision boundary.
 */
export function findDesignMoment(birthDateUtc: Date): Date {
  const sunBirth = sunEclipticLongitude(birthDateUtc);
  const target = normalizeAngle(sunBirth - DESIGN_SOLAR_ARC_DEG);

  // Initial guess: subtract 88 calendar days. Sun moves ~0.9856°/day so this
  // is within ~2 days of the true answer for any time of year.
  let date = new Date(
    birthDateUtc.getTime() -
      (DESIGN_SOLAR_ARC_DEG / SUN_MEAN_MOTION_DEG_PER_DAY) * 86400000,
  );

  for (let i = 0; i < DESIGN_MAX_ITERATIONS; i++) {
    const cur = sunEclipticLongitude(date);
    const diff = shortestSignedDelta(cur - target);
    if (Math.abs(diff) < DESIGN_CONVERGENCE_DEG) return date;

    const speed = sunSpeedDegPerDay(date);
    // Sun is always prograde geocentrically, so speed > 0 in practice. Guard
    // against pathological inputs anyway to avoid divide-by-zero.
    const step = Math.abs(speed) > 1e-9
      ? diff / speed
      : diff / SUN_MEAN_MOTION_DEG_PER_DAY;
    date = new Date(date.getTime() - step * 86400000);
  }
  return date;
}

export function computeHumanDesign(birthDateUtc: Date): HumanDesignData {
  const designDate = findDesignMoment(birthDateUtc);
  const personality = getActivations(birthDateUtc, "personality");
  const design = getActivations(designDate, "design");
  const allGates = new Set<number>([
    ...personality.map((g) => g.gate),
    ...design.map((g) => g.gate),
  ]);
  const { defined, channels, adjacency } = defineCentersFromGates(allGates);
  const open = ALL_CENTERS.filter((c) => !defined.has(c));
  const { type, strategy } = deriveType(defined, adjacency);
  const authority = deriveAuthority(defined);

  // Profile = personality Sun line / design Sun line
  const persSun = personality.find((g) => g.body === "Sun")!;
  const desSun = design.find((g) => g.body === "Sun")!;
  const profile = `${persSun.line}/${desSun.line}`;

  return {
    type,
    authority,
    profile,
    strategy,
    definedCenters: Array.from(defined),
    openCenters: open,
    gates: [...personality, ...design],
    channels,
  };
}
