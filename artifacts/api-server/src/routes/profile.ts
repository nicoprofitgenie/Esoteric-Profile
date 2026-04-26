import { Router, type IRouter } from "express";
import { UpsertMyProfileBody } from "@workspace/api-zod";

import { requireAuth, type AuthedRequest } from "../middlewares/requireAuth";
import {
  getProfileByUserId,
  profileToPayload,
  upsertProfile,
} from "../lib/profileService";

const router: IRouter = Router();

router.get("/me/profile", requireAuth, async (req, res) => {
  const userId = (req as AuthedRequest).userId;
  const profile = await getProfileByUserId(userId);
  res.json({ profile: profile ? profileToPayload(profile) : null });
});

router.put("/me/profile", requireAuth, async (req, res) => {
  const userId = (req as AuthedRequest).userId;
  const parsed = UpsertMyProfileBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const updated = await upsertProfile(userId, {
    dailyName: parsed.data.dailyName,
    birthDate: parsed.data.birthDate,
    birthTime: parsed.data.birthTime ?? null,
    birthHasTime: parsed.data.birthHasTime,
    birthLat: parsed.data.birthLat,
    birthLon: parsed.data.birthLon,
    birthTimezone: parsed.data.birthTimezone,
    birthLocationName: parsed.data.birthLocationName,
  });
  res.json({ profile: profileToPayload(updated) });
});

export default router;
