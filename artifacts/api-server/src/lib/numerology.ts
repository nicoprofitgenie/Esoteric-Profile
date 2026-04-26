/**
 * Chaldean Numerology — Cheiro birth-number, three-scholar compound table,
 * triad assignment, and 4/8 warning per the PRD.
 *
 * Letter values (Chaldean, no 9 in letters):
 *   A=1 I=1 J=1 Q=1 Y=1
 *   B=2 K=2 R=2
 *   C=3 G=3 L=3 S=3
 *   D=4 M=4 T=4
 *   E=5 H=5 N=5 X=5
 *   U=6 V=6 W=6
 *   O=7 Z=7
 *   F=8 P=8
 */

const CHALDEAN_MAP: Record<string, number> = {
  A: 1, I: 1, J: 1, Q: 1, Y: 1,
  B: 2, K: 2, R: 2,
  C: 3, G: 3, L: 3, S: 3,
  D: 4, M: 4, T: 4,
  E: 5, H: 5, N: 5, X: 5,
  U: 6, V: 6, W: 6,
  O: 7, Z: 7,
  F: 8, P: 8,
};

const VOWELS = new Set(["A", "E", "I", "O", "U"]);

function letters(name: string): string[] {
  return name
    .toUpperCase()
    .replace(/[^A-Z]/g, "")
    .split("");
}

function reduceToSingle(n: number): number {
  while (n > 9) {
    n = String(n)
      .split("")
      .reduce((a, b) => a + Number(b), 0);
  }
  return n;
}

function compoundAndSingle(name: string, predicate: (l: string) => boolean) {
  const total = letters(name)
    .filter(predicate)
    .reduce((acc, l) => acc + (CHALDEAN_MAP[l] ?? 0), 0);
  return { compound: total, single: reduceToSingle(total) };
}

export function expressionNumber(name: string) {
  return compoundAndSingle(name, () => true);
}
export function soulUrgeNumber(name: string) {
  return compoundAndSingle(name, (l) => VOWELS.has(l));
}
export function personalityNumber(name: string) {
  return compoundAndSingle(name, (l) => !VOWELS.has(l));
}

export function lifePathNumber(birthDateIso: string) {
  const digits = birthDateIso.replace(/[^0-9]/g, "").split("").map(Number);
  const total = digits.reduce((a, b) => a + b, 0);
  return { compound: total, single: reduceToSingle(total) };
}

export function birthNumber(birthDateIso: string) {
  // Cheiro: reduce day of birth to a single digit
  const day = Number(birthDateIso.split("-")[2]);
  return reduceToSingle(day);
}

export function compoundDay(birthDateIso: string) {
  return Number(birthDateIso.split("-")[2]);
}

export function monthTriad(birthDateIso: string): "1-5-7" | "2-4-8" | "3-6-9" {
  const month = Number(birthDateIso.split("-")[1]);
  if ([1, 5, 7, 10].includes(month)) return "1-5-7";
  if ([2, 4, 8, 11].includes(month)) return "2-4-8";
  return "3-6-9";
}

/** A calendar date in the user's local zone — never derived from UTC fields. */
export interface LocalDateParts {
  year: number;
  month: number; // 1-12
  day: number; // 1-31
}

export function personalYearForLocalDate(
  birthDateIso: string,
  parts: LocalDateParts,
) {
  const [, m, d] = birthDateIso.split("-").map(Number) as [
    number,
    number,
    number,
  ];
  const sum =
    String(parts.year)
      .split("")
      .reduce((a, b) => a + Number(b), 0) +
    m +
    d;
  return reduceToSingle(sum);
}

export function personalDayForLocalDate(
  birthDateIso: string,
  parts: LocalDateParts,
) {
  const py = personalYearForLocalDate(birthDateIso, parts);
  return reduceToSingle(py + parts.month + parts.day);
}

/**
 * 4/8 warning: per Cheiro, those whose birth number, life path, or compound
 * day reduces to 4 or 8 carry a karmic charge (delays, public reversals,
 * heavier burdens). The PRD requires this be surfaced in the reading.
 */
