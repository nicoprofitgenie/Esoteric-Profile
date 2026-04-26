import { Router, type IRouter } from "express";
import { DateTime } from "luxon";

import { requireAuth, type AuthedRequest } from "../middlewares/requireAuth";
import { getProfileByUserId } from "../lib/profileService";
import { computeCalendar } from "../lib/calendarService";
import {
  getWindowReading,
  type WindowKind,
} from "../lib/windowReading";

const router: IRouter = Router();

const VALID_KINDS: readonly WindowKind[] = [
  "sacred",
  "compound",
  "birth-echo",
  "new-moon",
  "full-moon",
  "daily",
];

router.get("/me/calendar/window", requireAuth, async (req, res) => {
  const userId = (req as AuthedRequest).userId;
  const profile = await getProfileByUserId(userId);
  if (!profile || !profile.onboardingCompleted) {
    res.status(409).json({ error: "Profile not yet completed" });
    return;
  }
  const date = String(req.query.date ?? "").trim();
  const kind = String(req.query.kind ?? "").trim() as WindowKind;
  const name =
    typeof req.query.name === "string" && req.query.name.length > 0
      ? req.query.name
      : undefined;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    res.status(400).json({ error: "Invalid date (expected YYYY-MM-DD)" });
    return;
  }
  if (!VALID_KINDS.includes(kind)) {
    res
      .status(400)
      .json({ error: `Invalid kind (expected one of ${VALID_KINDS.join(", ")})` });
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
  const start = String(req.query.start ?? "").trim();
  const end = String(req.query.end ?? "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end)) {
    res.status(400).json({ error: "Invalid start/end date" });
    return;
  }
  const startDt = DateTime.fromISO(start);
  const endDt = DateTime.fromISO(end);
  if (endDt < startDt) {
    res.status(400).json({ error: "end must be >= start" });
    return;
  }
  const days = endDt.diff(startDt, "days").days;
  if (days > 62) {
    res.status(400).json({ error: "Range too large (max 62 days)" });
    return;
  }
  const payload = computeCalendar({ profile, start, end });
  res.json(payload);
});

export default router;
