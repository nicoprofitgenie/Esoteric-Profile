import { DateTime, IANAZone } from "luxon";
import { z } from "zod";

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const ISO_TIME_RE = /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/;

let CACHED_TZ_SET: Set<string> | null = null;

function supportedTimeZones(): Set<string> | null {
  if (CACHED_TZ_SET) return CACHED_TZ_SET;
  const supported = (
    Intl as unknown as { supportedValuesOf?: (key: string) => string[] }
  ).supportedValuesOf;
  if (typeof supported !== "function") return null;
  try {
    CACHED_TZ_SET = new Set(supported("timeZone"));
    return CACHED_TZ_SET;
  } catch {
    return null;
  }
}

export function isValidIanaTimezone(tz: string): boolean {
  if (typeof tz !== "string" || tz.length === 0) return false;
  // Intl.supportedValuesOf is canonical but omits aliases like "UTC"/"GMT";
  // fall back to IANAZone so we don't regress on those.
  const set = supportedTimeZones();
  if (set?.has(tz)) return true;
  return IANAZone.isValidZone(tz);
}

export function isValidIsoDate(date: string): boolean {
  if (!ISO_DATE_RE.test(date)) return false;
  return DateTime.fromISO(date, { zone: "utc" }).isValid;
}

export function isValidIsoTime(time: string): boolean {
  return ISO_TIME_RE.test(time);
}

/**
 * `YYYY-MM-DD` ISO date that also resolves to a real calendar day. Refusing
 * "2026-02-31" at the route boundary keeps the ephemeris layer from throwing
 * a 500 on a user typo.
 */
export const IsoDateString = z
  .string()
  .refine((v) => ISO_DATE_RE.test(v), {
    message: "Must be an ISO date in YYYY-MM-DD format",
  })
  .refine((v) => DateTime.fromISO(v, { zone: "utc" }).isValid, {
    message: "Not a valid calendar date",
  });

/**
 * `HH:MM` or `HH:MM:SS` 24-hour clock string.
 */
export const IsoTimeString = z.string().refine((v) => ISO_TIME_RE.test(v), {
  message: "Must be a 24h time in HH:MM or HH:MM:SS format",
});

/**
 * IANA timezone identifier (e.g. "America/New_York"). Validated against
 * `Intl.supportedValuesOf("timeZone")` when available, with a Luxon fallback.
 */
export const IanaTimezoneString = z
  .string()
  .min(1)
  .refine((v) => isValidIanaTimezone(v), {
    message: "Must be a valid IANA timezone identifier",
  });

/**
 * Format a ZodError into a single-line, field-qualified message suitable for
 * a 400 response body.
 */
export function formatZodError(error: z.ZodError): string {
  return error.issues
    .map((issue) => {
      const path = issue.path.length > 0 ? issue.path.join(".") : "<root>";
      return `${path}: ${issue.message}`;
    })
    .join("; ");
}
