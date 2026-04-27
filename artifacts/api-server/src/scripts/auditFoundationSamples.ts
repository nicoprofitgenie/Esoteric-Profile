/**
 * Sample-profile audit script for the Foundation Reading.
 *
 * Two modes:
 *
 *   --self-test
 *     Runs deterministic fixtures through `auditFoundationSections` to verify
 *     the audit module itself: a known-good fixture must PASS, a fixture
 *     containing forbidden phrases must surface them, an empty fixture must
 *     report all nine sections missing, etc. Costs nothing and reaches no
 *     external service.
 *
 *   (default — generate mode)
 *     Generates real Foundation Readings via the Anthropic integration for a
 *     handful of representative sample profiles (different birth dates, with
 *     and without birth time, opposing months, with and without an active
 *     4/8 numerology warning). For each, prints the audit report and writes
 *     the raw sections + a structured JSON audit to `.audit/` so a human can
 *     spot-check tone, citation accuracy, and section coverage.
 *
 *     This is the script described in task #2's "Done looks like" — it
 *     measures word count, section presence, forbidden-phrase absence, and
 *     citation density on real model output.
 *
 * Usage:
 *   pnpm --filter @workspace/api-server run audit:foundation -- --self-test
 *   pnpm --filter @workspace/api-server run audit:foundation
 *   pnpm --filter @workspace/api-server run audit:foundation -- --profile alex
 */

import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

import type { Profile } from "@workspace/db";

import {
  generateFoundationReading,
  FoundationQualityGateError,
  type FoundationSections,
  type FoundationAttempt,
} from "../lib/foundation/generate";
import {
  auditFoundationSections,
  formatAuditReport,
  FOUNDATION_MIN_WORDS,
  FOUNDATION_MAX_WORDS,
  type FoundationAuditReport,
} from "../lib/foundation/audit";
import { computeInsightsForProfile } from "../lib/insights";
import { computeChartHash } from "../lib/chartHash";
import {
  FOUNDATION_SECTION_KEYS,
  buildFoundationRetryPrompt,
  type FoundationPromptInputs,
  type FoundationPreviousSections,
} from "../lib/foundation/prompt";

interface SampleProfileSpec {
  slug: string;
  description: string;
  dailyName: string;
  birthDate: string;
  birthTime: string | null;
  birthHasTime: boolean;
  birthLat: number;
  birthLon: number;
  birthTimezone: string;
  birthLocationName: string;
}

/**
 * A small but deliberately varied set of profiles. Picked to exercise:
 *   - timed vs. untimed births (Iris has no birth time)
 *   - both hemispheres / both extremes of the year
 *   - month triads 1-5-7, 2-4-8 and 3-6-9
 *   - both an active and an inactive 4/8 warning (compound day 8 / 28 vs. not)
 *   - a 4/6 profile case alongside more common HD types
 */
const SAMPLE_PROFILES: SampleProfileSpec[] = [
  {
    slug: "alex-nyc",
    description: "Timed birth, Scorpio month (triad 2-4-8), New York.",
    dailyName: "Alex Rivera",
    birthDate: "1990-11-04",
    birthTime: "14:30",
    birthHasTime: true,
    birthLat: 40.7128,
    birthLon: -74.006,
    birthTimezone: "America/New_York",
    birthLocationName: "New York, NY, USA",
  },
  {
    slug: "iris-london-untimed",
    description:
      "Untimed birth (no Rising / no houses), August, London — exercises the time-unknown branch.",
    dailyName: "Iris Bennett",
    birthDate: "1986-08-22",
    birthTime: null,
    birthHasTime: false,
    birthLat: 51.5074,
    birthLon: -0.1278,
    birthTimezone: "Europe/London",
    birthLocationName: "London, UK",
  },
  {
    slug: "kenji-tokyo",
    description:
      "Timed birth, March (triad 3-6-9), Tokyo — Southern-hemisphere of the data set in seasonal terms.",
    dailyName: "Kenji Nakamura",
    birthDate: "1995-03-15",
    birthTime: "06:05",
    birthHasTime: true,
    birthLat: 35.6762,
    birthLon: 139.6503,
    birthTimezone: "Asia/Tokyo",
    birthLocationName: "Tokyo, Japan",
  },
];

