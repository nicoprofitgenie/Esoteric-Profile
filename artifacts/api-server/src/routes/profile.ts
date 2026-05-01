import { Router, type IRouter } from "express";
import { z } from "zod";
import { DateTime } from "luxon";
import { UpsertMyProfileBody } from "@workspace/api-zod";

import { requireAuth, type AuthedRequest } from "../middlewares/requireAuth";
import { isOperatorUserId } from "../middlewares/requireOperator";
import {
  getProfileByUserId,
  profileToPayload,
  upsertProfile,
} from "../lib/profileService";
import {
  IanaTimezoneString,
  IsoDateString,
  IsoTimeString,
  formatZodError,
} from "../lib/validation";

const router: IRouter = Router();

// Tighten the generated body so bad date/time/timezone strings 400 at the
// route boundary instead of throwing inside the ephemeris layer.
const ProfileUpsertSchema = UpsertMyProfileBody.extend({
  birthDate: IsoDateString,
  birthTime: IsoTimeString.nullish(),
  birthTimezone: IanaTimezoneString,
})
  .superRefine((data, ctx) => {
    // birthHasTime=true must come with a real HH:MM — otherwise the ephemeris
    // layer would silently fall back to noon and compute a wrong Ascendant.
    if (data.birthHasTime) {
      const t = (data.birthTime ?? "").trim();
      if (t.length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["birthTime"],
          message:
            "birthTime is required and must be HH:MM when birthHasTime is true",
        });
        return;
      }
    }
    // Cross-field: ensure date+time+zone resolves (e.g. catches DST gaps).
    const time = data.birthHasTime ? (data.birthTime ?? "12:00") : "12:00";
    const dt = DateTime.fromISO(`${data.birthDate}T${time}`, {
      zone: data.birthTimezone,
    });
    if (!dt.isValid) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["birthDate"],
        message: `Birth date/time is not valid in ${data.birthTimezone}: ${dt.invalidExplanation ?? "unknown"}`,
      });
    }
  });

router.get("/me/profile", requireAuth, async (req, res) => {
  const userId = (req as AuthedRequest).userId;
  const profile = await getProfileByUserId(userId);
  res.json({ profile: profile ? profileToPayload(profile) : null });
});

/**
 * Tells the client whether the signed-in user is on the operator allowlist.
 * Used by the app shell to decide whether to render the discoverable link
 * to `/admin/foundation-audits`. Returns `false` (not 503) when the
 * allowlist is unset or the user is not on it, so non-operators see no
 * trace of the surface — including no error states that would imply the
 * surface exists. The endpoint exposes ONLY the boolean; the allowlist
 * itself never leaves the server.
 */
router.get("/me/is-operator", requireAuth, (req, res) => {
  const userId = (req as AuthedRequest).userId;
  res.json({ isOperator: isOperatorUserId(userId) });
});

router.put("/me/profile", requireAuth, async (req, res) => {
  const userId = (req as AuthedRequest).userId;
  const parsed = ProfileUpsertSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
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
    // Pass through only when the client explicitly sent the field; an
    // omitted field preserves the existing value rather than clobbering
    // it to NULL. The Zod schema (re-extended generated body) accepts
    // boolean | null | undefined here.
    vitalityGuidanceEnabled:
      "vitalityGuidanceEnabled" in parsed.data
        ? (parsed.data.vitalityGuidanceEnabled ?? null)
        : undefined,
  });
  res.json({ profile: profileToPayload(updated) });
});

export default router;
