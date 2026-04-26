import { Router, type IRouter } from "express";

import { requireAuth, type AuthedRequest } from "../middlewares/requireAuth";
import { getProfileByUserId } from "../lib/profileService";
import { computeInsightsForProfile } from "../lib/insights";
import { computeDailyResonance } from "../lib/dailyResonance";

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

  const insights = computeInsightsForProfile(profile);
  const resonance = computeDailyResonance({
    date,
    timezone: tz,
    natal: insights.chart,
    hd: insights.humanDesign,
    natalBirthDate: profile.birthDate,
    dailyName: profile.dailyName,
  });
  res.json(resonance);
});

export default router;