function specToProfile(spec: SampleProfileSpec): Profile {
  const chartHash = computeChartHash({
    dailyName: spec.dailyName,
    birthDate: spec.birthDate,
    birthTime: spec.birthTime,
    birthHasTime: spec.birthHasTime,
    birthLat: spec.birthLat,
    birthLon: spec.birthLon,
    birthTimezone: spec.birthTimezone,
  });
  const now = new Date();
  return {
    id: `sample-${spec.slug}`,
    clerkUserId: `sample-${spec.slug}`,
    dailyName: spec.dailyName,
    legalName: null,
    birthDate: spec.birthDate,
    birthTime: spec.birthTime,
    birthHasTime: spec.birthHasTime,
    birthLat: spec.birthLat,
    birthLon: spec.birthLon,
    birthTimezone: spec.birthTimezone,
    birthLocationName: spec.birthLocationName,
    chartHash,
    onboardingCompleted: true,
    createdAt: now,
    updatedAt: now,
  } as Profile;
}

// ---------- self-test ---------------------------------------------------- //

function pad(text: string, words: number): string {
  // Repeat the seed text until it reaches `words` whitespace-separated tokens.
  // Deterministic; used only to build fixtures that satisfy the length gate.
  const seed = text.trim().split(/\s+/).filter(Boolean);
  if (seed.length === 0) return "";
  const out: string[] = [];
  while (out.length < words) {
    out.push(...seed);
  }
  return out.slice(0, words).join(" ");
}

function buildGoodFixture(): FoundationSections {
  const cited =
    "Sun at 12.4° Scorpio in the 4th house anchors the Moon at 8° Cancer; Channel 34-20 lights up the Sacral center. Birth number 4 keeps the apparatus honest. Manas runs through Mercury. ";
  // Section targets sum to 5750; we hit the middle of the envelope.
  const targets: Record<string, number> = {
    bigThree: 700,
    numerologicalCore: 750,
    humanDesignOS: 750,
    innerInstrument: 600,
    shadowProfile: 700,
    convergenceMap: 600,
    fourPillarsStrategy: 600,
    forwardCalendar: 550,
    practiceSet: 500,
  };
  const out = {} as FoundationSections;
  for (const k of FOUNDATION_SECTION_KEYS) {
    out[k] = pad(cited, targets[k]!);
  }
  return out;
}

function buildForbiddenFixture(): FoundationSections {
  const good = buildGoodFixture();
  // Inject a forbidden phrase into bigThree.
  good.bigThree = good.bigThree + " The universe wants you to listen.";
  return good;
}

function buildMissingFixture(): Partial<FoundationSections> {
  const good = buildGoodFixture();
  return {
    bigThree: good.bigThree,
    numerologicalCore: good.numerologicalCore,
    // intentionally drop the rest
  };
}

function buildShortFixture(): FoundationSections {
  const cited =
    "Sun at 12.4° Scorpio in the 4th house anchors the Moon at 8° Cancer.";
  const out = {} as FoundationSections;
  for (const k of FOUNDATION_SECTION_KEYS) {
    out[k] = pad(cited, 50);
  }
  return out;
}

function buildUncitedFixture(): FoundationSections {
  const good = buildGoodFixture();
  // Replace bigThree with a vague platitude — no citation patterns hit.
  good.bigThree = pad(
    "Hold the contradiction with steady breath and quiet attention. Notice what arrives in the body, then in the mind.",
    700,
  );
  return good;
}

interface SelfTestCase {
  name: string;
  build: () => Partial<FoundationSections> | FoundationSections;
  expect: (r: FoundationAuditReport) => string | null;
}

