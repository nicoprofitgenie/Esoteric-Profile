import {
  pgTable,
  text,
  uuid,
  integer,
  jsonb,
  boolean,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const foundationReadingsTable = pgTable(
  "foundation_readings",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    clerkUserId: text("clerk_user_id").notNull(),
    chartHash: text("chart_hash").notNull(),
    status: text("status").notNull().default("ready"),
    sections: jsonb("sections").$type<Record<string, string>>().notNull(),
    wordCount: integer("word_count").notNull().default(0),
    model: text("model"),
    error: text("error"),
    /**
     * Quarter reference for sections 8 (Forward Calendar) and 9 (Practice Set).
     * When the current quarter differs from this value, those two sections are
     * regenerated while sections 1–7 stay cached.
     */
    lastQuarterRef: text("last_quarter_ref"),
    /**
     * Persisted Foundation audit report from the most recent generation
     * attempt — pass or fail. Mirrors the `FoundationAuditReport` shape the
     * audit module returns, stored as JSON so operators can triage voice /
     * length / forbidden-phrase regressions without grepping deployment
     * logs. Null only for legacy rows generated before this column existed.
     */
    auditReport: jsonb("audit_report"),
    /**
     * True when the model needed a second attempt to satisfy the gate. Set
     * for both successful retries (status=ready, retried=true) and gate
     * failures after retry (status=error, retried=true). Indexed-friendly
     * default of false keeps backfill trivial.
     */
    retried: boolean("retried").notNull().default(false),
    /**
     * Number of model attempts the most recent generation consumed (1 or 2).
     * Useful for spotting cost spikes and for the operator triage list.
     */
    attemptCount: integer("attempt_count").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => ({
    chartHashIdx: uniqueIndex("foundation_readings_chart_hash_idx").on(
      table.clerkUserId,
      table.chartHash,
    ),
  }),
);

export const insertFoundationReadingSchema = createInsertSchema(
  foundationReadingsTable,
).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});
export type InsertFoundationReading = z.infer<typeof insertFoundationReadingSchema>;
export type FoundationReading = typeof foundationReadingsTable.$inferSelect;
