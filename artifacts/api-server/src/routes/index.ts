import { Router, type IRouter } from "express";
import healthRouter from "./health";
import profileRouter from "./profile";
import insightsRouter from "./insights";
import foundationRouter from "./foundation";
import dailyRouter from "./daily";
import calendarRouter from "./calendar";
import locationsRouter from "./locations";

const router: IRouter = Router();

router.use(healthRouter);
router.use(profileRouter);
router.use(insightsRouter);
router.use(foundationRouter);
router.use(dailyRouter);
router.use(calendarRouter);
router.use(locationsRouter);

export default router;