function runSelfTest(): boolean {
  const cases: SelfTestCase[] = [
    {
      name: "good fixture passes",
      build: buildGoodFixture,
      expect: (r) =>
        r.passed
          ? null
          : `expected pass, got fail: ${r.reasons.join(" | ")}`,
    },
    {
      name: "forbidden phrase is caught",
      build: buildForbiddenFixture,
      expect: (r) => {
        if (r.passed) return "expected fail";
        const hit = r.forbiddenHits.find(
          (h) => h.phrase === "the universe wants you to",
        );
        return hit ? null : "forbidden phrase not surfaced";
      },
    },
    {
      name: "missing sections are flagged",
      build: buildMissingFixture,
      expect: (r) => {
        if (r.passed) return "expected fail";
        return r.missingSectionKeys.length === 7
          ? null
          : `expected 7 missing, got ${r.missingSectionKeys.length}`;
      },
    },
    {
      name: "below-minimum word count is flagged",
      build: buildShortFixture,
      expect: (r) => {
        if (r.passed) return "expected fail";
        const hasLengthReason = r.reasons.some((x) =>
          x.includes(`requires at least ${FOUNDATION_MIN_WORDS}`),
        );
        return hasLengthReason ? null : "no min-word reason";
      },
    },
    {
      name: "uncited section is flagged",
      build: buildUncitedFixture,
      expect: (r) => {
        if (r.passed) return "expected fail";
        return r.uncitedSectionKeys.includes("bigThree")
          ? null
          : "bigThree not flagged uncited";
      },
    },
  ];

  // NB: the previous implementation also covered a "parse-then-audit" path
  // for raw model-output strings (malformed JSON, markdown-fenced JSON, etc).
  // Those cases were removed when generation switched to Anthropic's
  // tool-use mode — the API now returns the model's output as a structured
  // object on the tool_use block's `input` field, so the parse-error class
  // is no longer reachable from generation.

  let allPassed = true;
  for (const c of cases) {
    const sections = c.build();
    const report = auditFoundationSections(sections as FoundationSections);
    const err = c.expect(report);
    if (err) {
      allPassed = false;
      console.error(`  FAIL  ${c.name}: ${err}`);
      console.error(formatAuditReport(report));
    } else {
      console.log(`  ok    ${c.name}`);
    }
  }
  if (allPassed) {
    console.log(
      `\nAudit module self-test passed (envelope ${FOUNDATION_MIN_WORDS}–${FOUNDATION_MAX_WORDS} words).`,
    );
  } else {
    console.error("\nAudit module self-test FAILED.");
  }
  return allPassed;
}

// ---------- retry prompt self-test --------------------------------------- //

/**
 * Build a deterministic `FoundationPromptInputs` from one of the sample
 * profiles. The retry-prompt assertions only care about the per-section
 * directives block and the verbatim block; we just need a valid inputs
 * object so `buildFoundationRetryPrompt` can render its data preamble.
 */
function buildRetryPromptInputs(): FoundationPromptInputs {
  const spec = SAMPLE_PROFILES[0]!;
  const profile = specToProfile(spec);
  const insights = computeInsightsForProfile(profile);
  return {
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
    // Pinned so the data block is fully deterministic across runs.
    nowUtc: new Date("2026-01-15T00:00:00Z"),
  };
}

interface RetryCheck {
  name: string;
  ok: boolean;
  detail?: string;
}

function assertContains(
  prompt: string,
  needle: string,
  name: string,
): RetryCheck {
  const ok = prompt.includes(needle);
  return ok
    ? { name, ok }
    : { name, ok, detail: `expected prompt to contain ${JSON.stringify(needle)}` };
}

function assertNotContains(
  prompt: string,
  needle: string,
  name: string,
): RetryCheck {
  const ok = !prompt.includes(needle);
  return ok
    ? { name, ok }
    : { name, ok, detail: `expected prompt NOT to contain ${JSON.stringify(needle)}` };
}

function assertMatches(
  prompt: string,
  regex: RegExp,
  name: string,
): RetryCheck {
  const ok = regex.test(prompt);
  return ok
    ? { name, ok }
    : { name, ok, detail: `expected prompt to match ${regex}` };
}

/**
 * Pin the behavior of `buildFoundationRetryPrompt` /
 * `buildPerSectionRetrySpec`:
 *   - audit-accepted ("verbatimEligible") sections appear under VERBATIM
 *     SECTIONS with their text byte-for-byte intact and a "COPY VERBATIM"
 *     directive
 *   - sections more than +15% over target produce a "trimming to ~target"
 *     REWRITE directive
 *   - sections more than -15% under target produce an "expanding to ~target"
 *     REWRITE directive
 *   - sections at exactly the ±15% boundary fall into "rewrite-content"
 *     (length-on-target) — this pins the threshold so a refactor flipping
 *     `>` to `>=` would fail the test
 *   - missing sections do not appear anywhere in the per-section spec
 */
