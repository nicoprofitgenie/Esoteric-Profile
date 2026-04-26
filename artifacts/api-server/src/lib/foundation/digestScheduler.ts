import cron from "node-cron";

import { logger } from "../logger";
import { sendOperatorEmail, getResendCredentials } from "../resendClient";
import {
  buildFoundationFailureDigest,
  markFoundationDigestNotified,
} from "./digest";
import {
  renderDigestSubject,
  renderDigestText,
  renderDigestHtml,
} from "./digestEmail";

/**
 * Daily-by-default scheduler that emails the operator team a digest of
 * Foundation Reading generations that landed as `status='error'` in the
 * lookback window. The whole thing is opt-in via env:
 *
 *   OPERATOR_DIGEST_EMAILS         comma-separated recipient list (REQUIRED)
 *   OPERATOR_DIGEST_CRON           cron expression (default: `0 9 * * *` UTC)
 *   OPERATOR_DIGEST_LOOKBACK_HOURS hours to look back (default: 24)
 *   OPERATOR_DIGEST_TIMEZONE       IANA TZ for the cron schedule (default: UTC)
 *
 * Resend credentials come from either the Replit Resend connection or from
 * `RESEND_API_KEY` + `RESEND_FROM_EMAIL`. If neither recipients nor Resend
 * credentials are configured, this module is a silent no-op — exactly as
 * the task specifies.
 *
 * The cron job is wired so a failed run never crashes the server. Send
 * errors are logged with `err`-keyed structured fields and the next tick
 * fires normally.
 */

const DEFAULT_CRON = "0 9 * * *"; // 09:00 daily
const DEFAULT_LOOKBACK_HOURS = 24;
const DEFAULT_TZ = "UTC";

