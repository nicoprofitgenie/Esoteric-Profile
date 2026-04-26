/**
 * Chaldean Numerology — Cheiro birth-number with 3-scholar compound table.
 * Letter values: A=1, B=2, C=3, D=4, E=5, U=6, O=7, F=8, I=1, K=2, G=3, M=4,
 * H=5, V=6, Z=7, P=8, J=1, R=2, L=3, T=4, N=5, W=6, S=3, Q=1, X=5, Y=1.
 * Note: Chaldean numerology has no value of 9 in letters.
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

export function personalYearForDate(birthDateIso: string, today: Date) {
  const [, m, d] = birthDateIso.split("-").map(Number) as [
    number,
    number,
    number,
  ];
  const year = today.getUTCFullYear();
  const sum = String(year).split("").reduce((a, b) => a + Number(b), 0) + m + d;
  return reduceToSingle(sum);
}

export function personalDayForDate(birthDateIso: string, today: Date) {
  const py = personalYearForDate(birthDateIso, today);
  const m = today.getUTCMonth() + 1;
  const d = today.getUTCDate();
  return reduceToSingle(py + m + d);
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
}

export function computeNumerology(
  dailyName: string,
  birthDateIso: string,
  referenceDate: Date = new Date(),
): NumerologyData {
  const exp = expressionNumber(dailyName);
  const soul = soulUrgeNumber(dailyName);
  const pers = personalityNumber(dailyName);
  const lp = lifePathNumber(birthDateIso);
  return {
    lifePath: lp.compound,
    lifePathReduced: lp.single,
    expression: exp.compound,
    expressionReduced: exp.single,
    soulUrge: soul.compound,
    soulUrgeReduced: soul.single,
    personality: pers.compound,
    personalityReduced: pers.single,
    birthNumber: birthNumber(birthDateIso),
    compoundDay: compoundDay(birthDateIso),
    monthTriad: monthTriad(birthDateIso),
    personalYear: personalYearForDate(birthDateIso, referenceDate),
  };
}