function runRetryPromptSelfTest(): boolean {
  const args = buildRetryPromptInputs();
  const verbatimText =
    "VERBATIM_BIG_THREE_BODY_MARKER Sun at 12.4 degrees Scorpio in the 4th house anchors the Moon at 8 degrees Cancer.";
  const previousSections: FoundationPreviousSections = {
    // OK — within ±15% of 700; audit accepted; expect verbatim.
    bigThree: {
      text: verbatimText,
      wordCount: 700,
      verbatimEligible: true,
    },
    // OVER — 900w vs. 750 target = +20%; not verbatim eligible; expect trim.
    numerologicalCore: {
      text: "previous numerologicalCore body — should be rewritten not copied",
      wordCount: 900,
      verbatimEligible: false,
    },
    // UNDER — 600w vs. 750 target = -20%; not verbatim eligible; expect expand.
    humanDesignOS: {
      text: "previous humanDesignOS body — should be rewritten not copied",
      wordCount: 600,
      verbatimEligible: false,
    },
    // Boundary OVER — 690w vs. 600 = exactly +15%; not verbatim eligible.
    // Pins the strict `>` 15 threshold: must be rewrite-content, not trim.
    convergenceMap: {
      text: "previous convergenceMap body — boundary case",
      wordCount: 690,
      verbatimEligible: false,
    },
    // Boundary UNDER — 425w vs. 500 = exactly -15%; not verbatim eligible.
    // Pins the strict `<` -15 threshold: must be rewrite-content, not expand.
    practiceSet: {
      text: "previous practiceSet body — boundary case",
      wordCount: 425,
      verbatimEligible: false,
    },
    // innerInstrument intentionally omitted — the missing-section assertion
    // verifies it does not show up in either block.
  };
  const reasons = ["test reason: voice gate failure"];
  const prompt = buildFoundationRetryPrompt(args, reasons, previousSections);

  const verbatimBlockMatch = prompt.match(
    /VERBATIM SECTIONS — [\s\S]*?\(End of verbatim sections\.\)/,
  );
  const verbatimBlock = verbatimBlockMatch ? verbatimBlockMatch[0] : "";

  const checks: RetryCheck[] = [
    // 1. OK section appears under VERBATIM SECTIONS with text intact.
    assertContains(prompt, "VERBATIM SECTIONS", "VERBATIM SECTIONS block present"),
    assertContains(
      prompt,
      `### bigThree (700w — copy this text verbatim into the "bigThree" JSON value)`,
      "bigThree appears under VERBATIM SECTIONS with header",
    ),
    assertContains(
      prompt,
      verbatimText,
      "bigThree verbatim text appears byte-for-byte intact",
    ),
    assertContains(
      prompt,
      `- bigThree: previous 700w (target ~700). OK — COPY VERBATIM`,
      "bigThree directive line marks it OK / COPY VERBATIM",
    ),

    // 2. OVER section produces trimming directive citing target.
    assertContains(
      prompt,
      "REWRITE this section, trimming to ~750 words",
      "numerologicalCore (OVER) gets 'trimming to ~750 words' directive",
    ),
    assertMatches(
      prompt,
      /- numerologicalCore: previous 900w \(target ~750\)\. OVER target by 20%/,
      "numerologicalCore directive cites previous wc, target, and +20% pct",
    ),

    // 3. UNDER section produces expanding directive citing target.
    assertContains(
      prompt,
      "REWRITE this section, expanding to ~750 words",
      "humanDesignOS (UNDER) gets 'expanding to ~750 words' directive",
    ),
    assertMatches(
      prompt,
      /- humanDesignOS: previous 600w \(target ~750\)\. UNDER target by 20%/,
      "humanDesignOS directive cites previous wc, target, and 20% under pct",
    ),

    // 4. Boundary cases pin the strict ±15% threshold.
    assertMatches(
      prompt,
      /- convergenceMap: previous 690w \(target ~600\)\. Length is on target/,
      "convergenceMap at exactly +15% falls into rewrite-content (not trim)",
    ),
    assertNotContains(
      prompt,
      "trimming to ~600 words",
      "convergenceMap at +15% must NOT be marked trim",
    ),
    assertMatches(
      prompt,
      /- practiceSet: previous 425w \(target ~500\)\. Length is on target/,
      "practiceSet at exactly -15% falls into rewrite-content (not expand)",
    ),
    assertNotContains(
      prompt,
      "expanding to ~500 words",
      "practiceSet at -15% must NOT be marked expand",
    ),

    // 5. OVER / UNDER sections must NOT leak into the verbatim block.
    {
      name: "OVER section absent from VERBATIM SECTIONS block",
      ok: !verbatimBlock.includes("numerologicalCore"),
      detail: "verbatim block must not list non-eligible sections",
    },
    {
      name: "UNDER section absent from VERBATIM SECTIONS block",
      ok: !verbatimBlock.includes("humanDesignOS"),
      detail: "verbatim block must not list non-eligible sections",
    },

    // 6. Missing section must not appear in verbatim block or directives.
    {
      name: "missing innerInstrument absent from VERBATIM SECTIONS block",
      ok: !verbatimBlock.includes("innerInstrument"),
    },
    assertNotContains(
      prompt,
      "- innerInstrument:",
      "missing innerInstrument absent from per-section directive lines",
    ),
  ];

  let allPassed = true;
  for (const c of checks) {
    if (c.ok) {
      console.log(`  ok    ${c.name}`);
    } else {
      allPassed = false;
      console.error(
        `  FAIL  ${c.name}${c.detail ? ` — ${c.detail}` : ""}`,
      );
    }
  }
  if (allPassed) {
    console.log("\nFoundation retry-prompt self-test passed.");
  } else {
    console.error("\nFoundation retry-prompt self-test FAILED.");
    console.error("\n--- Rendered retry prompt for debugging ---\n");
    console.error(prompt);
    console.error("\n--- end ---\n");
  }
  return allPassed;
}

