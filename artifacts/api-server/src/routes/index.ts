import { Router, type IRouter } from "express";
import healthRouter from "./health";
import profileRouter from "./profile";
import insightsRouter from "./insights";
import foundationRouter from "./foundation";
import dailyRouter from "./daily";
import calendarRouter from "./calendar";
import locationsRouter from "./locations";
import adminFoundationAuditsRouter from "./adminFoundationAudits";

const router: IRouter = Router();

router.use(healthRouter);
router.use(profileRouter);
router.use(insightsRouter);
router.use(foundationRouter);
router.use(dailyRouter);
router.use(calendarRouter);
router.use(locationsRouter);
// Operator-only triage surface for the Foundation audit pipeline. Gated by
// requireAuth + requireOperator inside the router; safe to mount in every
// environment because non-operator requests get a 403/503 long before any
// audit data is touched.
router.use(adminFoundationAuditsRouter);

// Dev-only Foundation Reading audit smoke endpoint. Belt-and-suspenders gating:
// requires BOTH NODE_ENV !== "production" AND an explicit ENABLE_DEV_AUDIT
// opt-in flag. Even with that, the route itself enforces single-flight to
// prevent concurrent paid LLM invocations from racing each other.
// Uses a top-level await dynamic import so the devAudit module (and its
// transitive Anthropic client wiring) is never evaluated in production.
if (
  process.env.NODE_ENV !== "production" &&
  process.env.ENABLE_DEV_AUDIT === "true"
) {
  const { default: devAuditRouter } = await import("./devAudit");
  router.use(devAuditRouter);
}

export default router;
