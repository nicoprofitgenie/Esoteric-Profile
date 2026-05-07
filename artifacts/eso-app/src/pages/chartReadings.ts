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
    intro: "Your ego, identity, and the part of you that wants to shine.",
    domain: "core self",
    generational: false,
  },
  Moon: {
    label: "Moon",
    intro: "Your inner emotional weather and what you need to feel safe.",
    domain: "emotional inner life",
    generational: false,
  },
  Mercury: {
    label: "Mercury",
    intro: "How you think, talk, and process the world.",
    domain: "way of thinking",
    generational: false,
  },
  Venus: {
    label: "Venus",
    intro: "How you love, what you find beautiful, and what you're drawn to.",
    domain: "way of loving",
    generational: false,
  },
  Mars: {
    label: "Mars",
    intro: "Your drive, your anger, and how you go after what you want.",
    domain: "drive and assertion",
    generational: false,
  },
  Jupiter: {
    label: "Jupiter",
    intro: "Where you grow, get lucky, and find meaning.",
    domain: "growth and expansion",
    generational: false,
  },
  Saturn: {
    label: "Saturn",
    intro: "Where you face limits, build discipline, and slowly mature.",
    domain: "discipline and responsibility",
    generational: false,
  },
  Uranus: {
    label: "Uranus",
    intro:
      "A generational signal — Uranus stays in each sign for around seven years.",
    domain: "rebellious streak",
    generational: true,
  },
  Neptune: {
    label: "Neptune",
    intro:
      "A generational signal — Neptune stays in each sign for around fourteen years.",
    domain: "imagination and ideals",
    generational: true,
  },
  Pluto: {
    label: "Pluto",
    intro:
      "A generational signal — Pluto stays in each sign for up to thirty years.",
    domain: "deep psyche",
    generational: true,
  },
  NorthNode: {
    label: "North Node",
    intro: "The qualities you're here to grow into in this lifetime.",
    domain: "growth edge",
    generational: false,
  },
  Chiron: {
    label: "Chiron",
    intro: "An old wound that, once tended, becomes wisdom you can offer.",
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

const SIGN_GUIDANCE: Record<SignKey, string> = {
  Aries: "act on the instinct before you talk yourself out of it",
  Taurus: "go slow and trust what feels steady in your body",
  Gemini: "follow your curiosity and let yourself change your mind",
  Cancer: "honor what you feel and protect the people who feel like home",
  Leo: "let yourself be seen — don't shrink to make others comfortable",
  Virgo: "pick one thing to refine and let the rest be good enough",
  Libra: "weigh the room, but make the call yourself",
  Scorpio: "go deeper instead of looking away",
  Sagittarius: "say yes to the bigger horizon, even when the plan is loose",
  Capricorn: "play the long game and respect the work that compounds",
  Aquarius: "trust the idea that everyone else thinks is weird",
  Pisces: "make space to feel everything, then come back to shore",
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

const HOUSE_GUIDANCE: Record<number, string> = {
  1: "let your presence lead — people read you fast, so show up as yourself",
  2: "spend your energy on what actually makes you feel safe and valued",
  3: "say the thing, write it down, and stay in conversation with people close by",
  4: "tend to home and roots first — they're where you refuel",
  5: "make something, flirt with life, and let yourself play",
  6: "treat your daily routine like a practice — small habits change everything",
  7: "grow through close one-on-one relationships, not in isolation",
  8: "let yourself go deep and share what you usually keep hidden",
  9: "follow what expands you — travel, study, the big questions",
  10: "build something public you can be proud of and let yourself be seen for it",
  11: "find your people and bet on the future you're imagining together",
  12: "make room for solitude and inner work — that's where the real material is",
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
  guidanceSentence: string;
}

function isBodyKey(b: string): b is BodyKey {
  return b in BODY_INFO;
}

function isSignKey(s: string): s is SignKey {
  return s in SIGN_TRAITS;
}

function isHouse(h: number | null): h is number {
  return h !== null && h >= 1 && h <= 12;
}

function buildGuidance(
  body: BodyKey,
  sign: SignKey,
  house: number | null,
): string {
  const signMove = SIGN_GUIDANCE[sign];
  const houseMove = isHouse(house) ? HOUSE_GUIDANCE[house] : null;
  switch (body) {
    case "Sun":
      return houseMove
        ? `Lead with this: ${houseMove}.`
        : `Lead with this: ${signMove}.`;
    case "Moon":
      return houseMove
        ? `To feel okay, ${houseMove}.`
        : `To feel okay, ${signMove}.`;
    case "Mercury":
      return `When in doubt, ${signMove} — that's how your mind works best.`;
    case "Venus":
      return `In love and beauty, ${signMove}.`;
    case "Mars":
      return `When you take action, ${signMove}.`;
    case "Jupiter":
      return `You grow when you ${signMove}.`;
    case "Saturn":
      return `The discipline to build, slowly: ${signMove}.`;
    case "NorthNode":
      return `Your growth edge is to ${signMove}.`;
    case "Chiron":
      return `Your healing comes when you ${signMove} — and help others do the same.`;
    case "Uranus":
    case "Neptune":
    case "Pluto":
      return `This is a generational signature, not a personal to-do — notice where your peers share this current.`;
  }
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
  const signSentence = `In ${sign}, ${generationalQualifier}${info.domain} is ${trait}.`;
  const houseSentence = isHouse(house)
    ? `It plays out in your ${ORDINALS[house]} house — ${HOUSE_THEMES[house]}.`
    : null;
  const guidanceSentence = buildGuidance(body, sign, house);
  return {
    title: `${info.label} in ${sign}`,
    intro: info.intro,
    signSentence,
    houseSentence,
    guidanceSentence,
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
  const move = SIGN_GUIDANCE[sign];
  return {
    title: `Ascendant in ${sign}`,
    intro: "The mask you wear when you meet the world.",
    signSentence: `In ${sign}, you tend to come across as ${trait}.`,
    houseSentence: null,
    guidanceSentence: `When you walk into a room, ${move}.`,
  };
}
