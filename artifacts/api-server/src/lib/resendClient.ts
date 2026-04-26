import { Resend } from "resend";

import { logger } from "./logger";

/**
 * Resend wiring for the operator digest email path.
 *
 * Two supported credential sources, in priority order:
 *
 *   1. The Replit Resend connection (auto-provisioned via the integrations
 *      system). The connection settings carry both an `api_key` and a
 *      verified `from_email`, so a deployed Repl/Depl can email out without
 *      any manual env-var wiring.
 *
 *   2. Plain env vars (`RESEND_API_KEY` + `RESEND_FROM_EMAIL`). Useful for
 *      local dev, CI, and any deploy where the operator prefers explicit
 *      secrets management over the connector flow.
 *
 * If neither source is configured, every call returns null and the digest
 * scheduler treats that as a silent no-op — matching the task contract that
 * the operator email surface stays dormant until intentionally enabled.
 */

export interface ResendCredentials {
  apiKey: string;
  fromEmail: string;
}

interface ConnectionSettings {
  api_key?: string;
  from_email?: string;
}

interface ConnectionResponseItem {
  settings?: ConnectionSettings;
}

interface ConnectionResponse {
  items?: ConnectionResponseItem[];
}

async function fetchReplitResendCredentials(): Promise<ResendCredentials | null> {
  const hostname = process.env.REPLIT_CONNECTORS_HOSTNAME;
  if (!hostname) return null;

  const xReplitToken = process.env.REPL_IDENTITY
    ? "repl " + process.env.REPL_IDENTITY
    : process.env.WEB_REPL_RENEWAL
      ? "depl " + process.env.WEB_REPL_RENEWAL
      : null;
  if (!xReplitToken) return null;

  try {
    const res = await fetch(
      "https://" +
        hostname +
        "/api/v2/connection?include_secrets=true&connector_names=resend",
      {
        headers: {
          Accept: "application/json",
          "X-Replit-Token": xReplitToken,
        },
      },
    );
    if (!res.ok) {
      logger.warn(
        { status: res.status },
        "Resend connector lookup failed (non-2xx)",
      );
      return null;
    }
    const data = (await res.json()) as ConnectionResponse;
    const settings = data.items?.[0]?.settings;
    if (!settings?.api_key || !settings?.from_email) return null;
    return { apiKey: settings.api_key, fromEmail: settings.from_email };
  } catch (err) {
    logger.warn({ err }, "Resend connector lookup threw");
    return null;
  }
}

/**
 * Resolve Resend credentials from whichever source is available. Per the
 * Replit blueprint guidance, never cache the result — connector tokens can
 * rotate, and the digest scheduler runs infrequently enough that a fresh
 * lookup per send is cheap.
 */
export async function getResendCredentials(): Promise<ResendCredentials | null> {
  const envKey = process.env.RESEND_API_KEY;
  const envFrom = process.env.RESEND_FROM_EMAIL;
  if (envKey && envFrom) {
    return { apiKey: envKey, fromEmail: envFrom };
  }
  return await fetchReplitResendCredentials();
}

export interface ResendSendable {
  to: string[];
  subject: string;
  text: string;
  html: string;
}

/**
 * Send an email via Resend. Resolves credentials lazily so that the operator
 * can configure things in either order (env first, connector later, or the
 * other way round) without a server restart breaking sends.
 *
 * Returns the Resend message id on success, or null if no credentials are
 * configured. Throws on Resend API errors so the caller's structured logs
 * record the failure with full context.
 */
export async function sendOperatorEmail(
  payload: ResendSendable,
): Promise<string | null> {
  const creds = await getResendCredentials();
  if (!creds) return null;

  const client = new Resend(creds.apiKey);
  const result = await client.emails.send({
    from: creds.fromEmail,
    to: payload.to,
    subject: payload.subject,
    text: payload.text,
    html: payload.html,
  });
  if (result.error) {
    throw new Error(
      `Resend send failed: ${result.error.name}: ${result.error.message}`,
    );
  }
  return result.data?.id ?? null;
}
