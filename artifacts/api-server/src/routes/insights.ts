import { Router, type IRouter } from "express";

import { requireAuth, type AuthedRequest } from "../middlewares/requireAuth";
import { getProfileByUserId } from "../lib/profileService";
import { computeInsightsForProfile, chartToWirePayload } from "../lib/insights";

const router: IRouter = Router();

router.get("/me/insights", requireAuth, async (req, res) => {
  const userId = (req as AuthedRequest).userId;
  const profile = await getProfileByUserId(userId);
  if (!profile || !profile.onboardingCompleted) {
    res.status(409).json({ error: "Profile not yet completed" });
    return;
  }
  const insights = computeInsightsForProfile(profile);
  res.json({
    astrology: chartToWirePayload(insights.chart),
    numerology: insights.numerology,
    humanDesign: insights.humanDesign,
    vedic: insights.vedic,
    jungian: insights.jungian,
  });
});

export default router;
