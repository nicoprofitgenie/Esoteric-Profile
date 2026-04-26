import { Router, type IRouter } from "express";

import { requireAuth, type AuthedRequest } from "../middlewares/requireAuth";
import { getProfileByUserId } from "../lib/profileService";
import {
  ensureFoundation,
  regenerateFoundation,
} from "../lib/foundationService";

const router: IRouter = Router();

router.get("/me/foundation", requireAuth, async (req, res) => {
  const userId = (req as AuthedRequest).userId;
  const profile = await getProfileByUserId(userId);
  if (!profile || !profile.onboardingCompleted) {
    res.status(409).json({ error: "Profile not yet completed" });
    return;
  }
  const payload = await ensureFoundation(profile);
  res.json(payload);
});

router.post("/me/foundation", requireAuth, async (req, res) => {
  const userId = (req as AuthedRequest).userId;
  const profile = await getProfileByUserId(userId);
  if (!profile || !profile.onboardingCompleted) {
    res.status(409).json({ error: "Profile not yet completed" });
    return;
  }
  const payload = await regenerateFoundation(profile);
  res.status(202).json(payload);
});

export default router;
