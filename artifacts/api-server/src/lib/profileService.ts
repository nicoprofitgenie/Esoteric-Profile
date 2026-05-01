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
  // Tri-state: undefined = preserve, boolean = write, null = reset to "never asked".
  // Mirrored in the OpenAPI description for UpsertProfileBody.vitalityGuidanceEnabled.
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
