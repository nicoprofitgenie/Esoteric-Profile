/**
 * Foundation Reading audit CLI.
 *
 * Two modes:
 *   1. File mode (default):  audits one or more JSON files containing the nine
 *      foundation sections. Use this to spot-check existing readings without
 *      spending Anthropic credits.
 *   2. Generate mode:        with --generate, hits the live Anthropic model
 *      against a small set of synthetic profiles (see sampleProfiles.ts),
 *      writes each reading to disk, then audits it.
 *
 * Exit code is 0 only if every audited reading PASSES the voice + length gate.
 *
 * Examples:
 *   pnpm --filter @workspace/api-server run audit:foundation -- \
 *       --file ./tmp/sample-1.json --file ./tmp/sample-2.json
 *
 *   pnpm --filter @workspace/api-server run audit:foundation -- --generate
 *
 *   pnpm --filter @workspace/api-server run audit:foundation -- \
 *       --generate --count 1 --out ./tmp/foundation-samples
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

import {
  auditFoundationSections,
  formatAuditReport,
} from "../lib/foundation/audit";
import type { FoundationSections } from "../lib/foundation/generate";
import { FOUNDATION_SECTION_KEYS } from "../lib/foundation/prompt";
import { computeInsightsForProfile } from "../lib/insights";
import { SAMPLE_PROFILES } from "./sampleProfiles";

interface CliArgs {
  generate: boolean;
  count: number;
  files: string[];
  outDir: string;
}

function parseArgs(argv: string[]): CliArgs {
  const args: CliArgs = {
    generate: false,
    count: SAMPLE_PROFILES.length,
    files: [],
    outDir: "./tmp/foundation-samples",
  };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    // pnpm forwards "--" as a literal separator argument when invoking
    // through `pnpm run audit:foundation -- --file ...`. Just skip it.
    if (a === "--") continue;
    switch (a) {
      case "--generate":
      case "-g":
        args.generate = true;
        break;
      case "--count":
      case "-n": {
        const n = Number(argv[++i]);
        if (!Number.isFinite(n) || n < 1) {
          throw new Error(`--count requires a positive integer (got ${argv[i]})`);
        }
        args.count = Math.min(n, SAMPLE_PROFILES.length);
        break;
      }
      case "--file":
      case "-f":
        args.files.push(argv[++i]);
        break;
      case "--out":
      case "-o":
        args.outDir = argv[++i];
        break;
      case "--help":
      case "-h":
        printHelp();
        process.exit(0);
      // eslint-disable-next-line no-fallthrough
      default:
        throw new Error(`Unknown argument: ${a}`);
    }
  }
  if (!args.generate && args.files.length === 0) {
    throw new Error(
      "Provide --file <path>... to audit existing readings, or --generate to call Anthropic.",
    );
  }
  return args;
}

function printHelp(): void {
  // eslint-disable-next-line no-console
  console.log(`Foundation Reading audit CLI

Usage:
  audit-foundation --file <path> [--file <path>...]
  audit-foundation --generate [--count N] [--out <dir>]

Options:
  -f, --file <path>   JSON file containing the 9 foundation sections.
  -g, --generate      Generate fresh readings via Anthropic for the bundled
                      synthetic profiles (sampleProfiles.ts).
  -n, --count N       When --generate is set, generate at most N readings
                      (default: all bundled profiles).
  -o, --out <dir>     Where to write generated readings (default ./tmp/foundation-samples).
  -h, --help          Show this help.
`);
}

async function loadSectionsFromFile(file: string): Promise<FoundationSections> {
  const raw = await readFile(file, "utf8");
  const parsed = JSON.parse(raw) as Partial<FoundationSections>;
  for (const key of FOUNDATION_SECTION_KEYS) {
    if (typeof parsed[key] !== "string" || !parsed[key]?.trim()) {
      throw new Error(`File ${file} is missing section: ${key}`);
    }
  }
  return parsed as FoundationSections;
}

async function generateAndSave(
  outDir: string,
  count: number,
): Promise<{ label: string; file: string; sections: FoundationSections }[]> {
  // Lazy-load generate.ts so audit-only runs (no --generate) don't try to wire
  // up the Anthropic client (which requires the integration to be configured).
  const { generateFoundationReading } = await import("../lib/foundation/generate");

  await mkdir(outDir, { recursive: true });

  const results: { label: string; file: string; sections: FoundationSections }[] = [];
  for (const profile of SAMPLE_PROFILES.slice(0, count)) {
    const insights = computeInsightsForProfile(profile);
    const label = profile.clerkUserId.replace(/^sample_/, "");
    process.stdout.write(`\n→ Generating Foundation Reading for "${profile.dailyName}" (${label})…\n`);
    const t0 = Date.now();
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
    const elapsed = ((Date.now() - t0) / 1000).toFixed(1);
    const file = path.join(outDir, `${label}.json`);
    await writeFile(file, JSON.stringify(result.sections, null, 2), "utf8");
    process.stdout.write(
      `  ✓ ${result.wordCount} words in ${elapsed}s${result.retried ? " (after 1 retry)" : ""} → ${file}\n`,
    );
    results.push({ label, file, sections: result.sections });
  }
  return results;
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));

  type Item = { label: string; file: string; sections: FoundationSections };
  const items: Item[] = [];

  if (args.generate) {
    const generated = await generateAndSave(args.outDir, args.count);
    items.push(...generated);
  }

  for (const file of args.files) {
    const sections = await loadSectionsFromFile(file);
    items.push({ label: path.basename(file, ".json"), file, sections });
  }

  let allPassed = true;
  for (const item of items) {
    const audit = auditFoundationSections(item.sections);
    const banner = `\n=== ${item.label} (${item.file}) ===`;
    process.stdout.write(`${banner}\n${formatAuditReport(audit)}\n`);
    if (!audit.passed) allPassed = false;
  }

  process.stdout.write(
    `\nSummary: ${items.length} reading(s) audited — ${allPassed ? "ALL PASS" : "FAILURES present"}\n`,
  );
  process.exit(allPassed ? 0 : 1);
}

main().catch((err) => {
  // eslint-disable-next-line no-console
  console.error(err instanceof Error ? err.message : err);
  process.exit(2);
});
