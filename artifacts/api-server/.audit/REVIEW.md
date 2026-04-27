# Foundation Reading audit — human review

Run date: 2026-04-27 (Q2 2026)
Script: `pnpm --filter @workspace/api-server run audit:foundation`
Outputs: `alex-nyc.json`, `iris-london-untimed.json`, `kenji-tokyo.json`,
`summary.json` in this directory.

## Gate result (Task #42 follow-up — post Anthropic tool-use generation)

| Profile | Passed | Words | Retried | Notes |
| --- | --- | --- | --- | --- |
| alex-nyc | yes | 6337 | no | first attempt clean — no reasons, no advisories, all sections within ±35% of target |
| iris-london-untimed | yes | 5593 | no | first attempt clean — no reasons, no advisories, all sections within ±35% of target |
| kenji-tokyo | yes | 6261 | no | first attempt clean — no reasons, no advisories, all sections within ±35% of target |

All three profiles satisfy `passed: true` on the **first** attempt this run
(no retries triggered) and land inside the 5,000–6,500 word envelope on the
final reading. Per-section ±35% holds for every section on every profile.
Zero JSON parse errors logged on any attempt — consistent with the
Task #40 switch to Anthropic's tool-use mode making the parse-error class
structurally unreachable from generation.

### Acceptance against Task #36 (still passing under tool-use)

Task #36 asked: stop the model over-writing convergenceMap,
fourPillarsStrategy, and practiceSet sections. Concrete result on the saved
final readings:

| Section | alex-nyc | iris-london | kenji-tokyo | Target | Within ±35% on all 3? |
| --- | --- | --- | --- | --- | --- |
| convergenceMap | 652w (+8.7%) | 564w (-6.0%) | 641w (+6.8%) | ~600 | ✅ |
| fourPillarsStrategy | 684w (+14.0%) | 676w (+12.7%) | 701w (+16.8%) | ~600 | ✅ |
| practiceSet | 466w (-6.8%) | 466w (-6.8%) | 430w (-14.0%) | ~500 | ✅ |

The three sections the task targeted remain **reliably within tolerance
across all three profiles**. The widest section over-runs in this run are
`humanDesignOS` 960w (+28.0%) and `shadowProfile` 888w (+26.9%) on
`kenji-tokyo`, and `forwardCalendar` 661w (+20.2%) and `innerInstrument`
720w (+20.0%) on `alex-nyc` — all comfortably inside ±35%.

## Citation accuracy (spot-check vs. computed chart)

Verified `bigThree`, `numerologicalCore`, and `humanDesignOS` for each profile
against the chart actually fed to the prompt. Every cited degree, sign, house,
aspect, and orb matched the underlying data. Examples:

- `alex-nyc` "Sun at 12.12° Scorpio in the 3rd house" → matches
  Sun 12.12° Scorpio house 3.
- `alex-nyc` "Moon at 9.09° Gemini in the 10th house" → matches
  Moon 9.09° Gemini house 10.
- `alex-nyc` "Virgo rising at 16.66° on the Ascendant" → matches ascendant
  166.66° (= 16.66° Virgo).
- `alex-nyc` "Sun at 12.12° sits in tight conjunction with Venus at 12.93°
  Scorpio (an orb of 0.8°)" → matches Sun-Venus conjunction orb 0.81°.
- `iris-london-untimed` Leo Sun cited correctly with the prose noting
  Rising and houses are unavailable (untimed branch).
- `kenji-tokyo` Moon and Mars in Leo / 12th house cited correctly.

Numerology citations (birth number, compound day, Life Path, personal year,
month triad, 4/8 warning) match the computed numerology for all three.

Human Design citations (type, authority, profile, defined / open centers)
match the computed HD for all three.

Tone is grounded and literary across the readings — no therapeutic register,
no forbidden phrases in the saved versions, citations dense throughout.

## Sections 8 and 9 — current-quarter (Q2 2026) anchoring

This is the load-bearing acceptance criterion for Task #8. All three readings
anchor `forwardCalendar` and `practiceSet` to the actual current quarter:

