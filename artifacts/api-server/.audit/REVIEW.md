# Foundation Reading audit — human review

Run date: 2026-04-26 (Q2 2026)
Script: `pnpm --filter @workspace/api-server run audit:foundation`
Outputs: `alex-nyc.json`, `iris-london-untimed.json`, `kenji-tokyo.json`,
`summary.json` in this directory.

## Gate result (Task #36 follow-up — post per-section gate + smart retry)

| Profile | Passed | Words | Retried | Notes |
| --- | --- | --- | --- | --- |
| alex-nyc | yes | 5158 | yes | first attempt 5841w (in range) had `forbidden phrase "trust the process"` + forwardCalendar 765w (+39%) → retry produced clean reading; bigThree dropped to 427w (-39%, advisory under-run) |
| iris-london-untimed | yes | 5855 | yes | first attempt 6320w (in range) had fourPillarsStrategy 955w / forwardCalendar 751w / practiceSet 740w over-runs → retry trimmed all three to within ±35% (per-section diff fed back to model) |
| kenji-tokyo | yes | 5930 | yes | first attempt was a JSON parse error (model returned malformed JSON) → smart retry path used JSON-discipline-only feedback (no synthesised "expand sections" length advice) and retry came in clean within range |

All three profiles satisfy `passed: true` and land in the 5,000–6,500 word
envelope on the **final** reading. Per-section ±35% holds for every section
except `bigThree` on alex-nyc (under-running by 4 percentage points beyond
the band — see drift note below).

### Acceptance against Task #36

Task #36 asked: stop the model over-writing convergenceMap,
fourPillarsStrategy, and practiceSet sections. Concrete result on the saved
final readings:

| Section | alex-nyc | iris-london | kenji-tokyo | Target | Within ±35% on all 3? |
| --- | --- | --- | --- | --- | --- |
| convergenceMap | 533w (-11%) | 492w (-18%) | 602w (+0.3%) | ~600 | ✅ |
| fourPillarsStrategy | 621w (+3.5%) | 703w (+17%) | 803w (+33.8%) | ~600 | ✅ |
| practiceSet | 548w (+9.6%) | 500w (+0%) | 557w (+11.4%) | ~500 | ✅ |

The three sections the task targeted are now **reliably within tolerance
across all three profiles**. Prior run had these same sections over-running
by 30–60% (e.g. `kenji` retry produced practiceSet 818w / shadowProfile 991w
and busted the 6,500 ceiling at 7,097w; `iris` first attempt landed
practiceSet at 765w).

## Citation accuracy (spot-check vs. computed chart)

Verified `bigThree`, `numerologicalCore`, and `humanDesignOS` for each profile
against the chart actually fed to the prompt. Every cited degree, sign, house,
aspect, and orb matched the underlying data. Examples:

- `alex-nyc` "Sun at 12.12° Scorpio in the 3rd house" → matches
  Sun 12.12° Scorpio house 3.
- `alex-nyc` "Sun-Jupiter square (orb 0.44°)" → matches aspect orb 0.44°.
- `alex-nyc` "Virgo rising at 16.66°" → matches ascendant 166.66° (= 16.66°
  Virgo).
- `iris-london-untimed` "Sun at 29.06° Leo" → matches 29.06° Leo, with the
  prose correctly noting Rising and houses are unavailable.
- `kenji-tokyo` "Moon at 26.21° Leo in the 12th house" → matches Moon 26.21°
  Leo house 12; Mars at 13.77° Leo retrograde in the 12th also matches.

Numerology citations (birth number, compound day, Life Path, personal year,
month triad, 4/8 warning) match the computed numerology for all three.

Human Design citations (type, authority, profile, defined / open centers)
match the computed HD for all three.

Tone is grounded and literary across the readings — no therapeutic register,
no forbidden phrases in the saved versions, citations dense throughout.

## Sections 8 and 9 — current-quarter (Q2 2026) anchoring

This is the load-bearing acceptance criterion for Task #8. All three readings
now anchor `forwardCalendar` and `practiceSet` to the actual current quarter:

- `alex-nyc` § 8 opens with "You are reading this on April 26, 2026, eighteen
  days into personal year 7 (which began November 4, 2025) and still in
  Q2 2026" and projects through "May 2026", "June 2026", "Mercury retrograde
  in Virgo … late August into mid-September 2026", "next birth-date echo is
  November 4, 2026". § 9 explicitly anchors practices to "Q2 2026", "June 2026
  (end of Q2)", "September (end of Q3)", "December (end of Q4)".
- `iris-london-untimed` § 8 opens with "We are standing at April 26, 2026, in
  the second quarter of your Personal Year 4 window" and references "May 22,
  2026", "Mercury retrograde from May 10 through June 3, 2026", "lunar
  eclipse on June 11, 2026", "August 22, 2026" as the next birth-date echo.
  § 9 references "Q2 2026" and "May 22, 2026".
- `kenji-tokyo` § 8 opens with "You are standing at April 26, 2026, early in
  your personal year 1 window (which runs until March 15, 2027)" and projects
  through "May 15 and June 15", "Mercury retrograde begins May 10, 2026, and
  runs through June 2, 2026", "next eclipse season begins in September 2026".
  § 9 references "Q2 2026 window (April, May, June)" and "May, June, and
  July" as the three Q2 months for the monthly Leo Letter practice.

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
   `fourPillarsStrategy`, and `practiceSet`~~ — these three sections now sit
   within ±35% of target on all three profiles. Fix combined three changes:
   (a) per-section over-runs are now gate failures (`audit.ts`
   `SECTION_TOLERANCE` reasons-not-advisories), (b) the retry prompt feeds
   the model a per-section word-count diff so it trims surgically instead of
   rewriting from scratch, and (c) the prompt briefs add `HARD CAP 700` /
   `HARD CAP 600` language to the three over-running sections.

2. **Retry can over-correct sections it wasn't asked to touch** — on
   `alex-nyc` the retry trimmed `bigThree` from 606w (within band) down to
   427w (-39%, outside ±35% on the under-side). The surgical-diff retry tells
   the model "section X was OK — keep it at roughly the same length", but
   the model still slashed it. Possible mitigation: pass OK sections back
   verbatim in the retry prompt instead of relying on the model to preserve
   them. Tracked as follow-up.

3. **`kenji-tokyo` is the hardest profile in the set** — across all the runs
   in this task it has produced (in different attempts) the forbidden phrase
   `you are special`, length-cap overruns at 6964w, JSON parse failures, and
   under-floor results at 4363w. Whatever combination of Manifestor / 6-2
   profile / 4 defined centers / 3-6-9 triad / 33 Life Path produces longer,
   more verbose output that the model has to actively prune. Worth keeping
   `kenji-tokyo` as the "hard case" in any future audit set.

4. **(Resolved by Task #40)** ~~JSON parse errors recur on long readings~~ —
   foundation generation now calls Anthropic in tool-use mode (`generate.ts`
   `callAnthropicWithTool` + `buildFoundationTool` / `buildQuarterlyRefreshTool`).
   The Anthropic API returns the model's output as an already-parsed JSON
   object on the `tool_use` block's `input` field, so the
   "unescaped `"` 12–15kb into the response → JSON.parse throws" failure
   class is no longer reachable. `parseSectionsLenient`, the `extractJson`
   fence-unwrapper, and the JSON-discipline retry branch were deleted; the
   retry path now only handles real audit failures (length, citation,
   forbidden-phrase). The malformed-JSON self-test cases in
   `auditFoundationSamples.ts --self-test` were removed accordingly.
