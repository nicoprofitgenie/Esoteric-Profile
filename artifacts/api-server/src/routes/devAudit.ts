import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

import { Router, type IRouter } from "express";

import { auditFoundationReading, formatAuditReport } from "../lib/foundation/audit";
import { generateFoundationReading } from "../lib/foundation/generate";
import { computeInsightsForProfile } from "../lib/insights";
import { logger } from "../lib/logger";
import { SAMPLE_PROFILES } from "../scripts/sampleProfiles";

const router: IRouter = Router();

// Single-flight guard: only one dev audit run may be in-flight at a time.
// Prevents concurrent paid Anthropic generations from racing each other and
// stomping on shared output files in tmp/foundation-samples/.
let inFlight = false;

/**
 * Dev-only smoke endpoint for the Foundation Reading audit pipeline.
 *
 * This route is mounted ONLY when NODE_ENV !== "production" AND the
 * ENABLE_DEV_AUDIT env var is "true" (see the wiring in `routes/index.ts`).
 * It also enforces single-flight: concurrent runs return 409 to prevent
 * accidental duplicate paid Anthropic invocations.
 *
 * It generates real Foundation Readings against the
 * configured Anthropic integration for the synthetic sample profiles, runs
 * the standalone auditor over each result, and writes both the sections
 * JSON and the audit report to `artifacts/api-server/tmp/foundation-samples/`
 * so an operator (or the audit CLI in --file mode) can review the prose.
 *
 * Why a route instead of just running the script: a 5,000–6,500 word
 * Anthropic generation can take >2 minutes wall-clock, which is longer than
 * detached shells survive in our sandbox. Running inside the long-lived
 * api-server process avoids the silent SIGKILL and lets us observe the
 * full pipeline (including the streaming fix in `generate.ts`).
 *
 * Behavior: the request returns 202 immediately and runs the generation
 * asynchronously, writing results to disk as each profile finishes. Poll
 * the output directory or `tmp/foundation-samples/_dev-audit-status.json`
 * for progress.
 */
router.post("/dev/audit-foundation", async (req, res) => {
  if (inFlight) {
    res
      .status(409)
      .json({ error: "dev audit run already in flight; poll status file" });
    return;
  }
  const labelParam = (req.query.label ?? req.body?.label) as
    | string
    | undefined;
  let selected: typeof SAMPLE_PROFILES;
  if (labelParam) {
    const wanted = String(labelParam)
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    selected = SAMPLE_PROFILES.filter((p) =>
      wanted.includes(p.clerkUserId.replace(/^sample_/, "")),
    );
    if (selected.length === 0) {
      res
        .status(400)
        .json({ error: "no SAMPLE_PROFILES match label", label: labelParam });
      return;
    }
  } else {
    const count = Math.min(
      Math.max(1, Number(req.query.count ?? req.body?.count ?? 1)),
      SAMPLE_PROFILES.length,
    );
    selected = SAMPLE_PROFILES.slice(0, count);
  }
  const count = selected.length;
  const outDir = path.resolve(
    process.cwd(),
    "tmp",
    "foundation-samples",
  );
  const statusFile = path.join(outDir, "_dev-audit-status.json");

  await mkdir(outDir, { recursive: true });
  const startedAt = new Date().toISOString();
  await writeFile(
    statusFile,
    JSON.stringify(
      { state: "running", startedAt, count, completed: [], failures: [] },
      null,
      2,
    ),
  );

  res.status(202).json({
    state: "running",
    outDir,
    statusFile,
    count,
    profiles: selected.map((p) => p.clerkUserId.replace(/^sample_/, "")),
  });

  inFlight = true;
  // Fire-and-forget: do the work in the background so we don't depend on the
  // HTTP client staying connected for >2 minutes.
  void (async () => {
    try {
    const completed: Array<{
      label: string;
      wordCount: number;
      passed: boolean;
      retried: boolean;
      forbiddenHits: number;
      uncitedSections: number;
      elapsedMs: number;
    }> = [];
    const failures: Array<{ label: string; error: string }> = [];

    for (const profile of selected) {
      const label = profile.clerkUserId.replace(/^sample_/, "");
      const t0 = Date.now();
      try {
        const insights = computeInsightsForProfile(profile);
        const result = await generateFoundationReading({
          dailyName: profile.dailyName,
          birthDate: profile.birthDate,
          birthHasTime: profile.birthHasTime,
          birthTime: profile.birthTime,
          birthLocationName: profile.birthLocationName,
          chart: insights.chart,
          numerology: insights.numerology,
          hd: insights.humanDesign,
          vedic: insights.vedic,
          jungian: insights.jungian,
        });
        // Re-run the standalone auditor so the saved report reflects exactly
        // what `pnpm run audit:foundation -- --file …` would produce.
        const audit = auditFoundationReading(result.sections);
        const elapsedMs = Date.now() - t0;

        await writeFile(
          path.join(outDir, `${label}.json`),
          JSON.stringify(result.sections, null, 2),
        );
        await writeFile(
          path.join(outDir, `${label}.audit.txt`),
          `=== ${label} ===\n${formatAuditReport(audit)}`,
        );
        await writeFile(
          path.join(outDir, `${label}.meta.json`),
          JSON.stringify(
            {
              label,
              wordCount: result.wordCount,
              model: result.model,
              voiceGate: {
                passed: result.voiceGate.passed,
                retried: result.voiceGate.retried,
                forbiddenHits: result.voiceGate.forbiddenHits.length,
                uncitedSections: result.voiceGate.uncitedSectionKeys.length,
              },
              audit: {
                totalWordCount: audit.totalWordCount,
                passed: audit.passed,
                reasons: audit.reasons,
              },
              elapsedMs,
            },
            null,
            2,
          ),
        );

        completed.push({
          label,
          wordCount: result.wordCount,
          passed: result.voiceGate.passed,
          retried: result.voiceGate.retried,
          forbiddenHits: result.voiceGate.forbiddenHits.length,
          uncitedSections: result.voiceGate.uncitedSectionKeys.length,
          elapsedMs,
        });
        logger.info(
          { label, wordCount: result.wordCount, elapsedMs },
          "dev audit: profile complete",
        );
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        failures.push({ label, error: message });
        logger.error(
          { label, error: message },
          "dev audit: profile failed",
        );
      }

      await writeFile(
        statusFile,
        JSON.stringify(
          {
            state: "running",
            startedAt,
            count,
            completed,
            failures,
          },
          null,
          2,
        ),
      );
    }

    await writeFile(
      statusFile,
      JSON.stringify(
        {
          state: "done",
          startedAt,
          finishedAt: new Date().toISOString(),
          count,
          completed,
          failures,
        },
        null,
        2,
      ),
    );
    logger.info(
      { completed: completed.length, failures: failures.length },
      "dev audit: run complete",
    );
    } finally {
      inFlight = false;
    }
  })();
});

export default router;
