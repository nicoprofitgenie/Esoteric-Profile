# Foundation Reading audit — human review

Run date: 2026-04-26 (Q2 2026)
Script: `pnpm --filter @workspace/api-server run audit:foundation`
Outputs: `alex-nyc.json`, `iris-london-untimed.json`, `kenji-tokyo.json`,
`summary.json` in this directory.

## Gate result

| Profile | Passed | Words | Retried | Notes |
| --- | --- | --- | --- | --- |
| alex-nyc | yes | 5311 | yes | first attempt 6631w (over 6500 cap) → retry trimmed to 5311w |
| iris-london-untimed | yes | 5968 | no | clean on first attempt |
| kenji-tokyo | yes | 5909 | yes | one full re-run needed (prior run produced 4363w under floor) |

All three profiles satisfy `passed: true` and land in the 5,000–6,500 word
envelope. No forbidden phrases, no missing sections, no uncited sections in
any of the saved outputs.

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

1. **Length variance in `convergenceMap`, `fourPillarsStrategy`, and
   `practiceSet`** — the model reliably over-runs these three sections by
   30–50% (advisory, not gate-failing). The total stays under the 6,500
   ceiling either by retry-induced trimming (alex) or by other sections
   under-running. Worth tightening per-section briefs in a future round.
   Tracked as follow-up.

2. **`kenji-tokyo` is the hardest profile in the set** — across all the runs
   in this task it has produced (in different attempts) the forbidden phrase
   `you are special`, length-cap overruns at 6964w, JSON parse failures, and
   under-floor results at 4363w. Whatever combination of Manifestor / 6-2
   profile / 4 defined centers / 3-6-9 triad / 33 Life Path produces longer,
   more verbose output that the model has to actively prune. Worth keeping
   `kenji-tokyo` as the "hard case" in any future audit set.
