import type { Profile } from "@workspace/db";

import { computeNatalChart, type ComputedChart } from "./astrology/chart";
import { computeNumerology, type NumerologyData } from "./numerology";
import { computeHumanDesign, type HumanDesignData } from "./humanDesign";
import { computeVedic, type VedicData } from "./vedic";
import { computeJungian, type JungianData } from "./jungian";

export interface InsightsBundle {
  chart: ComputedChart;
  astrology: ComputedChart;
  numerology: NumerologyData;
  humanDesign: HumanDesignData;
  vedic: VedicData;
  jungian: JungianData;
}

export function computeInsightsForProfile(profile: Profile): InsightsBundle {
  const chart = computeNatalChart({
    birthDate: profile.birthDate,
    birthTime: profile.birthTime,
    birthHasTime: profile.birthHasTime,
    birthTimezone: profile.birthTimezone,
    birthLat: profile.birthLat,
    birthLon: profile.birthLon,
  });
  const numerology = computeNumerology(profile.dailyName, profile.birthDate);
  const humanDesign = computeHumanDesign(chart.utc);
  const vedic = computeVedic(chart.utc);
  const jungian = computeJungian(chart, humanDesign);
  return { chart, astrology: chart, numerology, humanDesign, vedic, jungian };
}

export function chartToWirePayload(chart: ComputedChart) {
  return {
    hasTime: chart.hasTime,
    ascendant: chart.ascendant,
    midheaven: chart.midheaven,
    houses: chart.houses,
    bodies: chart.bodies,
    aspects: chart.aspects,
  };
}
