/**
 * Vedic Antahkarana — minimal v1.
 *
 * Computes:
 *  - Tithi (lunar day) and paksha
 *  - Nakshatra and pada (sidereal moon position via Lahiri ayanamsa)
 *  - Antahkarana state — a computed proportional balance of Manas/Buddhi/Ahamkara/Chitta
 *    derived from elemental weights of Moon/Mercury/Sun/Saturn placements (a defensible
 *    v1 mapping; can be refined in v2).
 */

import { angularDistance, signOfLongitude } from "./astrology/constants";
import { meanNodeLongitude } from "./astrology/ephemeris";
import { bodyLongitudes } from "./astrology/ephemeris";

function anchorLine(label: string, longitude: number): string {
  const sign = signOfLongitude(longitude);
  const within = ((longitude % 30) + 30) % 30;
  return `${label} at ${within.toFixed(1)}° ${sign}`;
}

const NAKSHATRAS = [
  "Ashwini", "Bharani", "Krittika", "Rohini", "Mrigashira", "Ardra",
  "Punarvasu", "Pushya", "Ashlesha", "Magha", "Purva Phalguni", "Uttara Phalguni",
  "Hasta", "Chitra", "Swati", "Vishakha", "Anuradha", "Jyeshtha",
  "Mula", "Purva Ashadha", "Uttara Ashadha", "Shravana", "Dhanishta", "Shatabhisha",
  "Purva Bhadrapada", "Uttara Bhadrapada", "Revati",
];

const TITHI_NAMES = [
  "Pratipada", "Dvitiya", "Tritiya", "Chaturthi", "Panchami",
  "Shashthi", "Saptami", "Ashtami", "Navami", "Dashami",
  "Ekadashi", "Dvadashi", "Trayodashi", "Chaturdashi", "Purnima/Amavasya",
];

function lahiriAyanamsa(date: Date): number {
  // Approximation: ~24.0° at J2000, drifting ~50.29"/yr ≈ 0.01397°/yr
  const T = (date.getTime() / 86400000 + 2440587.5 - 2451545) / 365.25;
  return 24.0 + 0.01397 * T;
}

export interface AntahkaranaState {
  manas: number;
  buddhi: number;
  ahamkara: number;
  chitta: number;
  dominant: string;
  /**
   * Per-faculty placement citation — which natal body anchors each faculty.
   * Required by the PRD so the Inner Instrument section can name the anchor.
   */
  anchors: {
    manas: string;
    buddhi: string;
    ahamkara: string;
    chitta: string;
  };
}

export interface VedicData {
  tithi: number;
  tithiName: string;
  paksha: "shukla" | "krishna";
  nakshatra: string;
  nakshatraPada: number;
  antahkarana: AntahkaranaState;
}

export function computeVedic(date: Date): VedicData {
  const planets = bodyLongitudes(date);
  const sun = planets.find((p) => p.body === "Sun")!;
  const moon = planets.find((p) => p.body === "Moon")!;

  // Tithi: angular separation moon - sun, divided into 12° steps
  let sep = moon.longitude - sun.longitude;
  while (sep < 0) sep += 360;
  const tithi = Math.floor(sep / 12) + 1;
  const paksha: "shukla" | "krishna" = tithi <= 15 ? "shukla" : "krishna";
  const tithiInPaksha = ((tithi - 1) % 15) + 1;
  const tithiName = TITHI_NAMES[tithiInPaksha - 1] ?? `Tithi ${tithi}`;

  // Sidereal moon → nakshatra
  const ay = lahiriAyanamsa(date);
  let siderealMoon = moon.longitude - ay;
  while (siderealMoon < 0) siderealMoon += 360;
  const nakSegment = siderealMoon / (360 / 27);
  const nakIdx = Math.floor(nakSegment) % 27;
  const nakshatra = NAKSHATRAS[nakIdx]!;
  const padaWithin = nakSegment - Math.floor(nakSegment);
  const nakshatraPada = Math.min(4, Math.floor(padaWithin * 4) + 1);

  // Antahkarana: weighted mapping
  // Manas (mind) ~ Moon, Buddhi (intellect) ~ Mercury, Ahamkara (ego) ~ Sun,
  // Chitta (memory/consciousness) ~ Saturn (with NorthNode flavoring chitta)
  const mercury = planets.find((p) => p.body === "Mercury")!;
  const saturn = planets.find((p) => p.body === "Saturn")!;
  const node = meanNodeLongitude(date);

  // base weights
  const raw = {
    manas: scoreFor(moon.longitude, sun.longitude, 0.4),
    buddhi: scoreFor(mercury.longitude, sun.longitude, 0.3),
    ahamkara: scoreFor(sun.longitude, moon.longitude, 0.3),
    chitta: scoreFor(saturn.longitude, node, 0.4),
  };
  const total =
    raw.manas + raw.buddhi + raw.ahamkara + raw.chitta || 1;
  const norm = {
    manas: round2(raw.manas / total),
    buddhi: round2(raw.buddhi / total),
    ahamkara: round2(raw.ahamkara / total),
    chitta: round2(raw.chitta / total),
  };
  const dominant = Object.entries(norm).sort((a, b) => b[1] - a[1])[0]![0];

  return {
    tithi,
    tithiName,
    paksha,
    nakshatra,
    nakshatraPada,
    antahkarana: {
      ...norm,
      dominant,
      anchors: {
        manas: anchorLine("Moon", moon.longitude),
        buddhi: anchorLine("Mercury", mercury.longitude),
        ahamkara: anchorLine("Sun", sun.longitude),
        chitta: anchorLine("Saturn", saturn.longitude),
      },
    },
  };
}

function scoreFor(a: number, b: number, base: number): number {
  // Closer to harmonic angles = higher resonance
  const sep = angularDistance(a, b);
  const harm = Math.max(
    1 - Math.abs(sep - 0) / 90,
    1 - Math.abs(sep - 60) / 60,
    1 - Math.abs(sep - 120) / 60,
    1 - Math.abs(sep - 180) / 90,
    0,
  );
  return base + harm * 0.6;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
