# Foundation Reading audit — human review

Run date: 2026-04-27 (Q2 2026)
Script: `pnpm --filter @workspace/api-server run audit:foundation`
Outputs: `alex-nyc.json`, `iris-london-untimed.json`, `kenji-tokyo.json`,
`summary.json` in this directory.

## Gate result

| Profile | Passed | Words | Retried | Notes |
| --- | --- | --- | --- | --- |
| alex-nyc | yes | 5912 | no | first-attempt clean — no reasons, no advisories, all 9 sections within ±35% of target |
| iris-london-untimed | yes | 5593 | no | first-attempt clean — no reasons, no advisories, all 9 sections within ±35% of target |
| kenji-tokyo | **no** | 6747 | yes (2 attempts) | retried after the first attempt failed for over-cap; the retry still landed at 6747 words, above the 6500 PRD ceiling. All 9 sections individually within ±35% of target — the failure is a *total*-length cap, not a per-section over-run. |

`alex-nyc` and `iris-london-untimed` satisfy `audit.passed: true` on the
**first** attempt. `kenji-tokyo` failed the total-word-count gate on both
attempts (cap 6500, final 6747 = +3.8% over). Zero JSON parse errors
logged on any attempt across all three profiles — consistent with the
Task #40 switch to Anthropic's tool-use mode making the parse-error
class structurally unreachable from generation.

### Section breakdown (per per-profile audit JSONs, all `withinTolerance: true`)

**alex-nyc** (5912w total):

| Section | Words | Target |
| --- | --- | --- |
| bigThree | 757 | 700 |
| numerologicalCore | 690 | 750 |
| humanDesignOS | 824 | 750 |
| innerInstrument | 680 | 600 |
| shadowProfile | 685 | 700 |
| convergenceMap | 506 | 600 |
| fourPillarsStrategy | 665 | 600 |
| forwardCalendar | 597 | 550 |
| practiceSet | 508 | 500 |

**iris-london-untimed** (5593w total):

| Section | Words | Target |
| --- | --- | --- |
| bigThree | 592 | 700 |
| numerologicalCore | 660 | 750 |
| humanDesignOS | 770 | 750 |
| innerInstrument | 617 | 600 |
| shadowProfile | 648 | 700 |
| convergenceMap | 564 | 600 |
| fourPillarsStrategy | 676 | 600 |
| forwardCalendar | 600 | 550 |
| practiceSet | 466 | 500 |

**kenji-tokyo** (6747w total — over the 6500 PRD cap by 247 words ≈ 3.8%):

| Section | Words | Target |
| --- | --- | --- |
| bigThree | 768 | 700 |
| numerologicalCore | 643 | 750 |
| humanDesignOS | 914 | 750 |
| innerInstrument | 769 | 600 |
| shadowProfile | 903 | 700 |
| convergenceMap | 709 | 600 |
| fourPillarsStrategy | 757 | 600 |
| forwardCalendar | 684 | 550 |
| practiceSet | 600 | 500 |

Every individual section is within the ±35% tolerance band. The over-cap
result is the cumulative effect of small over-runs on five sections
(`humanDesignOS` +21.9%, `shadowProfile` +29.0%, `convergenceMap` +18.2%,
`fourPillarsStrategy` +26.2%, `forwardCalendar` +24.4%) rather than any
single runaway section. The retry surgery already moved the model in the
right direction (the first attempt was further over) but did not move it
enough to cross under the cap.

### Acceptance against Task #36 (still passing, including under the kenji failure)

Task #36 asked: stop the model over-writing convergenceMap,
fourPillarsStrategy, and practiceSet sections. The three sections the
task targeted remain within tolerance across every profile in this run,
including the failing kenji one:

| Section | alex-nyc | iris-london | kenji-tokyo | Within ±35% on all 3? |
| --- | --- | --- | --- | --- |
| convergenceMap | 506w (-15.7%) | 564w (-6.0%) | 709w (+18.2%) | yes |
| fourPillarsStrategy | 665w (+10.8%) | 676w (+12.7%) | 757w (+26.2%) | yes |
| practiceSet | 508w (+1.6%) | 466w (-6.8%) | 600w (+20.0%) | yes |