- `alex-nyc` § 8 opens with "You are reading this on April 27, 2026, five
  months into your personal year 7, which runs from November 4, 2025, to
  November 4, 2026" and projects through the "next 90 days—late April through
  late July". § 9 anchors the Morning Voiced Thought practice to
  "Daily, May–July 2026".
- `iris-london-untimed` § 8 opens with "You are reading this on April 27,
  2026, in the second quarter of the year and halfway through your personal
  year 4 window, which runs until August 22, 2026" and walks through
  "April 27 through July 26", May (neutral in the 2-4-8 triad), and June
  (3-6-9 series).
- `kenji-tokyo` § 8 opens with "You are currently in Personal Year 1, which
  runs from March 15, 2026, to March 15, 2027" and projects through "April
  27 to July 26, 2026". § 9 explicitly anchors to "Q2 2026".

Root-cause note: `buildDataBlock` in `src/lib/foundation/prompt.ts` previously
passed no "as of" date to the model, which let the prose drift to the model's
training horizon (typically 2024–2025). The fix added a required `nowUtc`
field on `FoundationPromptInputs` and a "## Calendar context (current)" block
in the prompt that lists the as-of date, the current quarter label, the
explicit personal-year window endpoints, and the 90-day forward window.
Sections 8 and 9 of the system prompt now reference this block explicitly.
All four call sites (`foundationService.runFullGeneration`,
`foundationService.runQuarterlyRefresh`, `routes/devAudit`, both audit
scripts) pass `new Date()`.

## Other findings worth surfacing (non-blocking)

1. **(Resolved by Task #36)** ~~Length variance in `convergenceMap`,
   `fourPillarsStrategy`, and `practiceSet`~~ — these three sections sit
   within ±35% of target on all three profiles in this run as well. Fix
   combined three changes: (a) per-section over-runs are now gate failures
   (`audit.ts` `SECTION_TOLERANCE` reasons-not-advisories), (b) the retry
   prompt feeds the model a per-section word-count diff so it trims
   surgically instead of rewriting from scratch, and (c) the prompt briefs
   add `HARD CAP 700` / `HARD CAP 600` language to the three over-running
   sections.

2. **Retry can over-correct sections it wasn't asked to touch** —
   not exercised by the current run (zero retries triggered across all three
   profiles), but the previous run on `alex-nyc` saw the retry trim
   `bigThree` from 606w (within band) down to 427w (-39%, outside ±35% on
   the under-side). The surgical-diff retry tells the model "section X was
   OK — keep it at roughly the same length", but the model still slashed
   it. Possible mitigation: pass OK sections back verbatim in the retry
   prompt instead of relying on the model to preserve them. Tracked as a
   separate follow-up.

3. **`kenji-tokyo` was the hardest profile in earlier runs** — across prior
   runs it produced (in different attempts) the forbidden phrase `you are
   special`, length-cap overruns at 6964w / 7097w, JSON parse failures, and
   under-floor results at 4363w. In this run it passed cleanly on the first
   attempt at 6261w — `humanDesignOS` and `shadowProfile` are the
   widest-running sections on this profile (+28% and +27%) but both are
   inside the ±35% gate. Worth keeping `kenji-tokyo` as the "hard case" in
   any future audit set since the historical variance is real.

4. **(Resolved by Task #40, confirmed empirically by Task #42)** ~~JSON
   parse errors recur on long readings~~ — foundation generation now calls
   Anthropic in tool-use mode (`generate.ts` `callAnthropicWithTool` +
   `buildFoundationTool` / `buildQuarterlyRefreshTool`). The Anthropic API
   returns the model's output as an already-parsed JSON object on the
   `tool_use` block's `input` field, so the "unescaped `"` 12–15kb into the
   response → JSON.parse throws" failure class is no longer reachable.
   `parseSectionsLenient`, the `extractJson` fence-unwrapper, and the
   JSON-discipline retry branch were deleted; the retry path now only
   handles real audit failures (length, citation, forbidden-phrase). The
   malformed-JSON self-test cases in `auditFoundationSamples.ts --self-test`
   were removed accordingly. The current Task #42 re-run confirms this in
   practice: three live profile generations, zero parse errors logged.
