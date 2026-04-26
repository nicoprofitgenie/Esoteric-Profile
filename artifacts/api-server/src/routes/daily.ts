import { Router, type IRouter } from "express";
import { DateTime } from "luxon";

import { requireAuth, type AuthedRequest } from "../middlewares/requireAuth";
import { getProfileByUserId } from "../lib/profileService";
import { computeInsightsForProfile } from "../lib/insights";
import {
  computeDailyResonance,
  type DailyResonance,
} from "../lib/dailyResonance";
import { getCachedDaily, setCachedDaily } from "../lib/windowReading";

const router: IRouter = Router();

router.get("/me/daily", requireAuth, async (req, res) => {
  const userId = (req as AuthedRequest).userId;
  const profile = await getProfileByUserId(userId);
  if (!profile || !profile.onboardingCompleted) {
    res.status(409).json({ error: "Profile not yet completed" });
    return;
  }
  const date = String(req.query.date ?? "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    res.status(400).json({ error: "Invalid date (expected YYYY-MM-DD)" });
    return;
  }
  const tz =
    typeof req.query.tz === "string" && req.query.tz.length > 0
      ? req.query.tz
      : profile.birthTimezone;
  // Reject invalid IANA zones (e.g. "Foo/Bar") and impossible calendar dates
  // (e.g. 2026-02-31) before they reach Luxon/ephemeris and produce a 500.
  const probe = DateTime.fromISO(date, { zone: tz });
  if (!probe.isValid) {
    res.status(400).json({
      error: `Invalid date or timezone: ${probe.invalidExplanation ?? "unknown"}`,
    });
    return;
  }
  const noCache = req.query.refresh === "1";

  if (!noCache) {
    const cached = (await getCachedDaily({
      clerkUserId: profile.clerkUserId,
      chartHash: profile.chartHash,
      date,
      timezone: tz,
    })) as DailyResonance | null;
    if (cached) {
      res.setHeader("X-Cache", "HIT");
      res.json(cached);
      return;
    }
  }

  const insights = computeInsightsForProfile(profile);
  const resonance = computeDailyResonance({
    date,
    timezone: tz,
    natal: insights.chart,
    hd: insights.humanDesign,
    natalBirthDate: profile.birthDate,
    dailyName: profile.dailyName,
  });

  await setCachedDaily({
    clerkUserId: profile.clerkUserId,
    chartHash: profile.chartHash,
    date,
    timezone: tz,
    score: resonance.score,
    payload: resonance,
  });
  res.setHeader("X-Cache", "MISS");
  res.json(resonance);
});

export default router;
