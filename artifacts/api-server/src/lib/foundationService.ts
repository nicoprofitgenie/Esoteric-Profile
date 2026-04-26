import { and, eq } from "drizzle-orm";
import {
  db,
  foundationReadingsTable,
  type FoundationReading,
  type Profile,
} from "@workspace/db";

import { computeInsightsForProfile } from "./insights";
import {
  generateFoundationReading,
  refreshForwardSections,
  type FoundationSections,
} from "./foundation/generate";
import { logger } from "./logger";

export interface FoundationPayload {
  status: "ready" | "generating" | "missing" | "error";
  sections: FoundationSections | null;
  wordCount: number;
  model: string | null;
  generatedAt: string | null;
  lastQuarterRef: string | null;
  error: string | null;
}

const inflight = new Map<string, Promise<void>>();

function key(profile: Profile): string {
  return `${profile.clerkUserId}:${profile.chartHash}`;
}

/** "2026-Q2" style label used to detect when sections 8+9 must refresh. */
export function currentQuarterRef(date: Date = new Date()): string {
  const y = date.getUTCFullYear();
  const q = Math.floor(date.getUTCMonth() / 3) + 1;
  return `${y}-Q${q}`;
}

export async function getFoundationFor(
  profile: Profile,
): Promise<FoundationReading | null> {
  const rows = await db
    .select()
    .from(foundationReadingsTable)
    .where(
      and(
        eq(foundationReadingsTable.clerkUserId, profile.clerkUserId),
        eq(foundationReadingsTable.chartHash, profile.chartHash),
      ),
    )
    .limit(1);
  return rows[0] ?? null;
}

async function persistGenerating(profile: Profile): Promise<void> {
  await db
    .insert(foundationReadingsTable)
    .values({
      clerkUserId: profile.clerkUserId,
      chartHash: profile.chartHash,
      status: "generating",
      sections: {} as Record<string, string>,
      wordCount: 0,
    })
    .onConflictDoUpdate({
      target: [
        foundationReadingsTable.clerkUserId,
        foundationReadingsTable.chartHash,
      ],
      set: { status: "generating", error: null },
    });
}

async function runFullGeneration(profile: Profile): Promise<void> {
  try {
    const insights = computeInsightsForProfile(profile);
    const result = await generateFoundationReading({
      dailyName: profile.dailyName,
      birthDate: profile.birthDate,
      birthHasTime: profile.birthHasTime,
      birthTime: profile.birthTime,
      birthLocationName: profile.birthLocationName,
      chart: insights.chart,
      numerology: insights.numerology,
      hd: insights.humanDesign,
      vedic: insights.vedic,
      jungian: insights.jungian,
    });
    await db
      .insert(foundationReadingsTable)
      .values({
        clerkUserId: profile.clerkUserId,
        chartHash: profile.chartHash,
        status: "ready",
        sections: result.sections as unknown as Record<string, string>,
        wordCount: result.wordCount,
        model: result.model,
        lastQuarterRef: currentQuarterRef(),
        error: null,
      })
      .onConflictDoUpdate({
        target: [
          foundationReadingsTable.clerkUserId,
          foundationReadingsTable.chartHash,
        ],
        set: {
          status: "ready",
          sections: result.sections as unknown as Record<string, string>,
          wordCount: result.wordCount,
          model: result.model,
          lastQuarterRef: currentQuarterRef(),
          error: null,
        },
      });
  } catch (err) {
    logger.error({ err }, "Foundation generation failed");
    await db
      .insert(foundationReadingsTable)
      .values({
        clerkUserId: profile.clerkUserId,
        chartHash: profile.chartHash,
        status: "error",
        sections: {} as Record<string, string>,
        wordCount: 0,
        error: (err as Error).message,
      })
      .onConflictDoUpdate({
        target: [
          foundationReadingsTable.clerkUserId,
          foundationReadingsTable.chartHash,
        ],
        set: {
          status: "error",
          error: (err as Error).message,
        },
      });
  }
}

async function runQuarterlyRefresh(
  profile: Profile,
  existing: FoundationReading,
): Promise<void> {
  try {
    const insights = computeInsightsForProfile(profile);
    const result = await refreshForwardSections(
      {
        dailyName: profile.dailyName,
        birthDate: profile.birthDate,
        birthHasTime: profile.birthHasTime,
        birthTime: profile.birthTime,
        birthLocationName: profile.birthLocationName,
        chart: insights.chart,
        numerology: insights.numerology,
        hd: insights.humanDesign,
        vedic: insights.vedic,
        jungian: insights.jungian,
      },
      existing.sections as unknown as FoundationSections,
    );
    await db
      .update(foundationReadingsTable)
      .set({
        sections: result.sections as unknown as Record<string, string>,
        wordCount: result.wordCount,
        model: result.model,
        lastQuarterRef: currentQuarterRef(),
        error: null,
      })
      .where(
        and(
          eq(foundationReadingsTable.clerkUserId, profile.clerkUserId),
          eq(foundationReadingsTable.chartHash, profile.chartHash),
        ),
      );
  } catch (err) {
    logger.error({ err }, "Foundation quarterly refresh failed");
    // Leave existing sections in place; don't downgrade status.
  }
}

export async function ensureFoundation(
  profile: Profile,
): Promise<FoundationPayload> {
  const existing = await getFoundationFor(profile);

  if (existing && existing.status === "ready") {
    // Quarterly refresh check for sections 8 + 9.
    const now = currentQuarterRef();
    if (existing.lastQuarterRef !== now) {
      const k = key(profile) + ":quarterly";
      if (!inflight.has(k)) {
        const p = runQuarterlyRefresh(profile, existing).finally(() =>
          inflight.delete(k),
        );
        inflight.set(k, p);
      }
    }
    return toPayload(existing);
  }
  if (existing && existing.status === "generating") {
    return toPayload(existing);
  }
  if (existing && existing.status === "error") {
    // Hard-fail terminal state. Do NOT auto-retry — that would re-spend the
    // Anthropic budget on every GET. Regeneration must be explicit via the
    // POST /me/foundation route.
    return toPayload(existing);
  }
  // Start full generation.
  await persistGenerating(profile);
  const k = key(profile);
  if (!inflight.has(k)) {
    const p = runFullGeneration(profile).finally(() => inflight.delete(k));
    inflight.set(k, p);
  }
  return {
    status: "generating",
    sections: null,
    wordCount: 0,
    model: null,
    generatedAt: null,
    lastQuarterRef: null,
    error: null,
  };
}

export async function regenerateFoundation(
  profile: Profile,
): Promise<FoundationPayload> {
  await persistGenerating(profile);
  const k = key(profile);
  if (!inflight.has(k)) {
    const p = runFullGeneration(profile).finally(() => inflight.delete(k));
    inflight.set(k, p);
  }
  return {
    status: "generating",
    sections: null,
    wordCount: 0,
    model: null,
    generatedAt: null,
    lastQuarterRef: null,
    error: null,
  };
}

export function toPayload(row: FoundationReading): FoundationPayload {
  if (row.status === "ready") {
    return {
      status: "ready",
      sections: row.sections as unknown as FoundationSections,
      wordCount: row.wordCount,
      model: row.model,
      generatedAt: row.updatedAt.toISOString(),
      lastQuarterRef: row.lastQuarterRef,
      error: null,
    };
  }
  return {
    status: row.status as "generating" | "error",
    sections: null,
    wordCount: 0,
    model: row.model,
    generatedAt: null,
    lastQuarterRef: row.lastQuarterRef,
    error: row.error,
  };
}
