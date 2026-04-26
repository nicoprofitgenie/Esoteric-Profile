import { Router, type IRouter } from "express";
import { z } from "zod";
import { DateTime } from "luxon";

import { requireAuth, type AuthedRequest } from "../middlewares/requireAuth";
import { getProfileByUserId } from "../lib/profileService";
import { computeCalendar } from "../lib/calendarService";
import {
  getWindowReading,
  type WindowKind,
} from "../lib/windowReading";
import { IsoDateString, formatZodError } from "../lib/validation";

const router: IRouter = Router();

const VALID_KINDS: readonly WindowKind[] = [
  "sacred",
  "compound",
  "birth-echo",
  "new-moon",
  "full-moon",
  "daily",
];

const WindowQuerySchema = z.object({
  date: IsoDateString,
  kind: z.enum(VALID_KINDS as unknown as [WindowKind, ...WindowKind[]], {
    errorMap: () => ({
      message: `Must be one of ${VALID_KINDS.join(", ")}`,
    }),
  }),
  name: z.string().min(1).optional(),
});

const CalendarRangeQuerySchema = z
  .object({
    start: IsoDateString,
    end: IsoDateString,
  })
  .superRefine((data, ctx) => {
    const startDt = DateTime.fromISO(data.start, { zone: "utc" });
    const endDt = DateTime.fromISO(data.end, { zone: "utc" });
    if (!startDt.isValid || !endDt.isValid) return;
    if (endDt < startDt) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["end"],
        message: "end must be on or after start",
      });
      return;
    }
    const days = endDt.diff(startDt, "days").days;
    if (days > 62) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["end"],
        message: "Range too large (max 62 days)",
      });
    }
  });

router.get("/me/calendar/window", requireAuth, async (req, res) => {
  const userId = (req as AuthedRequest).userId;
  const profile = await getProfileByUserId(userId);
  if (!profile || !profile.onboardingCompleted) {
    res.status(409).json({ error: "Profile not yet completed" });
    return;
  }
  const parsed = WindowQuerySchema.safeParse({
    date: typeof req.query.date === "string" ? req.query.date.trim() : "",
    kind: typeof req.query.kind === "string" ? req.query.kind.trim() : "",
    name:
      typeof req.query.name === "string" && req.query.name.length > 0
        ? req.query.name
        : undefined,
  });
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }
  const { date, kind, name } = parsed.data;
  // Cross-field: confirm date resolves in the profile's timezone.
  const dateProbe = DateTime.fromISO(date, { zone: profile.birthTimezone });
  if (!dateProbe.isValid) {
    res.status(400).json({
      error: `date: not valid in timezone ${profile.birthTimezone}: ${dateProbe.invalidExplanation ?? "unknown"}`,
    });
    return;
  }
  const reading = await getWindowReading({ profile, date, kind, name });
  if (!reading) {
    res
      .status(404)
      .json({ error: `No ${kind} window found for ${date}` });
    return;
  }
  res.json(reading);
});

router.get("/me/calendar", requireAuth, async (req, res) => {
  const userId = (req as AuthedRequest).userId;
  const profile = await getProfileByUserId(userId);
  if (!profile || !profile.onboardingCompleted) {
    res.status(409).json({ error: "Profile not yet completed" });
    return;
  }
  const parsed = CalendarRangeQuerySchema.safeParse({
    start: typeof req.query.start === "string" ? req.query.start.trim() : "",
    end: typeof req.query.end === "string" ? req.query.end.trim() : "",
  });
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }
  const { start, end } = parsed.data;
  // Validate against the profile's tz so e.g. 2026-02-31 is rejected with 400
  // instead of throwing inside calendarService.
  const startDt = DateTime.fromISO(start, { zone: profile.birthTimezone });
  const endDt = DateTime.fromISO(end, { zone: profile.birthTimezone });
  if (!startDt.isValid || !endDt.isValid) {
    res.status(400).json({
      error: `start/end: not valid in timezone ${profile.birthTimezone}: ${
        startDt.invalidExplanation ?? endDt.invalidExplanation ?? "unknown"
      }`,
    });
    return;
  }
  const payload = computeCalendar({ profile, start, end });
  res.json(payload);
});

export default router;
