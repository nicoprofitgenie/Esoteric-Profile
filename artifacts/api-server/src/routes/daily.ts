import { Router, type IRouter } from "express";
import { z } from "zod";
import { DateTime } from "luxon";

import { requireAuth, type AuthedRequest } from "../middlewares/requireAuth";
import { getProfileByUserId } from "../lib/profileService";
import { computeInsightsForProfile } from "../lib/insights";
import {
  computeDailyResonance,
  type DailyResonance,
} from "../lib/dailyResonance";
import { getCachedDaily, setCachedDaily } from "../lib/windowReading";
import {
  IanaTimezoneString,
  IsoDateString,
  formatZodError,
} from "../lib/validation";

const router: IRouter = Router();

const DailyQuerySchema = z.object({
  date: IsoDateString,
  tz: IanaTimezoneString.optional(),
  refresh: z.string().optional(),
});

router.get("/me/daily", requireAuth, async (req, res) => {
  const userId = (req as AuthedRequest).userId;
  const profile = await getProfileByUserId(userId);
  if (!profile || !profile.onboardingCompleted) {
    res.status(409).json({ error: "Profile not yet completed" });
    return;
  }
  const parsed = DailyQuerySchema.safeParse({
    date: typeof req.query.date === "string" ? req.query.date.trim() : "",
    tz:
      typeof req.query.tz === "string" && req.query.tz.length > 0
        ? req.query.tz
        : undefined,
    refresh: typeof req.query.refresh === "string" ? req.query.refresh : undefined,
  });
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }
  const { date } = parsed.data;
  const tz = parsed.data.tz ?? profile.birthTimezone;
  // Cross-field: confirm date resolves in the chosen tz.
  const probe = DateTime.fromISO(date, { zone: tz });
  if (!probe.isValid) {
    res.status(400).json({
      error: `date: not valid in timezone ${tz}: ${probe.invalidExplanation ?? "unknown"}`,
    });
    return;
  }
  const noCache = parsed.data.refresh === "1";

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