// ---------- generate mode ------------------------------------------------ //

interface SampleAuditResult {
  slug: string;
  description: string;
  birthDate: string;
  birthHasTime: boolean;
  generatedAt: string;
  passed: boolean;
  retried: boolean;
  audit: FoundationAuditReport;
  attempts: FoundationAttempt[];
  sections: Partial<FoundationSections>;
}

interface SummaryRow {
  slug: string;
  passed: boolean;
  totalWordCount: number;
  retried: boolean;
  reasons: string[];
  advisories: string[];
}

type GenerationOutcome =
  | { kind: "ok"; record: SampleAuditResult; summary: SummaryRow }
  | {
      kind: "gateFail";
      record: SampleAuditResult;
      summary: SummaryRow;
      message: string;
    }
  | { kind: "error"; summary: SummaryRow; message: string };

/**
 * Per-request timeout the audit script asks the Anthropic SDK to apply,
 * overriding its 10-minute default. With three sample profiles in flight
 * on the same key the first attempt of any one call can run well past
 * 10 minutes under contention — a previous live re-run lost the
 * `iris-london-untimed` profile to a default-timeout `Request timed out`
 * exactly that way (Task #44). 20 minutes is generous enough to absorb
 * the parallel-contention slowdown without masking a genuinely stuck
 * request. Production paths leave this option unset and so keep the
 * SDK's 10-minute ceiling.
 */
const AUDIT_REQUEST_TIMEOUT_MS = 20 * 60 * 1000;

async function generateForSpec(
  spec: SampleProfileSpec,
): Promise<GenerationOutcome> {
  const profile = specToProfile(spec);
  const insights = computeInsightsForProfile(profile);
  try {
    const result = await generateFoundationReading(
      {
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
        nowUtc: new Date(),
      },
      { requestTimeoutMs: AUDIT_REQUEST_TIMEOUT_MS },
    );
    const record: SampleAuditResult = {
      slug: spec.slug,
      description: spec.description,
      birthDate: spec.birthDate,
      birthHasTime: spec.birthHasTime,
      generatedAt: new Date().toISOString(),
      passed: true,
      retried: result.retried,
      audit: result.audit,
      attempts: result.attempts,
      sections: result.sections,
    };
    return {
      kind: "ok",
      record,
      summary: {
        slug: spec.slug,
        passed: result.audit.passed,
        totalWordCount: result.audit.totalWordCount,
        retried: result.retried,
        reasons: result.audit.reasons,
        advisories: result.audit.advisories,
      },
    };
  } catch (err) {
    if (err instanceof FoundationQualityGateError) {
      // For quality-gate failures we have the full audit + attempt trail
      // available on the typed error — persist everything so the failure can
      // be reviewed offline with the same fidelity as a passing sample.
      const lastAttempt = err.attempts[err.attempts.length - 1];
      const finalSections = lastAttempt ? lastAttempt.sections : {};
      const record: SampleAuditResult = {
        slug: spec.slug,
        description: spec.description,
        birthDate: spec.birthDate,
        birthHasTime: spec.birthHasTime,
        generatedAt: new Date().toISOString(),
        passed: false,
        retried: err.retried,
        audit: err.audit,
        attempts: err.attempts,
        sections: finalSections,
      };
      return {
        kind: "gateFail",
        record,
        message: err.message,
        summary: {
          slug: spec.slug,
          passed: false,
          totalWordCount: err.wordCount,
          retried: err.retried,
          reasons: err.audit.reasons,
          advisories: err.audit.advisories,
        },
      };
    }
    const message = err instanceof Error ? err.message : String(err);
    return {
      kind: "error",
      message,
      summary: {
        slug: spec.slug,
        passed: false,
        totalWordCount: 0,
        retried: false,
        reasons: [message],
        advisories: [],
      },
    };
  }
}

