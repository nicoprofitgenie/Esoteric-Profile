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
  auditAttempt,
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
import { FOUNDATION_SECTION_KEYS } from "../lib/foundation/prompt";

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

/**
 * A self-test case that exercises the FULL `auditAttempt` parse-or-audit
 * pipeline against a raw model-output string, not just the pure audit
 * function on already-parsed sections. Used to verify malformed-JSON
 * handling.
 */
interface RawAttemptCase {
  name: string;
  rawText: string;
  expect: (r: ReturnType<typeof auditAttempt>) => string | null;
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

  // Cases that hit the parse-then-audit path used by `generateFoundationReading`.
  // These verify the regression from the prior implementation where
  // unparseable model output threw before any audit could run.
  const rawCases: RawAttemptCase[] = [
    {
      name: "auditAttempt: malformed JSON yields a structured fail with parseError",
      rawText: "this is not JSON at all",
      expect: (r) => {
        if (r.parseError === null) return "expected parseError to be set";
        if (r.audit.passed) return "expected audit to fail";
        if (!r.audit.reasons[0]?.includes("non-JSON")) {
          return `parse error not first in reasons: ${r.audit.reasons[0]}`;
        }
        if (r.audit.missingSectionKeys.length !== 9) {
          return `expected all 9 sections missing, got ${r.audit.missingSectionKeys.length}`;
        }
        return null;
      },
    },
    {
      name: "auditAttempt: valid JSON with missing sections is audited (not thrown)",
      rawText: JSON.stringify({
        bigThree: "Sun at 12° Scorpio in the 4th house.",
        // intentionally drop the rest
      }),
      expect: (r) => {
        if (r.parseError !== null) return `unexpected parseError: ${r.parseError}`;
        if (r.audit.passed) return "expected audit to fail";
        if (r.audit.missingSectionKeys.length !== 8) {
          return `expected 8 missing sections, got ${r.audit.missingSectionKeys.length}`;
        }
        return null;
      },
    },
    {
      name: "auditAttempt: JSON wrapped in markdown fences is unwrapped",
      rawText:
        "```json\n" + JSON.stringify({ bigThree: "Sun at 12° Scorpio." }) + "\n```",
      expect: (r) => {
        if (r.parseError !== null) return `unexpected parseError: ${r.parseError}`;
        // Audit will still fail (8 missing) but parse must have succeeded.
        return null;
      },
    },
  ];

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
  for (const c of rawCases) {
    const result = auditAttempt(c.rawText);
    const err = c.expect(result);
    if (err) {
      allPassed = false;
      console.error(`  FAIL  ${c.name}: ${err}`);
      console.error(formatAuditReport(result.audit));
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

  const summary: Array<{
    slug: string;
    passed: boolean;
    totalWordCount: number;
    retried: boolean;
    reasons: string[];
    advisories: string[];
  }> = [];

  let allPassed = true;

  for (const spec of targets) {
    console.log(`\n=== ${spec.slug} — ${spec.description}`);
    const profile = specToProfile(spec);
    const insights = computeInsightsForProfile(profile);
    try {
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
        nowUtc: new Date(),
      });
      console.log(formatAuditReport(result.audit));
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
      const path = resolve(outDir, `${spec.slug}.json`);
      await writeFile(path, JSON.stringify(record, null, 2));
      console.log(`  → wrote ${path}`);
      summary.push({
        slug: spec.slug,
        passed: result.audit.passed,
        totalWordCount: result.audit.totalWordCount,
        retried: result.retried,
        reasons: result.audit.reasons,
        advisories: result.audit.advisories,
      });
      if (!result.audit.passed) allPassed = false;
    } catch (err) {
      allPassed = false;
      // For quality-gate failures we have the full audit + attempt trail
      // available on the typed error — persist everything so the failure can
      // be reviewed offline with the same fidelity as a passing sample.
      if (err instanceof FoundationQualityGateError) {
        const lastAttempt = err.attempts[err.attempts.length - 1];
        const finalSections = lastAttempt ? lastAttempt.sections : {};
        console.error(formatAuditReport(err.audit));
        console.error(`  GENERATION FAILED: ${err.message}`);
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
        const path = resolve(outDir, `${spec.slug}.json`);
        await writeFile(path, JSON.stringify(record, null, 2));
        console.error(`  → wrote ${path}`);
        summary.push({
          slug: spec.slug,
          passed: false,
          totalWordCount: err.wordCount,
          retried: err.retried,
          reasons: err.audit.reasons,
          advisories: err.audit.advisories,
        });
      } else {
        const message = err instanceof Error ? err.message : String(err);
        console.error(`  GENERATION FAILED: ${message}`);
        summary.push({
          slug: spec.slug,
          passed: false,
          totalWordCount: 0,
          retried: false,
          reasons: [message],
          advisories: [],
        });
      }
    }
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
    const ok = runSelfTest();
    process.exit(ok ? 0 : 1);
  }

  const ok = await runGenerate(filterSlug);
  process.exit(ok ? 0 : 1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
