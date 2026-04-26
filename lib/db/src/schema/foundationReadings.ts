import {
  pgTable,
  text,
  uuid,
  integer,
  jsonb,
  boolean,
  timestamp,
  uniqueIndex,
  index,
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
    /**
     * High-water mark used by the operator failure digest. Set to "now" the
     * moment a failed row is included in a successfully sent digest email so
     * subsequent digest runs can skip it as long as the row hasn't been
     * regenerated. The digest treats a row as un-notified when this is null
     * OR strictly less than `updated_at` — so a re-failure (which bumps
     * `updated_at` via `$onUpdate`) automatically re-qualifies the row.
     *
     * Updates to this column intentionally bypass the `updated_at`
     * `$onUpdate` hook (see `markFoundationDigestNotified`) so that
     * watermarking the row does not itself look like a regeneration.
     */
    digestNotifiedAt: timestamp("digest_notified_at", { withTimezone: true }),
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

/**
 * Append-only audit trail. Each row records ONE Foundation generation attempt
 * (i.e. one call to `runFullGeneration` — which itself may have made 1 or 2
 * model calls because of the gate retry; that is summarised by `attemptCount`
 * + `retried`).
 *
 * The latest-snapshot fields on `foundation_readings` get overwritten on every
 * regeneration, which makes it impossible for operators to spot patterns like
 * "this profile fails 3 of 5 attempts" or to compare today's regression
 * against yesterday's known-good baseline. This table preserves the full
 * trail per (clerkUserId, chartHash).
 *
 * No FK to `foundation_readings` because the linkage is conceptual
 * (clerkUserId + chartHash); a regeneration can replace the row but the
 * history of the prior generations should still be queryable.
 */
export const foundationAuditHistoryTable = pgTable(
  "foundation_audit_history",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    clerkUserId: text("clerk_user_id").notNull(),
    chartHash: text("chart_hash").notNull(),
    /** Terminal status of this attempt: "ready" or "error". */
    status: text("status").notNull(),
    /**
     * Full `FoundationAuditReport`. Null when the generation threw before the
     * audit could run (e.g. Anthropic outage, JSON parse failure not handled
     * by the lenient parser).
     */
    auditReport: jsonb("audit_report"),
    /** True when the gate forced a retry (so attemptCount === 2). */
    retried: boolean("retried").notNull().default(false),
    /** Number of model calls this generation consumed (0 for non-gate throws,
     *  1 for clean first pass, 2 for retried). */
    attemptCount: integer("attempt_count").notNull().default(0),
    /** Total word count for this attempt — uses the audit's totalWordCount
     *  when available so it is always honest, even for rejected readings. */
    wordCount: integer("word_count").notNull().default(0),
    model: text("model"),
    /** Top-level error string when status="error" (mirrors
     *  `foundation_readings.error`). */
    error: text("error"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => ({
    /** Profile-scoped lookup ordered by time — covers the per-profile history
     *  query that the admin endpoint performs. */
    profileIdx: index("foundation_audit_history_profile_idx").on(
      table.clerkUserId,
      table.chartHash,
      table.createdAt,
    ),
  }),
);

export type FoundationAuditHistoryRow =
  typeof foundationAuditHistoryTable.$inferSelect;
export type InsertFoundationAuditHistoryRow =
  typeof foundationAuditHistoryTable.$inferInsert;
