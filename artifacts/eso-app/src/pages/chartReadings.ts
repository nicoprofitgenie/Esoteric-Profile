export type BodyKey =
  | "Sun"
  | "Moon"
  | "Mercury"
  | "Venus"
  | "Mars"
  | "Jupiter"
  | "Saturn"
  | "Uranus"
  | "Neptune"
  | "Pluto"
  | "NorthNode"
  | "Chiron";

export type SignKey =
  | "Aries"
  | "Taurus"
  | "Gemini"
  | "Cancer"
  | "Leo"
  | "Virgo"
  | "Libra"
  | "Scorpio"
  | "Sagittarius"
  | "Capricorn"
  | "Aquarius"
  | "Pisces";

export interface BodyInfo {
  label: string;
  intro: string;
  domain: string;
  generational: boolean;
}

export const BODY_INFO: Record<BodyKey, BodyInfo> = {
  Sun: {
    label: "Sun",
    intro:
      "The Sun shapes your ego, identity, and the role you play in life — the core of who you are.",
    domain: "core self",
    generational: false,
  },
  Moon: {
    label: "Moon",
    intro:
      "The Moon rules your emotions, moods, and inner life — how you feel when you're alone or deeply at ease.",
    domain: "emotional inner life",
    generational: false,
  },
  Mercury: {
    label: "Mercury",
    intro:
      "Mercury shapes how you think, learn, and communicate — the wiring of your mind.",
    domain: "way of thinking",
    generational: false,
  },
  Venus: {
    label: "Venus",
    intro:
      "Venus describes how you love, what you find beautiful, and the qualities you're drawn to in others.",
    domain: "way of loving",
    generational: false,
  },
  Mars: {
    label: "Mars",
    intro:
      "Mars is your drive — how you assert yourself, take action, and show up when you're fired up.",
    domain: "drive and assertion",
    generational: false,
  },
  Jupiter: {
    label: "Jupiter",
    intro:
      "Jupiter rules optimism, expansion, and meaning — where you grow and find your bigger picture.",
    domain: "growth and expansion",
    generational: false,
  },
  Saturn: {
    label: "Saturn",
    intro:
      "Saturn rules responsibility, limits, and self-discipline — the lessons you came here to master.",
    domain: "discipline and responsibility",
    generational: false,
  },
  Uranus: {
    label: "Uranus",
    intro:
      "Uranus stays in each sign for around seven years — it shapes a generation more than a person, ruling innovation and rebellion.",
    domain: "rebellious streak",
    generational: true,
  },
  Neptune: {
    label: "Neptune",
    intro:
      "Neptune stays in each sign for around fourteen years — it shapes a generation, ruling dreams, imagination, and the unconscious.",
    domain: "imagination and ideals",
    generational: true,
  },
  Pluto: {
    label: "Pluto",
    intro:
      "Pluto stays in each sign for up to thirty years — it shapes a generation's psyche, ruling power, intensity, and transformation.",
    domain: "deep psyche",
    generational: true,
  },
  NorthNode: {
    label: "North Node",
    intro:
      "The North Node points toward the qualities you're here to grow into — your karmic direction of travel.",
    domain: "growth edge",
    generational: false,
  },
  Chiron: {
    label: "Chiron",
    intro:
      "Chiron marks the wound that keeps teaching — where you hurt, and where you become a guide for others through that hurt.",
    domain: "core wound",
    generational: false,
  },
};

export const SIGN_TRAITS: Record<SignKey, string> = {
  Aries: "bold, direct, and quick to act",
  Taurus: "grounded, sensual, and slow to change",
  Gemini: "curious, quick-witted, and easily bored",
  Cancer: "tender, intuitive, and deeply protective",
  Leo: "warm, expressive, and unafraid of the spotlight",
  Virgo: "precise, analytical, and quietly devoted to getting it right",
  Libra: "diplomatic, fair-minded, and tuned to other people",
  Scorpio: "intense, perceptive, and drawn to what lies beneath",
  Sagittarius: "expansive, adventurous, and hungry for meaning",
  Capricorn: "disciplined, ambitious, and built for the long game",
  Aquarius: "independent, inventive, and a little detached",
  Pisces: "dreamy, empathetic, and porous to the world around you",
};

export const HOUSE_THEMES: Record<number, string> = {
  1: "your self-image and how you come across",
  2: "your money, values, and what makes you feel secure",
  3: "communication, siblings, and the things you know and are familiar with",
  4: "your home, family, and roots",
  5: "creativity, romance, play, and self-expression",
  6: "daily routine, work, and health",
  7: "partnerships and one-on-one relationships",
  8: "death, sex, the truth, and how you trust",
  9: "philosophy, faith, education, and the long view",
  10: "career, public reputation, and authority",
  11: "social status, friendships, and your hopes and dreams",
  12: "the unconscious, solitude, and what is hidden",
};

const ORDINALS: Record<number, string> = {
  1: "first",
  2: "second",
  3: "third",
  4: "fourth",
  5: "fifth",
  6: "sixth",
  7: "seventh",
  8: "eighth",
  9: "ninth",
  10: "tenth",
  11: "eleventh",
  12: "twelfth",
};

export interface PlacementReading {
  title: string;
  intro: string;
  signSentence: string;
  houseSentence: string | null;
}

function isBodyKey(b: string): b is BodyKey {
  return b in BODY_INFO;
}

function isSignKey(s: string): s is SignKey {
  return s in SIGN_TRAITS;
}

export function buildPlacementReading(
  body: string,
  sign: string,
  house: number | null,
): PlacementReading | null {
  if (!isBodyKey(body) || !isSignKey(sign)) return null;
  const info = BODY_INFO[body];
  const trait = SIGN_TRAITS[sign];
  const generationalQualifier = info.generational
    ? "your entire generation's "
    : "your ";
  const signSentence = `Your ${info.label} is in ${sign}, meaning ${generationalQualifier}${info.domain} is ${trait}.`;
  const houseSentence =
    house !== null && house >= 1 && house <= 12
      ? `It's in your ${ORDINALS[house]} house, meaning this energy plays out in ${HOUSE_THEMES[house]}.`
      : null;
  return {
    title: `${info.label} in ${sign}`,
    intro: info.intro,
    signSentence,
    houseSentence,
  };
}

const SIGN_ORDER: SignKey[] = [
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
];

export function signFromLongitude(longitude: number): SignKey {
  const phi = ((longitude % 360) + 360) % 360;
  return SIGN_ORDER[Math.floor(phi / 30)]!;
}

export function buildAscendantReading(sign: string): PlacementReading | null {
  if (!isSignKey(sign)) return null;
  const trait = SIGN_TRAITS[sign];
  return {
    title: `Ascendant in ${sign}`,
    intro:
      "Your Ascendant — or rising sign — is the mask you wear when you meet the world. It colors your personal style and how you come across at first.",
    signSentence: `Your Ascendant is in ${sign}, meaning you tend to come across as ${trait}.`,
    houseSentence: null,
  };
}
