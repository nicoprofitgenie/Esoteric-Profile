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
  // If the user claims to know their birth time, we MUST receive a valid
  // HH:MM. Otherwise birthToUtc() silently falls back to noon and we'd
  // compute a wrong Ascendant/houses while the profile still claims
  // birthHasTime=true. PRD says no time → user must opt into the noon-default
  // explicitly via birthHasTime=false.
  if (parsed.data.birthHasTime) {
    const t = (parsed.data.birthTime ?? "").trim();
    if (!/^\d{2}:\d{2}(:\d{2})?$/.test(t)) {
      res.status(400).json({
        error:
          "birthTime is required and must be HH:MM when birthHasTime is true.",
      });
      return;
    }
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
