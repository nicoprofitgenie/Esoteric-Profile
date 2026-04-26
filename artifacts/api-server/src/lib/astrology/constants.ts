export const SIGNS = [
  "Aries",
  "Taurus",
  "Gemini",
  "Cancer",
  "Leo",
  "Virgo",
  "Libra",
  "Scorpio",
  "Sagittarius",
  "Capricorn",
  "Aquarius",
  "Pisces",
] as const;
export type Sign = (typeof SIGNS)[number];

export const SIGN_ELEMENTS: Record<Sign, "fire" | "earth" | "air" | "water"> = {
  Aries: "fire",
  Taurus: "earth",
  Gemini: "air",
  Cancer: "water",
  Leo: "fire",
  Virgo: "earth",
  Libra: "air",
  Scorpio: "water",
  Sagittarius: "fire",
  Capricorn: "earth",
  Aquarius: "air",
  Pisces: "water",
};

export const SIGN_MODES: Record<Sign, "cardinal" | "fixed" | "mutable"> = {
  Aries: "cardinal",
  Taurus: "fixed",
  Gemini: "mutable",
  Cancer: "cardinal",
  Leo: "fixed",
  Virgo: "mutable",
  Libra: "cardinal",
  Scorpio: "fixed",
  Sagittarius: "mutable",
  Capricorn: "cardinal",
  Aquarius: "fixed",
  Pisces: "mutable",
};

export const BODIES = [
  "Sun",
  "Moon",
  "Mercury",
  "Venus",
  "Mars",
  "Jupiter",
  "Saturn",
  "Uranus",
  "Neptune",
  "Pluto",
  "NorthNode",
  "Chiron",
] as const;
export type Body = (typeof BODIES)[number];

export type AspectType =
  | "conjunction"
  | "opposition"
  | "trine"
  | "square"
  | "sextile"
  | "quincunx";

export const ASPECTS: Record<AspectType, { angle: number; orb: number }> = {
  conjunction: { angle: 0, orb: 8 },
  opposition: { angle: 180, orb: 8 },
  trine: { angle: 120, orb: 8 },
  square: { angle: 90, orb: 7 },
  sextile: { angle: 60, orb: 6 },
  quincunx: { angle: 150, orb: 3 },
};

export function signOfLongitude(longitude: number): Sign {
  const lon = ((longitude % 360) + 360) % 360;
  return SIGNS[Math.floor(lon / 30)]!;
}

export function signDegree(longitude: number): number {
  const lon = ((longitude % 360) + 360) % 360;
  return lon - Math.floor(lon / 30) * 30;
}

export function angularDistance(a: number, b: number): number {
  let diff = Math.abs(a - b) % 360;
  if (diff > 180) diff = 360 - diff;
  return diff;
}
