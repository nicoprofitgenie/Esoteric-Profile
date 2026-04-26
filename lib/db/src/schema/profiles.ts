import {
  pgTable,
  text,
  uuid,
  doublePrecision,
  boolean,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const profilesTable = pgTable(
  "profiles",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    clerkUserId: text("clerk_user_id").notNull(),
    dailyName: text("daily_name").notNull(),
    legalName: text("legal_name"),
    birthDate: text("birth_date").notNull(),
    birthTime: text("birth_time"),
    birthHasTime: boolean("birth_has_time").notNull().default(false),
    birthLat: doublePrecision("birth_lat").notNull(),
    birthLon: doublePrecision("birth_lon").notNull(),
    birthTimezone: text("birth_timezone").notNull(),
    birthLocationName: text("birth_location_name").notNull(),
    chartHash: text("chart_hash").notNull(),
    onboardingCompleted: boolean("onboarding_completed").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => ({
    clerkUserIdIdx: uniqueIndex("profiles_clerk_user_id_idx").on(table.clerkUserId),
  }),
);

export const insertProfileSchema = createInsertSchema(profilesTable).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});
export type InsertProfile = z.infer<typeof insertProfileSchema>;
export type Profile = typeof profilesTable.$inferSelect;