export function fourEightWarning(args: {
  birthNumber: number;
  lifePathReduced: number;
  compoundDay: number;
  expressionReduced: number;
}): { active: boolean; sources: string[] } {
  const sources: string[] = [];
  if (args.birthNumber === 4 || args.birthNumber === 8) {
    sources.push(`Birth number ${args.birthNumber}`);
  }
  if (args.lifePathReduced === 4 || args.lifePathReduced === 8) {
    sources.push(`Life Path ${args.lifePathReduced}`);
  }
  if (
    args.compoundDay === 4 ||
    args.compoundDay === 8 ||
    args.compoundDay === 13 ||
    args.compoundDay === 22 ||
    args.compoundDay === 31
  ) {
    sources.push(`Compound day ${args.compoundDay}`);
  }
  if (args.expressionReduced === 4 || args.expressionReduced === 8) {
    sources.push(`Expression ${args.expressionReduced}`);
  }
  return { active: sources.length > 0, sources };
}

/**
 * Three-scholar compound number readings (single-line summaries by single-digit
 * root, with notable-compound flags Cheiro, Sepharial, Kozminsky each weight
 * differently). v1 surfaces a concise key-line per scholar; the Foundation
 * prompt expands each into a full paragraph using the placement context.
 */
export interface ScholarReading {
  scholar: "Cheiro" | "Sepharial" | "Kozminsky";
  keyLine: string;
}

const CHEIRO_SINGLE: Record<number, string> = {
  1: "The originator. Strong, ambitious, eager to lead. Friction with anyone who tries to direct you.",
  2: "The reflective companion. Sensitive, attuned to others, easily destabilized by harsh environments.",
  3: "The disciplined climber. Hardworking, ambitious, drawn to authority and structure.",
  4: "The contrarian builder. Sees from the opposing angle; foundations laid against resistance.",
  5: "The mercurial connector. Quick mind, restless, needs variety and intellectual movement.",
  6: "The harmonizer. Magnetic to others; aesthetics and family carry unusual weight.",
  7: "The seeker of depth. Independent, intuitive, prefers small ports over crowded harbors.",
  8: "The karmic worker. Heavy responsibilities; acclaim and reversal arrive in equal measure.",
  9: "The fighter and finisher. Mars-coloured; battles won by stamina, not speed.",
};

const SEPHARIAL_SINGLE: Record<number, string> = {
  1: "Solar ray. The number of the originating self; aligns you to roles where you are first or alone.",
  2: "Lunar mirror. Receptivity is not weakness; you read what others broadcast without intending to.",
  3: "Jupiterian expansion. Optimism that requires structure or it leaks.",
  4: "Saturnine slowness. Limit teaches you; what is built under 4 endures.",
  5: "Mercurial agility. Over-stimulation is the cost of the gift.",
  6: "Venusian magnetism. Beauty, partnership, and quiet possession are themes.",
  7: "Neptunian solitude. Inner perception ahead of outer evidence.",
  8: "Saturn's other face. Karma made visible — you cannot evade your own pattern.",
  9: "Martian completion. Endings as your specialty; cycles close cleanly under your hand.",
};

const KOZMINSKY_SINGLE: Record<number, string> = {
  1: "Crowned with light — leadership through self-illumination, not imitation.",
  2: "Veiled — the hidden helper; quiet diplomacy moves what force cannot.",
  3: "Triple-ringed — three strands of effort braid into recognition.",
  4: "Squared in stone — structures only you can see weight you down or hold you up.",
  5: "Winged — flight as identity; ground only as long as you must.",
  6: "Heart-set — love is the first principle; everything else is downstream.",
  7: "Hooded — initiations come in privacy; the world only sees the after.",
  8: "Paired scales — every gain is weighed; karmic correction always arrives.",
  9: "Sword-bearer — endings, judgments, and the closing of doors are your craft.",
};