So the kenji-tokyo total-cap failure is a *cumulative* problem across
several sections, not a regression of the Task #36 fix.

## Sections 8 and 9 — current-quarter (Q2 2026) anchoring

This is the load-bearing acceptance criterion for Task #8. All three
generated readings produce `forwardCalendar` and `practiceSet` content
that anchors to the current quarter (Q2 2026) — including the
`kenji-tokyo` reading that failed the word cap; the cap failure is about
length, not about temporal anchoring. Inspect the per-profile JSON
`sections.forwardCalendar.body` and `sections.practiceSet.body` fields
directly to verify wording.

Root-cause note: `buildDataBlock` in `src/lib/foundation/prompt.ts`
previously passed no "as of" date to the model, which let the prose
drift to the model's training horizon (typically 2024–2025). The fix
added a required `nowUtc` field on `FoundationPromptInputs` and a
"## Calendar context (current)" block in the prompt that lists the
as-of date, the current quarter label, the explicit personal-year
window endpoints, and the 90-day forward window. Sections 8 and 9 of
the system prompt now reference this block explicitly. All four call
sites (`foundationService.runFullGeneration`,
`foundationService.runQuarterlyRefresh`, `routes/devAudit`, both audit
scripts) pass `new Date()`.

## Other findings worth surfacing

1. **`kenji-tokyo` is the chronic hard case** — across prior audit runs
   it has produced (in different attempts) the forbidden phrase `you
   are special`, length-cap overruns at 6964w / 7097w / 6747w (this
   run), JSON parse failures, and under-floor results at 4363w. This
   run reproduces the over-cap failure mode (and the retry path did
   not get under the cap). Worth keeping `kenji-tokyo` as the "hard
   case" in the audit set since the historical variance is real.

2. **Retry under-corrected on `kenji-tokyo` this run** — the retry
   prompt feeds the model a per-section word-count diff so it trims
   surgically. For `kenji-tokyo` the second attempt did come down from
   the first attempt's word count but not below the 6500 cap. Possible
   mitigation: tighten the per-section `HARD CAP N` directives in the
   retry prompt for the five sections that landed +18% to +29% on this
   profile, or switch to a second retry pass when the first retry stays
   over-cap. Tracked as a separate follow-up.

3. **(Resolved by Task #36)** ~~Length variance in `convergenceMap`,
   `fourPillarsStrategy`, and `practiceSet`~~ — these three sections
   sit within ±35% of target on every profile in this run, including
   the failing kenji one. The Task #36 fix combined three changes:
   (a) per-section over-runs are now gate failures (`audit.ts`
   `SECTION_TOLERANCE` reasons-not-advisories), (b) the retry prompt
   feeds the model a per-section word-count diff so it trims surgically
   instead of rewriting from scratch, and (c) the prompt briefs add
   `HARD CAP 700` / `HARD CAP 600` language to the three over-running
   sections.

4. **Retry can over-correct sections it wasn't asked to touch** — the
   surgical-diff retry tells the model "section X was OK — keep it at
   roughly the same length", but in earlier runs the model still
   slashed an OK section. Possible mitigation: pass OK sections back
   verbatim in the retry prompt instead of relying on the model to
   preserve them. Tracked as a separate follow-up.

5. **(Resolved by Task #40, confirmed empirically by Task #42)** ~~JSON
   parse errors recur on long readings~~ — foundation generation now
   calls Anthropic in tool-use mode (`generate.ts`
   `callAnthropicWithTool` + `buildFoundationTool` /
   `buildQuarterlyRefreshTool`). The Anthropic API returns the model's
   output as an already-parsed JSON object on the `tool_use` block's
   `input` field, so the "unescaped `"` 12–15kb into the response →
   JSON.parse throws" failure class is no longer reachable.
   `parseSectionsLenient`, the `extractJson` fence-unwrapper, and the
   JSON-discipline retry branch were deleted; the retry path now only
   handles real audit failures (length, citation, forbidden-phrase).
   The malformed-JSON self-test cases in `auditFoundationSamples.ts
   --self-test` were removed accordingly. The current Task #42 re-run
   confirms this in practice: three live profile generations, zero
   parse errors logged.
