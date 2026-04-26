/**
 * Jungian shadow seeds — derived heuristically from chart squares/oppositions
 * to personal planets and from open HD centers / 12th-house tenants.
 */

import type { ComputedChart } from "./astrology/chart";
import type { HumanDesignData } from "./humanDesign";

export interface ShadowSeed {
  source: string;
  theme: string;
  prompt: string;
}

export interface JungianData {
  shadowSeeds: ShadowSeed[];
  integrationLines: string[];
}

const SQUARE_THEMES: Record<string, string> = {
  "Sun-Saturn": "Authority and self-worth tension",
  "Moon-Saturn": "Inner safety vs. duty",
  "Sun-Pluto": "Power and visibility",
  "Moon-Pluto": "Emotional intensity and control",
  "Mercury-Saturn": "Voice and self-doubt",
  "Venus-Pluto": "Worth, attachment, jealousy",
  "Mars-Saturn": "Initiative blocked by limitation",
  "Mars-Pluto": "Force and survival",
  "Sun-Neptune": "Identity dissolution",
  "Moon-Neptune": "Boundary blur, idealization",
};

const OPEN_CENTER_THEMES: Record<string, string> = {
  Head: "Mental pressure to answer questions that aren't yours",
  Ajna: "Pretending to be certain when you are still tasting the question",
  Throat: "Speaking to be heard rather than from invitation",
  G: "Searching outside for direction and identity",
  Ego: "Proving worth instead of resting in it",
  Sacral: "Saying yes from the wrong center; collapse from over-giving",
  Spleen: "Holding onto what is no longer healthy",
  "Solar Plexus": "Avoiding emotional truth to stay 'fine'",
  Root: "Manufactured urgency",
};

export function computeJungian(
  chart: ComputedChart,
  hd: HumanDesignData,
): JungianData {
  const shadowSeeds: ShadowSeed[] = [];

  for (const a of chart.aspects) {
    if (a.type !== "square" && a.type !== "opposition") continue;
    const key1 = `${a.a}-${a.b}`;
    const key2 = `${a.b}-${a.a}`;
    const theme = SQUARE_THEMES[key1] ?? SQUARE_THEMES[key2];
    if (!theme) continue;
    shadowSeeds.push({
      source: `${a.a} ${a.type} ${a.b}`,
      theme,
      prompt: `Where in your week does the ${theme.toLowerCase()} pattern run you on autopilot?`,
    });
  }

  for (const center of hd.openCenters) {
    const theme = OPEN_CENTER_THEMES[center];
    if (!theme) continue;
    shadowSeeds.push({
      source: `Open ${center} center`,
      theme,
      prompt: `Notice once today when ${theme.toLowerCase()}. What would honesty look like instead?`,
    });
  }

  // 12th-house tenants → unconscious material
  for (const b of chart.bodies) {
    if (b.house === 12) {
      shadowSeeds.push({
        source: `${b.body} in the 12th house`,
        theme: `${b.body} as a private, mostly invisible motivator`,
        prompt: `Where might ${b.body}'s themes be operating outside your awareness this week?`,
      });
    }
  }

  // Integration lines — practical bridge actions
  const integrationLines: string[] = [];
  if (hd.openCenters.includes("Throat")) {
    integrationLines.push(
      "Speak only when invited or when the body says yes. Notice the difference.",
    );
  }
  if (hd.openCenters.includes("Solar Plexus")) {
    integrationLines.push(
      "Sit one wave longer before deciding anything that matters.",
    );
  }
  if (
    chart.aspects.some(
      (a) =>
        (a.a === "Sun" && a.b === "Saturn") ||
        (a.a === "Saturn" && a.b === "Sun"),
    )
  ) {
    integrationLines.push(
      "Name one place you have already become the authority you were waiting for.",
    );
  }
  if (integrationLines.length === 0) {
    integrationLines.push(
      "Choose one open center to track this week. Note where you compensate.",
    );
  }

  return { shadowSeeds, integrationLines };
}