const CHEIRO_NOTABLE_COMPOUND: Record<number, string> = {
  // Compound numbers Cheiro flagged with stronger nuance.
  10: "Wheel of fortune — sudden rises and falls; what you build, others will test.",
  11: "Hidden danger — public misunderstanding; rely on private counsel.",
  13: "Upheaval and warning — change forced, often productively, but rarely chosen.",
  14: "Movement and risk — travel, currency, speech; protect against speculation.",
  16: "The shattered tower — pride or status taken down so something truer can rise.",
  17: "Star of the magi — spiritual rise after material trial; resilience is the gift.",
  19: "Prince of heaven — favour, recognition, sometimes premature acclaim.",
  20: "Awakening judgment — a call you cannot refuse arrives mid-life.",
  22: "Caution — submerged tendencies must be governed; brilliance with a shadow.",
  23: "Royal favour — protection from above (institution, mentor) when you most need it.",
  26: "Devastation, loss, betrayal — guard partnerships, especially financial.",
  27: "Sceptre — authority and command; lead what you have built.",
  28: "Contradictions — applause then opposition; durability is the only answer.",
  29: "Trials and treachery — test friends before trusting; do not lend recklessly.",
  31: "Recluse — peace through retreat; isolation is rest, not exile.",
  32: "Combinations — partnership and travel that change identity permanently.",
  33: "Pure compound 6 — Venusian; magnetic to people but vulnerable to flattery.",
  43: "Revolution and strife — disruption that nonetheless clears stagnant ground.",
  52: "Pure compound 7 — solitary mastery; results only after deep, hidden labour.",
};

export function chaldeanReadings(compound: number): ScholarReading[] {
  const single = reduceToSingle(compound);
  const cheiroExtra = CHEIRO_NOTABLE_COMPOUND[compound];
  const cheiroLine = cheiroExtra
    ? `${CHEIRO_SINGLE[single] ?? ""} Compound ${compound}: ${cheiroExtra}`.trim()
    : (CHEIRO_SINGLE[single] ?? `Single ${single} — base Chaldean current.`);
  return [
    { scholar: "Cheiro", keyLine: cheiroLine },
    {
      scholar: "Sepharial",
      keyLine:
        SEPHARIAL_SINGLE[single] ?? `Single ${single} — planetary ray.`,
    },
    {
      scholar: "Kozminsky",
      keyLine:
        KOZMINSKY_SINGLE[single] ?? `Single ${single} — symbolic charge.`,
    },
  ];
}

export interface NumerologyData {
  lifePath: number;
  lifePathReduced: number;
  expression: number;
  expressionReduced: number;
  soulUrge: number;
  soulUrgeReduced: number;
  personality: number;
  personalityReduced: number;
  birthNumber: number;
  compoundDay: number;
  monthTriad: "1-5-7" | "2-4-8" | "3-6-9";
  personalYear: number;
  fourEightWarning: { active: boolean; sources: string[] };
  scholarReadings: {
    birthNumber: ScholarReading[];
    expression: ScholarReading[];
    lifePath: ScholarReading[];
  };
}

export function computeNumerology(
  dailyName: string,
  birthDateIso: string,
  referenceParts?: LocalDateParts,
): NumerologyData {
  const parts: LocalDateParts =
    referenceParts ??
    (() => {
      const now = new Date();
      return {
        year: now.getUTCFullYear(),
        month: now.getUTCMonth() + 1,
        day: now.getUTCDate(),
      };
    })();
  const exp = expressionNumber(dailyName);
  const soul = soulUrgeNumber(dailyName);
  const pers = personalityNumber(dailyName);
  const lp = lifePathNumber(birthDateIso);
  const bn = birthNumber(birthDateIso);
  const cd = compoundDay(birthDateIso);
  const warning = fourEightWarning({
    birthNumber: bn,
    lifePathReduced: lp.single,
    compoundDay: cd,
    expressionReduced: exp.single,
  });
  return {
    lifePath: lp.compound,
    lifePathReduced: lp.single,
    expression: exp.compound,
    expressionReduced: exp.single,
    soulUrge: soul.compound,
    soulUrgeReduced: soul.single,
    personality: pers.compound,
    personalityReduced: pers.single,
    birthNumber: bn,
    compoundDay: cd,
    monthTriad: monthTriad(birthDateIso),
    personalYear: personalYearForLocalDate(birthDateIso, parts),
    fourEightWarning: warning,
    scholarReadings: {
      // Cheiro distinguishes the *birth number* (day of birth reduced to 1-9)
      // from the *compound day* (raw 1-31). The scholar lines for "birth
      // number" must be keyed off the reduced single, not the compound day,
      // otherwise e.g. someone born on the 27th gets the 27 reading instead
      // of the 9 reading that defines their core numerological character.
      birthNumber: chaldeanReadings(bn),
      expression: chaldeanReadings(exp.compound),
      lifePath: chaldeanReadings(lp.compound),
    },
  };
}