function parseRecipients(raw: string | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

function parseLookbackHours(raw: string | undefined): number {
  if (!raw) return DEFAULT_LOOKBACK_HOURS;
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return DEFAULT_LOOKBACK_HOURS;
  // Clamp to a sane range so a typo can't pull "the last 10 years" of rows.
  return Math.min(24 * 30, n);
}

export interface DigestRunResult {
  /** True if a send was attempted (recipients + credentials present). */
  attempted: boolean;
  /** True if Resend accepted the message. */
  sent: boolean;
  /** Number of failed-after-retry rows in the digest window. */
  failures: number;
  /** Resend message id when sent. */
  messageId: string | null;
  /** The email subject for log/observability convenience. */
  subject: string;
  /** Reason for skipping when `attempted=false` or `sent=false`. */
  skipReason?: string;
}

export interface RunDigestOptions {
  /** Override the recipient list (testing / manual route). */
  recipients?: string[];
  /** Override the lookback window. */
  lookbackHours?: number;
  /** "Now" — defaults to `new Date()`; injected for tests. */
  now?: Date;
  /**
   * Whether to apply (and advance) the per-row "already notified" watermark.
   * Defaults to true — the cron path always wants strictly-incremental
   * digests so consecutive runs don't duplicate failures. The manual admin
   * trigger forwards the operator's `?applyWatermark=` choice here so an
   * ad-hoc triage send can pull the full window without consuming the
   * watermark.
   */
  applyWatermark?: boolean;
}

/**
 * Build and send the digest once. Designed to be safe to call manually (from
 * an admin route) or from the scheduler — does not throw on send failure;
 * returns a structured result instead.
 */
export async function runFoundationDigestOnce(
  opts: RunDigestOptions = {},
): Promise<DigestRunResult> {
  const recipients =
    opts.recipients ?? parseRecipients(process.env.OPERATOR_DIGEST_EMAILS);
  const lookbackHours =
    opts.lookbackHours ?? parseLookbackHours(process.env.OPERATOR_DIGEST_LOOKBACK_HOURS);
  const now = opts.now ?? new Date();
  const applyWatermark = opts.applyWatermark ?? true;

  if (recipients.length === 0) {
    return {
      attempted: false,
      sent: false,
      failures: 0,
      messageId: null,
      subject: "",
      skipReason: "OPERATOR_DIGEST_EMAILS unset",
    };
  }

  const digest = await buildFoundationFailureDigest(now, lookbackHours, {
    applyWatermark,
  });
  const subject = renderDigestSubject(digest);

  // No failures → don't send. Operators who want positive heartbeats can wire
  // a separate "all clear" surface; for a digest, silence on success keeps
  // inbox noise down.
  if (digest.totals.failures === 0) {
    return {
      attempted: false,
      sent: false,
      failures: 0,
      messageId: null,
      subject,
      skipReason: "no failures in window",
    };
  }

  // Pre-flight credentials check so we can give a precise skipReason rather
  // than returning a bare "send failed" with no diagnostic.
  const creds = await getResendCredentials();
  if (!creds) {
    logger.warn(
      { recipients: recipients.length, failures: digest.totals.failures },
      "Foundation digest skipped — Resend credentials not configured",
    );
    return {
      attempted: true,
      sent: false,
      failures: digest.totals.failures,
      messageId: null,
      subject,
      skipReason:
        "Resend credentials not configured (need Replit Resend connection or RESEND_API_KEY + RESEND_FROM_EMAIL)",
    };
  }

  try {
    const messageId = await sendOperatorEmail({
      to: recipients,
      subject,
      text: renderDigestText(digest),
      html: renderDigestHtml(digest),
    });
    // Only advance the watermark when (a) the operator opted into it for this
    // run AND (b) Resend actually accepted the message. A `null` messageId
    // means the resend client soft-failed (e.g. invalid recipient) and the
    // operators didn't see this digest, so we must not mark the rows as
    // notified — otherwise the next cron tick would silently drop them.
    if (applyWatermark && messageId !== null) {
      await markFoundationDigestNotified(
        digest.items.map((it) => it.id),
        now,
      );
    }
    logger.info(
      {
        messageId,
        recipientCount: recipients.length,
        failures: digest.totals.failures,
        gateFailures: digest.totals.gateFailures,
        nonGateFailures: digest.totals.nonGateFailures,
        watermarkAdvanced: applyWatermark && messageId !== null,
      },
      "Foundation digest email sent",
    );
    return {
      attempted: true,
      sent: messageId !== null,
      failures: digest.totals.failures,
      messageId,
      subject,
    };
  } catch (err) {
    logger.error({ err }, "Foundation digest email send threw");
    return {
      attempted: true,
      sent: false,
      failures: digest.totals.failures,
      messageId: null,
      subject,
      skipReason: (err as Error).message,
    };
  }
}

let scheduledTask: ReturnType<typeof cron.schedule> | null = null;

export interface SchedulerStatus {
  enabled: boolean;
  cronExpression: string | null;
  recipientsCount: number;
  lookbackHours: number;
  timezone: string;
  reason?: string;
}

/**
 * Boot the scheduled digest. Idempotent — safe to call multiple times; only
 * the first call schedules the cron. No-op (with reason) when:
 *   - `OPERATOR_DIGEST_EMAILS` is unset / empty
 *   - The configured cron expression is invalid
 *
 * The scheduler does NOT pre-check Resend credentials — those are resolved
 * at fire time so an operator can connect Resend after server boot without
 * a restart.
 */
export function startFoundationDigestScheduler(): SchedulerStatus {
  const recipients = parseRecipients(process.env.OPERATOR_DIGEST_EMAILS);
  const cronExpression =
    process.env.OPERATOR_DIGEST_CRON?.trim() || DEFAULT_CRON;
  const lookbackHours = parseLookbackHours(
    process.env.OPERATOR_DIGEST_LOOKBACK_HOURS,
  );
  const timezone = process.env.OPERATOR_DIGEST_TIMEZONE?.trim() || DEFAULT_TZ;

  if (recipients.length === 0) {
    logger.info(
      "Foundation digest scheduler disabled — OPERATOR_DIGEST_EMAILS unset",
    );
    return {
      enabled: false,
      cronExpression: null,
      recipientsCount: 0,
      lookbackHours,
      timezone,
      reason: "OPERATOR_DIGEST_EMAILS unset",
    };
  }

  if (!cron.validate(cronExpression)) {
    logger.warn(
      { cronExpression },
      "Foundation digest scheduler disabled — invalid OPERATOR_DIGEST_CRON",
    );
    return {
      enabled: false,
      cronExpression,
      recipientsCount: recipients.length,
      lookbackHours,
      timezone,
      reason: "invalid cron expression",
    };
  }

  if (scheduledTask) {
    return {
      enabled: true,
      cronExpression,
      recipientsCount: recipients.length,
      lookbackHours,
      timezone,
    };
  }

  scheduledTask = cron.schedule(
    cronExpression,
    async () => {
      try {
        await runFoundationDigestOnce();
      } catch (err) {
        // runFoundationDigestOnce already swallows + logs known failure
        // modes; this catch is belt-and-suspenders against unexpected
        // throws (e.g. DB pool exhausted) so cron doesn't crash the proc.
        logger.error({ err }, "Foundation digest cron tick threw");
      }
    },
    { timezone },
  );

  logger.info(
    {
      cronExpression,
      recipientsCount: recipients.length,
      lookbackHours,
      timezone,
    },
    "Foundation digest scheduler started",
  );
  return {
    enabled: true,
    cronExpression,
    recipientsCount: recipients.length,
    lookbackHours,
    timezone,
  };
}

/** Test-only: tear down the cron task so tests don't leak handles. */
export function stopFoundationDigestScheduler(): void {
  if (scheduledTask) {
    scheduledTask.stop();
    scheduledTask = null;
  }
}
