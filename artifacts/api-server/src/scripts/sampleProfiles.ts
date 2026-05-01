import type { Profile } from "@workspace/db";

import { computeChartHash } from "../lib/chartHash";

type SyntheticInput = Omit<
  Profile,
  | "id"
  | "clerkUserId"
  | "chartHash"
  | "createdAt"
  | "updatedAt"
  | "onboardingCompleted"
  | "legalName"
  // The vitality preference is server-side state set during onboarding;
  // these synthetic profiles default to "never asked" (null) so the
  // sample fixtures don't have to specify it inline.
  | "vitalityGuidanceEnabled"
>;

function makeProfile(label: string, input: SyntheticInput): Profile {
  const now = new Date();
  return {
    id: `00000000-0000-0000-0000-${label.padStart(12, "0").slice(0, 12)}`,
    clerkUserId: `sample_${label}`,
    legalName: null,
    onboardingCompleted: true,
    vitalityGuidanceEnabled: null,
    createdAt: now,
    updatedAt: now,
    chartHash: computeChartHash({
      birthDate: input.birthDate,
      birthTime: input.birthTime,
      birthHasTime: input.birthHasTime,
      birthLat: input.birthLat,
      birthLon: input.birthLon,
      birthTimezone: input.birthTimezone,
      dailyName: input.dailyName,
    }),
    ...input,
  };
}

/**
 * Three deliberately diverse synthetic profiles for end-to-end Foundation
 * Reading audits. The set covers:
 *   - North-American Scorpio with full birth time (most common case)
 *   - European Aries WITHOUT a birth time (forces "no Rising / no houses" path)
 *   - Southern-hemisphere Pisces with a 4/8 numerology warning candidate
 *
 * No real PII; these are fictional. Coordinates and timezones are real so the
 * astrology / human-design / vedic computations exercise the same code paths
 * as production users.
 */
export const SAMPLE_PROFILES: Profile[] = [
  makeProfile("scorpio-nyc", {
    dailyName: "Mara",
    birthDate: "1991-11-04",
    birthTime: "14:22",
    birthHasTime: true,
    birthLat: 40.7128,
    birthLon: -74.006,
    birthTimezone: "America/New_York",
    birthLocationName: "New York, United States",
  }),
  makeProfile("aries-paris-notime", {
    dailyName: "Léo",
    birthDate: "1986-04-08",
    birthTime: null,
    birthHasTime: false,
    birthLat: 48.8566,
    birthLon: 2.3522,
    birthTimezone: "Europe/Paris",
    birthLocationName: "Paris, France",
  }),
  makeProfile("pisces-melbourne", {
    dailyName: "Aroha",
    birthDate: "1988-03-08",
    birthTime: "06:48",
    birthHasTime: true,
    birthLat: -37.8136,
    birthLon: 144.9631,
    birthTimezone: "Australia/Melbourne",
    birthLocationName: "Melbourne, Australia",
  }),
];