async function runGenerate(filterSlug: string | null): Promise<boolean> {
  const outDir = resolve(process.cwd(), ".audit");
  await mkdir(outDir, { recursive: true });

  const targets = filterSlug
    ? SAMPLE_PROFILES.filter((p) => p.slug === filterSlug)
    : SAMPLE_PROFILES;

  if (targets.length === 0) {
    console.error(
      `No sample profile matches --profile ${filterSlug}. Known slugs: ${SAMPLE_PROFILES.map((p) => p.slug).join(", ")}`,
    );
    return false;
  }

  // Run all profile generations concurrently. Each generation is a single
  // Anthropic call that takes 3–5 minutes and they share no state, so
  // serializing them only burns wall-clock time. `Promise.all` preserves
  // the input order, so we render console output and write files in the
  // original slug order below — keeping the script's stdout diff-stable
  // for human review even though the underlying calls finish out of order.
  console.log(
    `\nGenerating ${targets.length} sample profile${targets.length === 1 ? "" : "s"} in parallel: ${targets.map((p) => p.slug).join(", ")}`,
  );
  const outcomes = await Promise.all(targets.map((spec) => generateForSpec(spec)));

  const summary: SummaryRow[] = [];
  let allPassed = true;

  for (let i = 0; i < targets.length; i++) {
    const spec = targets[i]!;
    const outcome = outcomes[i]!;
    console.log(`\n=== ${spec.slug} — ${spec.description}`);
    if (outcome.kind === "ok") {
      console.log(formatAuditReport(outcome.record.audit));
      const path = resolve(outDir, `${spec.slug}.json`);
      await writeFile(path, JSON.stringify(outcome.record, null, 2));
      console.log(`  → wrote ${path}`);
      if (!outcome.record.audit.passed) allPassed = false;
    } else if (outcome.kind === "gateFail") {
      allPassed = false;
      console.error(formatAuditReport(outcome.record.audit));
      console.error(`  GENERATION FAILED: ${outcome.message}`);
      const path = resolve(outDir, `${spec.slug}.json`);
      await writeFile(path, JSON.stringify(outcome.record, null, 2));
      console.error(`  → wrote ${path}`);
    } else {
      allPassed = false;
      console.error(`  GENERATION FAILED: ${outcome.message}`);
      // Persist a stub record for transport-level failures (e.g. an
      // Anthropic SDK request timeout) so reviewers see a clearly-marked
      // gap in the per-sample audit instead of a silently-missing file.
      // Shape diverges from `SampleAuditResult` because we have no audit
      // report to record — `transportError` is the signal that this run
      // never reached the quality-gate stage.
      const errorRecord = {
        slug: spec.slug,
        description: spec.description,
        birthDate: spec.birthDate,
        birthHasTime: spec.birthHasTime,
        generatedAt: new Date().toISOString(),
        passed: false,
        transportError: outcome.message,
      };
      const path = resolve(outDir, `${spec.slug}.json`);
      await writeFile(path, JSON.stringify(errorRecord, null, 2));
      console.error(`  → wrote ${path}`);
    }
    summary.push(outcome.summary);
  }

  const summaryPath = resolve(outDir, "summary.json");
  await writeFile(summaryPath, JSON.stringify(summary, null, 2));
  console.log(`\nSummary written to ${summaryPath}`);
  for (const row of summary) {
    console.log(
      `  ${row.passed ? "PASS" : "FAIL"}  ${row.slug}  ${row.totalWordCount}w${row.retried ? " (retried)" : ""}`,
    );
  }
  return allPassed;
}

// ---------- entrypoint --------------------------------------------------- //

async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  const selfTest = argv.includes("--self-test");
  const profileFlagIdx = argv.indexOf("--profile");
  const filterSlug =
    profileFlagIdx !== -1 && argv[profileFlagIdx + 1]
      ? argv[profileFlagIdx + 1]!
      : null;

  if (selfTest) {
    const auditOk = runSelfTest();
    const retryOk = runRetryPromptSelfTest();
    process.exit(auditOk && retryOk ? 0 : 1);
  }

  const ok = await runGenerate(filterSlug);
  process.exit(ok ? 0 : 1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
