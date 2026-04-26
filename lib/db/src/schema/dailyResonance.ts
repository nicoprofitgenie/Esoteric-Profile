import {
  pgTable,
  text,
  uuid,
  integer,
  jsonb,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const dailyResonanceTable = pgTable(
  "daily_resonance",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    clerkUserId: text("clerk_user_id").notNull(),
    chartHash: text("chart_hash").notNull(),
    date: text("date").notNull(),
    timezone: text("timezone").notNull().default(""),
    score: integer("score").notNull(),
    payload: jsonb("payload").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => ({
    userDateIdx: uniqueIndex("daily_resonance_user_date_tz_idx").on(
      table.clerkUserId,
      table.chartHash,
      table.date,
      table.timezone,
    ),
  }),
);

export const insertDailyResonanceSchema = createInsertSchema(
  dailyResonanceTable,
).omit({
  id: true,
  createdAt: true,
});
export type InsertDailyResonance = z.infer<typeof insertDailyResonanceSchema>;
export type DailyResonance = typeof dailyResonanceTable.$inferSelect;
