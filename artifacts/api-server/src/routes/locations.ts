import { Router, type IRouter } from "express";

import { requireAuth } from "../middlewares/requireAuth";
import { searchLocations } from "../lib/locations";

const router: IRouter = Router();

router.get("/locations/search", requireAuth, async (req, res) => {
  const q = String(req.query.q ?? "").trim();
  if (!q || q.length < 2) {
    res.status(400).json({ error: "q must be at least 2 characters" });
    return;
  }
  try {
    const results = await searchLocations(q);
    res.json({ results });
  } catch (err) {
    res.status(502).json({ error: (err as Error).message });
  }
});

export default router;
