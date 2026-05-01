import { eq } from "drizzle-orm";
import { db, profilesTable, type Profile } from "@workspace/db";

import { computeChartHash } from "./chartHash";

export async function getProfileByUserId(
  userId: string,
): Promise<Profile | null> {
  const rows = await db
    .select()
    .from(profilesTable)
    .where(eq(profilesTable.clerkUserId, userId))
    .limit(1);
  return rows[0] ?? null;
}

export interface UpsertInput {
  dailyName: string;
  birthDate: string;
  birthTime: string | null;
  birthHasTime: boolean;
  birthLat: number;
  birthLon: number;
  birthTimezone: string;
  birthLocationName: string;
  /**
   * Tri-state vitality preference. The three input states map as
   * follows, and this contract is mirrored in the OpenAPI description
   * for `UpsertProfileBody.vitalityGuidanceEnabled`:
   *
   *   - `undefined` → preserve the existing column value. Used by the
   *                   legacy PUT path that doesn't know about this
   *                   field, and by partial-update flows in general.
   *   - `boolean`   → write the explicit answer (true = opted in,
   *                   false = opted out).
   *   - `null`      → reset to "never asked"; the inline calendar
   *                   prompt will re-appear on next page load.
   *                   No first-party client sends this today; it's
   *                   wired up for admin / test flows.
   */
  vitalityGuidanceEnabled?: boolean | null;
}

export async function upsertProfile(
  userId: string,
  input: UpsertInput,
): Promise<Profile> {
  const chartHash = computeChartHash({
    dailyName: input.dailyName,
    birthDate: input.birthDate,
    birthTime: input.birthTime,
    birthHasTime: input.birthHasTime,
    birthLat: input.birthLat,
    birthLon: input.birthLon,
    birthTimezone: input.birthTimezone,
  });
  const existing = await getProfileByUserId(userId);
  if (existing) {
    const updateSet: Partial<typeof profilesTable.$inferInsert> = {
      dailyName: input.dailyName,
      birthDate: input.birthDate,
      birthTime: input.birthTime,
      birthHasTime: input.birthHasTime,
      birthLat: input.birthLat,
      birthLon: input.birthLon,
      birthTimezone: input.birthTimezone,
      birthLocationName: input.birthLocationName,
      chartHash,
      onboardingCompleted: true,
    };
    if (input.vitalityGuidanceEnabled !== undefined) {
      updateSet.vitalityGuidanceEnabled = input.vitalityGuidanceEnabled;
    }
    const updated = await db
      .update(profilesTable)
      .set(updateSet)
      .where(eq(profilesTable.clerkUserId, userId))
      .returning();
    return updated[0]!;
  }
  const inserted = await db
    .insert(profilesTable)
    .values({
      clerkUserId: userId,
      dailyName: input.dailyName,
      birthDate: input.birthDate,
      birthTime: input.birthTime,
      birthHasTime: input.birthHasTime,
      birthLat: input.birthLat,
      birthLon: input.birthLon,
      birthTimezone: input.birthTimezone,
      birthLocationName: input.birthLocationName,
      chartHash,
      onboardingCompleted: true,
      vitalityGuidanceEnabled:
        input.vitalityGuidanceEnabled === undefined
          ? null
          : input.vitalityGuidanceEnabled,
    })
    .returning();
  return inserted[0]!;
}

export function profileToPayload(profile: Profile) {
  return {
    dailyName: profile.dailyName,
    legalName: profile.legalName,
    birthDate: profile.birthDate,
    birthTime: profile.birthTime,
    birthHasTime: profile.birthHasTime,
    birthLat: profile.birthLat,
    birthLon: profile.birthLon,
    birthTimezone: profile.birthTimezone,
    birthLocationName: profile.birthLocationName,
    onboardingCompleted: profile.onboardingCompleted,
    chartHash: profile.chartHash,
    vitalityGuidanceEnabled: profile.vitalityGuidanceEnabled,
  };
}
