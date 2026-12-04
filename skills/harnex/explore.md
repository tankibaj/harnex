# harnex: Explore (several solutions, you pick one)

Loaded by the `harnex` orchestrator for `/harnex explore <requirement>`, or
when the developer picks "Try alternatives" on a brief.
Code is cheap; picking the wrong approach is not. Build up to 3 approaches
side by side, compare them, keep one.

## When
- **Offered** on a `/harnex` brief (brief.md) only when the plan has
  an `Approaches:` field with 2 or more options, and the change is in one
  repo. Never on Quick, never across several repos.
- **Forced:** `/harnex explore <requirement>`. Quick-sized or one
  obvious approach: say so in one line and run the normal flow. Several
  repos: say explore is single-repo, run the normal flow.
- **Clean start:** the developer's checkout must have no uncommitted or
  untracked changes (`git status --porcelain` empty), except this run's own
  plan docs (`Plan: doc`: the paths the planner returned). Otherwise ask
  them to commit or stash first, and stop.

## 1. Approaches (this is the brief)
Reuse the plan's `Approaches:`; only on a forced explore spawn
`harnex:planner` with "explore: 2-3 approaches". Show them as one brief,
in brief.md's format, with Goal shared and one block per approach:

```
Flow: harnex (<reason>)
Plan: <chat | doc> · Tier: <impacted | full> · Reviewer: <sonnet | default> · UI: <yes | no>
Goal: <shared, 1–2 sentences>
A: <name> · Plan: <max 3 bullets> · Trade-off: <one line> · Risk: <or none>
B: ...
Cost: about N× the time and tokens of one.
```

Ask (wait stamps around it), `multiSelect: true`, one option per approach:
two or three picked: build them; exactly one: no explore, the normal flow
with that approach's plan; Other: stop or refine. `Plan: doc`: before any build,
the planner writes one plan doc per picked approach
(`docs/plan/<feature-slug>-<x>-<YYYYMMDD-HHmm>.md` in the checkout), each
through the size check and the grounding check (SKILL.md "/harnex"
step 1); show the `Grounding:` lines and ask once more. Nothing is
built before that last yes.

## 2. Build
Worktrees per `worktrees.md`, kind `explore`, id the approach letter
(`<main>-explore-x`, branch `explore/<slug>-x`). Run `git -C <main>
rev-parse HEAD` once; every later `<base>` is that SHA, and it is `<from>`
for every worktree. Clear the leftovers first ("Leftovers").

The acceptance tests come first and are shared, since every approach meets
the same requirement (SKILL.md "/harnex" step 2a): one acceptance-mode
`harnex:implementer` in `<main>`, then `acceptance freeze` there; they stay
uncommitted in `<main>`. After each "Create", copy them into that worktree
at the same paths, so its "Commit" carries them unchanged; tell each
implementer they are frozen.

Per picked approach X: "Create". In one message, one `harnex:implementer`
per worktree, with the shared requirement and only its own plan (`Plan:
doc`: its plan doc path). When each returns: "Commit". A failed
implementer: its approach is out; continue with the rest.

## 3. Check, one at a time
Per worktree, in turn (shared ports, servers, and test databases): a
`harnex:validator` on the IMPACTED tier without e2e or a browser walk, and
a `harnex:reviewer` (`<base>` = the SHA), the worktree as the repo. One
pass: no fix rounds, no UI review.

## 4. Compare
One table, measured with `git -C <wt> diff --shortstat <base>...HEAD`
excluding lockfiles and generated paths:

| | A | B | C |
|---|---|---|---|
| Lines changed | | | |
| Files | | | |
| Tests (validator) | PASS / FAIL n | | |
| Reviewer | CRITICAL n, MUST-FIX n | | |
| New dependencies | | | |
| Reads like | one plain-words line | | |

Recommend one (fewest lines that pass and review clean; ties: the
simplest). Ask: keep one (one option per approach), or Other: refine
(once per run) or stop.

## 5. Keep one
1. Check `git -C <wt-kept> log -1` shows the wip commit, then
   `git -C <main> worktree remove --force <wt-kept>`.
2. In `<main>` (still clean bar the plan docs and the frozen acceptance
   tests, still at `<base>`): delete `<main>`'s copies of the acceptance
   tests (this run's files; the kept branch holds the same bytes, so the
   freeze still matches), then `git checkout -b <feature
   branch> explore/<slug>-<kept>` (standards.md "Branches", issue
   reference included), then `git reset --soft <base>`, so the change is staged and
   uncommitted for the normal loop.
3. `Plan: doc`: keep the kept approach's plan doc, delete the others (this
   run's own files, listed in step 1).
4. Continue in `<main>` at SKILL.md "/harnex" step 3 (gate review, then the
   validator once, at the plan's tier, with journey coverage), then step
   5 (UI review), "Review loop", Completion and Delivery, with the kept plan
   as the plan. Section 3 above was only a screen.

## Cleanup (every exit)
Kept, refined, stopped, or failed: `worktrees.md` "Remove" for every other
`<main>-explore-*` and every `explore/<slug>-*` branch (the kept one too,
once the feature branch exists), and say which. A refine
starts a new round only after the old one is gone. Never touch the
developer's other branches or files.

## Metrics
`explore: {rounds, built, kept}` (`built`: approaches built across rounds;
`kept`: the letter, or `null`). Kept: it goes into the normal run record
at Completion. Stopped or failed: write the run record now (report.md
"Metrics record", `flow` and `settings` as briefed, `tests: "NOT VERIFIED"`, other keys
null).
