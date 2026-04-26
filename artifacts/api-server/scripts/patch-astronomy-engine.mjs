#!/usr/bin/env node
/**
 * Patch `astronomy-engine` so its `esm/` build is loaded as ESM by Node's
 * native loader.
 *
 * Why this is needed:
 *   astronomy-engine's package.json points `import` to `./esm/astronomy.js`,
 *   but that directory has no `package.json` of its own. Node defaults to
 *   CommonJS for `.js` files unless the nearest package.json sets
 *   `"type": "module"`. The result: tools like `tsx` (which run our
 *   `audit:foundation` script) try to parse the ESM file as CommonJS and
 *   throw `SyntaxError: The requested module 'astronomy-engine' does not
 *   provide an export named 'Body'`.
 *
 * The fix is a one-line marker file. esbuild (used by `pnpm run dev`) bundles
 * astronomy-engine itself, so the production code path is unaffected — this
 * patch only matters for raw Node ESM consumption.
 *
 * This script is idempotent: running it twice is a no-op.
 */
import { existsSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const target = resolve(
  here,
  "..",
  "node_modules",
  "astronomy-engine",
  "esm",
  "package.json",
);

if (!existsSync(resolve(here, "..", "node_modules", "astronomy-engine", "esm"))) {
  // astronomy-engine isn't installed yet (e.g. running before install). Skip.
  process.exit(0);
}

writeFileSync(target, '{"type":"module"}\n', "utf8");
console.log(`[patch-astronomy-engine] wrote ${target}`);
