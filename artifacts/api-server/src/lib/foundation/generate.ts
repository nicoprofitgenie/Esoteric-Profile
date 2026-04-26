import { anthropic } from "@workspace/integrations-anthropic-ai";

import {
  FOUNDATION_SYSTEM_PROMPT,
  buildFoundationUserPrompt,
} from "./prompt";
import type { ComputedChart } from "../astrology/chart";
import type { HumanDesignData } from "../humanDesign";
import type { NumerologyData } from "../numerology";
import type { VedicData } from "../vedic";
import type { JungianData } from "../jungian";

export const FOUNDATION_MODEL = "claude-sonnet-4-5";

export interface FoundationSections {
  sunMoonAscendant: string;
  elementalDistribution: string;
  chaldeanCore: string;
  humanDesignSignature: string;
  vedicCurrent: string;
  shadowSeeds: string;
  integrationLines: string;
  sacredWindowsPreview: string;
  tonightTomorrow: string;
}

export interface FoundationGenerationResult {
  sections: FoundationSections;
  wordCount: number;
  model: string;
}

export interface FoundationInputs {
  dailyName: string;
  birthDate: string;
  birthHasTime: boolean;
  birthTime: string | null;
  birthLocationName: string;
  chart: ComputedChart;
  numerology: NumerologyData;
  hd: HumanDesignData;
  vedic: VedicData;
  jungian: JungianData;
}

const SECTION_KEYS: (keyof FoundationSections)[] = [
  "sunMoonAscendant",
  "elementalDistribution",
  "chaldeanCore",
  "humanDesignSignature",
  "vedicCurrent",
  "shadowSeeds",
  "integrationLines",
  "sacredWindowsPreview",
  "tonightTomorrow",
];

function extractJson(text: string): string {
  const trimmed = text.trim();
  if (trimmed.startsWith("{")) return trimmed;
  // Strip code fences if model added them despite instructions
  const fence = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fence?.[1]) return fence[1].trim();
  const first = trimmed.indexOf("{");
  const last = trimmed.lastIndexOf("}");
  if (first !== -1 && last !== -1) return trimmed.slice(first, last + 1);
  return trimmed;
}

function countWords(sections: FoundationSections): number {
  return Object.values(sections).reduce(
    (acc, text) => acc + text.trim().split(/\s+/).filter(Boolean).length,
    0,
  );
}

export async function generateFoundationReading(
  inputs: FoundationInputs,
): Promise<FoundationGenerationResult> {
  const userPrompt = buildFoundationUserPrompt(inputs);

  const message = await anthropic.messages.create({
    model: FOUNDATION_MODEL,
    max_tokens: 16000,
    system: FOUNDATION_SYSTEM_PROMPT,
    messages: [{ role: "user", content: userPrompt }],
  });

  const block = message.content[0];
  if (!block || block.type !== "text") {
    throw new Error("Anthropic returned no text content");
  }
  const raw = extractJson(block.text);
  let parsed: Partial<FoundationSections>;
  try {
    parsed = JSON.parse(raw) as Partial<FoundationSections>;
  } catch (err) {
    throw new Error(
      `Anthropic returned non-JSON response: ${(err as Error).message}`,
    );
  }
  for (const key of SECTION_KEYS) {
    if (typeof parsed[key] !== "string" || !parsed[key]?.trim()) {
      throw new Error(`Foundation reading missing section: ${key}`);
    }
  }
  const sections = parsed as FoundationSections;
  return {
    sections,
    wordCount: countWords(sections),
    model: FOUNDATION_MODEL,
  };
}
