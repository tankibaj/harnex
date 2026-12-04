---
name: harnex
description: "harnex: plan → your approval → implement → validate → review with phase sub-agents. Two flows: /harnex [requirement] (planner, work packages each reviewed once, then the gates on the merged change) and /harnex quick [requirement] (inline, then a fresh reviewer); settings derived from the change; build several approaches and pick one with /harnex explore <requirement>. Use when the user asks to build a feature, fix a bug, refactor, or tackle tech debt through the plan-approve-implement-validate-review workflow, or types /harnex."
---

# harnex (orchestrated)

You orchestrate. The goal is a change that does what was asked, is proven by
tests someone other than its author ran, and has had a fresh correctness
review, with rigor scaled to risk and size separately. Phase agents (`harnex:planner`,
`harnex:implementer`, `harnex:validator`, `harnex:reviewer`,
`harnex:ui-ux-reviewer`) carry their own rules and output
formats; all of them follow
`standards.md` next to this file. Read it first, and read
`brief.md`: every flow shows its brief
and waits for "Looks good" before any code. Then resolve the tier profile
per `tiers/README.md`. At Completion,
follow `report.md`. If you are a
sub-agent, never invoke this skill.

Pass every phase agent the standards path and the resolved tier profile path
as absolute paths; they cannot resolve relative paths on their own.
Agent names differ per tool: `harnex:<agent>` in Claude Code, `harnex-<agent>`
in Codex and OpenCode (installed by `scripts/install-agents.mjs`). No such
agent available: run that phase yourself, in order, with the same inputs
and output rules (the phase is described in this file and `standards.md`).
A review or a validation you ran yourself for that reason is not
independent: mark it
`(not independent)` in the report and record `independent: false`
(report.md), never present it as a fresh one.

## Repos and precedence
- Work in the repo(s) the requirement touches; the current directory may be
  one repo or a workspace holding several. Resolve each target repo
  (`git -C <dir> rev-parse --show-toplevel`) and pass it to every agent.
- A repo's own CLAUDE.md, AGENTS.md, and `.claude/rules/` win on conventions
  (naming, structure, branching, test style, design system). harnex wins on
  process gates (test-first, red check, fresh review, tests as goalposts).

## Explore
The requirement starts with `explore`: follow
`explore.md` after "Requirement first";
the rest is the requirement. The same file runs when the developer picks
"Try alternatives" on a brief.

## Requirement first
Before choosing the flow, build the requirement per
`input.md`: plain text (enough on its own), an issue URL, or both. Every
phase gets that requirement and its acceptance criteria verbatim; the
planner turns each criterion into an `Acceptance:` line (`AC<n>`, with the
result the requirement expects), and the acceptance tests are written from
those lines before any code (standards.md "Acceptance tests first"). A text-versus-issue
conflict is an open question (`/harnex`, Plan: doc). Criteria agreed as a
draft: show them with the plan; nothing selected for an issue-only input:
stop and ask for the goal.

## Two flows
**Risk areas:** auth/authz, schema/migrations/data model, security fixes or
secret handling, CI/build/test-runner/tooling config, new or upgraded
dependencies, a public contract (REST/OpenAPI, an event or message, an
exported module).
- **`/harnex quick`**: no planner, no WPs, no worktrees. You plan in chat,
  implement inline, run the checks, then a fresh reviewer (and the UI
  reviewer when UI changed). Picked automatically for one repo, one place,
  no risk area, no open question; a bug needs a reproduction and a
  single-place root cause.
- **`/harnex`** (everything else): planner, implementers (one per WP, each
  reviewed once), then the gates on the merged change: review, then the
  validator once on the final code, then UI review.

State the flow in one line: `Flow: <quick | harnex>, <reason>`. When
unsure, take `/harnex`. Quick escalates to `/harnex` in one line, carrying
over what you learned, the moment the work spans repos, needs WPs, grows
past about 400 changed lines, or hits an open question.

**Settings**, derived from the change, never asked; one line in the brief
(brief.md):
- **Plan:** `doc` (plan doc, size check, grounding check, WPs allowed) when
  the work splits into WPs or a sequence, exceeds about 400 changed lines,
  spans several repos, or has an open question; else `chat`. Quick: always
  `chat`.
- **Tier:** `full` for a risk area or a shared core module; else `impacted`.
- **Reviewer:** `default` model for a risk area; else `sonnet`. `default`
  means no `model` override: the reviewer inherits the session's model,
  never a named alias (it may not be served); `sonnet` passes `model:
  "sonnet"`.
- **UI:** `yes` when UI scope is not `none` (standards.md "UI and UX
  review"), which includes any journey with `ui: yes`; re-evaluated against
  the changed files every round.

- **Early UI review:** off. On only when the developer turns it on in the
  brief's "Change settings" (brief.md) for the plan's `Early UI candidates:`.
  It survives a re-plan while those WPs remain and resets when the plan no
  longer has candidates.

Once code is written, settings only grow: a newly found risk area adds
`Tier: full` and `Reviewer: default` with a one-line note.

## Models and effort
One table; the agents' frontmatter carries the first three rows
(`scripts/install-agents.mjs` maps them to Codex), the last two are
spawn-time overrides (`model` and `effort` on the spawn). Models are
families, not versions (haiku, opus, sonnet; gpt-luna, gpt-astra, gpt-sol):
the tool picks its newest served version. A family the tool does not serve:
no override, the session's model, same effort. The
reviewer is not in the table (see "Settings").

| Work | Claude Code | Codex | Effort |
|---|---|---|---|
| Read-only exploration, docs lookup, test-output summaries (`Explore`, `harnex:suite-runner`) | haiku | gpt-luna | low |
| Planning (`harnex:planner`) | opus | gpt-astra | medium |
| Implementation, independent validation, UI review (`harnex:implementer`, `validator`, `ui-ux-reviewer`) | sonnet | gpt-sol | medium |
| Reproducible failure (a failing test or finding the implementer fixes in "Review loop") | sonnet | gpt-sol | high |
| Confirmed high-risk issue still open after the high-effort attempt | opus | gpt-astra | high |

`/harnex quick <requirement>` forces Quick: the first word is the flow, the
rest is the requirement. The word alone: ask for the goal once, then build
the requirement from the answer (Requirement first). Forcing Quick onto a
known risk area: warn in one line, keep Quick, keep the risk settings.
`/harnex standard` or `/harnex full` (the old modes, also after
`explore`): say `modes merged, running /harnex` in one line, drop the word,
and run the `/harnex` flow (never auto-Quick). Never ask which
flow to take; the brief's "Change settings" option is how the developer
overrides it.

**Run start**, both flows, before the plan: `node <this skill's
folder>/harnex.mjs untracked save` (the baseline Completion compares
against) and `node <this skill's folder>/harnex.mjs acceptance clear` (an
earlier run's frozen tests are never checked against this one); `/harnex` also runs `stamp --reset run start` (report.md "Timings"), so
an earlier run's lines never mix in. One run per checkout at a time: the
timings file and the untracked baseline are one file each. Run every
`harnex.mjs` command from the target repo, by the script's absolute path: never
`cd` into the skill's folder first, a stamp made there is refused or lands
in the wrong repo.

**Tool preflight**, both flows, once the plan exists and just before the
brief (Quick step 1; `/harnex` step 1 after the grounding check), when `UI:
yes`, the plan has journeys, or it has a `Live smoke:`: check that the tools
the gates need exist (a browser tool for the validator's walk and the UI
reviewer; for a desktop app, whatever drives and captures its windows; the
device, account, CLI or permission the live smoke needs). A missing one goes
on the brief's `Tools:` line with the fallback (a scripted UI test, or the
journeys or live smoke as `NOT VERIFIED`), so the developer decides before approval, not
after the UI review.

**Clean start**, both flows, first thing at Run start, per target repo: `git
status --porcelain --untracked-files=no`. Any output means tracked files are
staged or modified, and they would enter the diff every gate reads and the
delivery commit. Ask once with AskUserQuestion: "Stop, I'll commit or stash
first" (Recommended), or "They are part of this change" (then carry on and
name those files in the report). Headless: stop and report. Untracked files
need no check: `untracked save` covers them.

## Greenfield
A target repo with no source code yet (docs, a license, config or an empty
scaffold only). A new package inside a repo that has code is not greenfield:
the planner grounds it in that code. Never Quick. There is no code to
explore, and a plan built on guessed foundations is thrown away by one
answer, so you ask before the planner:
1. **Read what exists:** the requirement, the issue, the repo's CLAUDE.md,
   AGENTS.md and README. Facts are yours to find; only the decisions these
   leave open are asked. A requirement that already carries them (`D<n>`
   lines from an earlier run, or the developer's own text): ask only what is
   missing, and nothing when nothing is.
2. **One decision round**, AskUserQuestion (at most 4 questions a call; more
   take a second call), each a full sentence, recommended option first with
   its reason: language, framework and runtime; data and storage; how it
   runs and ships; test, lint and typecheck tooling; what is not being
   built. A recommended option comes from the requirement or the
   conventions the repo or the developer states; where neither settles it,
   recommend the plainest option that meets the requirement and say it is
   your pick. Headless: a pick of your own is not a recommended option, so
   the run stops there and reports the question ("Headless"). A second round
   only for questions that depend on a first-round answer; never a third.
   Each round is a user wait (`wait start|end`, report.md "Timings").
3. **Hand on**, verbatim, to the planner: a `Decisions:` block, one line
   each, `D<n>: <question> -> <answer>`. The planner treats each as settled
   and never asks it again; one that a tool or the code contradicts comes
   back as an open question ("/harnex" step 1b).
4. **Skeleton first:** the first WP (or the first change of a sequence) is
   the skeleton: an entry point, the test command, one passing test, and
   lint and typecheck where the stack has them. It is part of the
   requirement. Resolve the tier profile after the plan, from the commands
   the skeleton creates (the plan's `Context:`, marked `(new)`); a tier it
   cannot run yet is NOT VERIFIED. The skeleton's own tooling and
   dependencies do not count as a risk area; everything else on that list
   still does.

## Quick
1. Plan it yourself: the change, the root cause (bugs), the `Acceptance:`
   lines (from the requirement, before you read code for the approach), the UI scope, the journeys (the planner's `Journeys:` format,
   standards.md "UI and UX review"), the live smoke (standards.md "Live smoke"); only the core fields of `plan-template.md` that a small change needs, no more. Show it as the brief (brief.md) and wait for
   "Looks good". Then branch off the default branch if on it.
2. Bugs and new behavior: write the acceptance tests from the `Acceptance:`
   lines alone, show each failing, freeze them (`node <this skill's
   folder>/harnex.mjs acceptance freeze <AC ids> <test files>`), then the
   change. Never edit a frozen test to get green.
3. Run `acceptance check` (exit 1 fails the run: standards.md "Acceptance
   tests first"), then the profile's impacted tests, lint, typecheck, and the secret scan
   yourself; add smoke if a smoke-covered path is touched. Run the live
   smoke for real (it cannot run: list it under `Not verified:`, never
   swap in a faked-boundary test). Webapps: walk every journey, each state. `Tier: full`: spawn `harnex:validator` on the
   full tier instead (never a full regression in the main context).
4. Spawn a fresh `harnex:reviewer` (model per settings) with the
   requirement, the chat plan, and your test output. `UI: yes`: after your
   tests pass, `harnex:ui-ux-reviewer` per "/harnex" step 5. Then "Review
   loop".

## /harnex
1. **Plan** (`harnex:planner`; stamp `plan start` before the spawn and
   `plan end` once the brief is approved), in this order:
   - **a. Spawn.** Input is the requirement and its acceptance criteria
     verbatim (from "Requirement first"), the `Decisions:` block on a
     greenfield repo ("Greenfield"), the target repo(s), the tier profile,
     and today's timestamp.
   - **b. Open questions.** Ask its open questions in one AskUserQuestion
     call (at most 4 questions; more take a second call), recommended option
     first, each a full sentence with the reason for the recommendation in
     its description; any open question means `Plan: doc`. The plan already
     assumes every recommended option: when every answer is the recommended
     one, keep the plan and only move the questions to its `## Decisions`
     and drop their `(Q<n>)` markers yourself, no planner. Any other answer:
     re-spawn the planner in patch mode (the previous plan, the answers), so
     it rewrites the `(Q<n>)` lines instead of planning again; stamp `plan
     patch` (report.md "Timings"). A patch that returns open questions (new
     ones, or ones an answer changed): ask those too, the same way, before
     the grounding check.
   - **c. Settings.** Derive the settings from its `Risk areas:`, `UI
     scope`, WPs, sequence, and size estimate. A chat plan that has WPs or a
     sequence goes back to the planner for the doc, however small. `Plan:
     chat`: show the brief (brief.md) and wait for "Looks good"; d to f are
     `Plan: doc` only.
   - **d. Size check.** A plan over 60 lines (checklist and WPs excluded;
     `wc -l`) or a change estimated over about 400 lines goes back to the
     planner once to cut or split it before the grounding check.
   - **e. Grounding check.** Spawn `Explore` ("Models and effort":
     exploration row) with the plan path. It:
     - sorts each cited anchor as **confirmed** (existing code matches the
       claim), **mismatch** (existing code differs), or **planned** (marked
       `(new)` or `(changes)`, or code the plan itself adds: skipped, never
       a mismatch);
     - checks each `Assumptions:` line;
     - checks completeness, what the plan did not cite: searches for each
       signature, field, export, or behavior the plan changes and lists
       every caller or consumer missing from `Blast radius:` as
       **unlisted**, with its `path:line`, and any existing helper that
       already does what the plan builds new and is missing from `Reuse:`;
     - returns anchors checked, mismatches, planned skipped, assumptions
       confirmed or refuted, unlisted callers, reuse candidates.

     Fix the mismatches and add the unlisted callers to `Blast radius:`
     yourself. An unlisted caller or a reuse candidate that changes the
     approach, the files, or the size estimate goes back to the planner
     once, in patch mode (stamp `plan patch`). After a patch the grounding
     check covers only the anchors under the planner's `Changed:`.
   - **f. Brief.** Show the brief with the plan path and `Grounding: N
     anchors, M fixed, K unverified, U unlisted` (N counts existing-code
     anchors only; U is the callers the plan had missed), and wait for
     "Looks good".
2. **Implement** (`harnex:implementer`; stamp `implement start` before the
   first spawn and `implement end` after the last merge), in this order:
   - **a. Branch** first, in every target repo, and note each repo's HEAD
     there as `<start>`. Then the **acceptance tests**, before any WP
     (standards.md "Acceptance tests first"; skip on `Acceptance: none`):
     spawn one fresh `harnex:implementer` in acceptance mode per repo, with
     the plan (path, or the chat plan verbatim), the `AC<n>` ids whose tests
     live in that repo, and no WP doc. It writes only test files and returns
     them failing. Freeze them from that repo with those ids: `node <this
     skill's folder>/harnex.mjs acceptance freeze <AC ids> <test files>`; exit
     1 prints the ids with no test, which go back to that implementer once.
     A sequence freezes, per change, only the ids that change delivers.
     Commit them (`git add -- <files>`, `git commit -qm "wip: acceptance
     tests" -- <files>`) so every WP worktree holds them.
   - **b. Spawn.** Input: the plan (path, or the chat plan verbatim) and its
     WP path. One implementer per WP (no WPs: one implementer). WPs the
     planner marks `parallel: yes` in the same repo run concurrently, each
     in a worktree you make per `worktrees.md` (kind `wp`: leftovers,
     create, link, spawn); WPs in different repos run concurrently without
     one; a WP with `depends:` starts after those it names are merged.
     Before creating a worktree, commit what earlier WPs left in the feature
     checkout, only the files their reports list (`git add -- <files>`, `git
     commit -qm "wip" -- <files>`; never `-A`, and never a commit without
     the file list, which takes everything staged; the developer's own
     untracked files stay out), so the worktree branches from a HEAD that
     holds them. Resume an implementer only for a fix round or a merge
     conflict on its own WP; any other task (an integration pass, a new kind
     of test) gets a fresh one, since a worker's context only grows. Each
     implementer runs its inner loop (failing test first, its WP's impacted
     tests, lint, typecheck) and reports numbers that are not authoritative.
   - **c. Merge** every WP back before the gates. A worktree WP returns
     uncommitted. To merge it: commit it in its worktree (`worktrees.md`
     "Commit"); commit what the feature checkout holds uncommitted from
     other WPs, the same way as in b; `git merge` its branch; then
     `worktrees.md` "Remove". A conflict: leave the merge open, its
     implementer resolves the markers (no commit), then `git add -- <those
     files>` and `git commit --no-edit`. After the last WP, `git reset
     --soft <start>` (per repo) leaves the change staged and uncommitted for
     the gates and Delivery. Between merges run at most the merged WPs'
     impacted tests (a build when WPs share files); the full suite runs only
     in the validator (its re-runs after a fix included), never here or in
     implementers.
   - **d. WP review**, plans with WPs only (no WPs: the gate review in step
     3 is the only review): when a WP returns, spawn one `harnex:reviewer`
     on that WP's diff (its files and their callers), parallel WPs in
     parallel, and fix its findings once ("Review loop"); a delta review
     follows only for a risk-area fix or a CRITICAL. Its fixes are made by
     that WP's implementer in the feature checkout once the WP is merged,
     and committed like a WP (`git add -- <files from the fix report>`, `git
     commit -qm "wip: <wp> fixes" -- <those files>`) before any later
     worktree WP merges. It blocks the WPs that `depends:` on it when the WP
     is `early-validate: yes` or touches a risk area; for any other WP the
     dependents start at once, their merges come after its fixes, and the
     gate review covers a dependent built on the unfixed code.
   - **e. Early validation.** `early-validate: yes` on a WP (a risk-area WP
     that later WPs build on): once it is merged and its review fixes are
     in, spawn `harnex:validator` in early mode on that WP only, and fix
     what fails before the WPs that depend on it start.
   - **f. Early UI review** (after the WP review and its fixes), only when
     the developer turned it on at the brief for the plan's `Early UI
     candidates:`: after that WP is merged into the feature branch (the dev
     server runs from the merged checkout), spawn `harnex:ui-ux-reviewer` in
     early mode on that WP's diff and screens, and fix its findings before
     the dependent WPs start. It never runs next to another browser session.
     The full UI review in step 5 still runs once on the merged change.
3. **Gate review** (`harnex:reviewer`, model per settings; stamp `review
   start`, and `review end` once its fixes are in) on the whole
   diff across all WPs: requirement, plan, and the WP review findings (so
   it does not repeat them). It reads by risk area for what a WP review
   cannot see: the contracts between WPs and repos (unwired triggers, a
   blocking launch, a stale stream). Multi-repo: one reviewer across all of
   them. Then "Review loop": verify, fixes, delta review.
4. **Validator, once, on the final code** (`harnex:validator`; stamp
   `validate start` and `validate end`): after the
   gate review's fixes (and its delta review) are in, so its numbers cover
   what ships. Input: plan, every implementation report, tier, tier
   profile, dev-server URL. Multi-repo: one validator per repo. A journey
   belongs to its entry's repo (the planner prefixes the entry with
   `<repo>:` on a multi-repo plan): pass each validator only those, and it
   walks them end to end through the other repos' running services. A chat
   plan is one repo, so one validator gets every journey. Check each
   `Coverage:` line ("Journey coverage"). A failure goes to "Review loop"
   and the validator re-runs on the fix.
5. **UI review** (`harnex:ui-ux-reviewer`; stamp `ui start` and `ui end`),
   once, last, after the validator
   passes, when `UI: yes`, over every changed screen on the final UI. Scope
   is the plan's `UI scope` widened by the changed files (standards.md "UI
   and UX review"): `git diff --name-only <base>...HEAD` plus uncommitted
   and untracked, where `<base>` is `git symbolic-ref --short
   refs/remotes/origin/HEAD`, else `develop`, else `main`, else `master`.
   Re-evaluate it every round. Pass the `ui: yes` journeys; check its
   `Coverage:` line ("Journey coverage").
6. **Sequences** (the planner's `Delivery:` line): `separate PRs`: each
   change runs steps 2-5 and Completion in order, since each merges alone,
   with `untracked save` again before each change's step 2.
   `together`: implement the changes in order, then steps 3-5 once.

Webapps, both flows: start the dev server once, from the merged checkout
(an early run happens after its WP is merged, so this holds), before the
first validation or UI review, early or final (restart it after a merge it
would not hot-reload), the way the repo says (standards.md "Run target"; desktop app:
`preview_start`), pass its URL on, stop it at Completion.

## Journey coverage
After every run, full or delta, of a gate agent that returns a `Coverage:`
line: the validator (`/harnex` always; Quick only on `Tier: full`) and the UI
reviewer; not after early or `harnex:reviewer` runs. Delta runs after a fix
get only the journeys of the WPs whose files the fix touched (no WPs: all),
so a fix to J2's screen re-walks J2 again. Take its line, drop every
`(reason)` (a `walked` that carried one becomes `partial`), and run `node <this skill's folder>/harnex.mjs coverage
<J1,J2,...> '<J1=walked J2=blocked ...>'` with the ids that agent was given
(the `ui: yes` ones for the UI reviewer). Pass only those tokens, never a
reason: it is agent text and never goes into a shell command. Exit 0: covered
(it also catches the `J<n>+` ids the agent added). Exit 1: it prints each gap
(`J2 skipped`, `J4 missing`). Re-spawn that agent once with only the gap ids
and its reason; this is not a fix round and never goes to the implementer.
Check the re-run's line alone against those ids, never joined to the old
line. A gap left after that is `NOT VERIFIED` in the report (`Not verified:`,
naming the journey), and the gate is not APPROVE or PASS for it. Quick with no
validator: walk every journey and state yourself in step 3 and list any you
could not as `Not verified:`; no helper check. No `Journeys:` line
(backend-only change): skip the check.

## Review loop
- Only CRITICAL, MUST-FIX, and failing tests open a round. Any other label
  counts as MUST-FIX; NICE-TO-HAVE goes to the report.
- **Verify first** (`/harnex` with `Reviewer: default`, the gate review
  only, not WP or delta reviews): when it returns CRITICAL or MUST-FIX
  findings, spawn one more fresh `harnex:reviewer` (no `model` override) in
  verify mode with those findings, the requirement, and `<base>`. REFUTED:
  dropped, counted in the report. PLAUSIBLE MUST-FIX: NICE-TO-HAVE.
  CONFIRMED, and any CRITICAL not REFUTED: kept. Nothing kept: APPROVE.
- **High-risk, still open:** a confirmed risk-area MUST-FIX, or a CRITICAL
  the developer approved fixing (see below), that survives the high-effort
  fix gets one more `harnex:implementer` attempt on the last row of "Models
  and effort", then "Escalate and wait".
- **Escalate and wait** instead of fixing when a finding is CRITICAL, a fix
  would change scope, architecture, a public contract, a frozen acceptance
  test, or an existing test the plan doesn't name, a new dependency is copyleft, or the plan doesn't
  settle the call. Present finding, options, recommendation.
- **Fix:** Quick, or a few lines outside any risk area with no failing
  test: fix it yourself. Otherwise route each failure and finding to the
  `harnex:implementer` of the WP that owns its file (a file no WP owns:
  the WP whose change caused it; no WPs: one implementer), in patch mode:
  each with only its own list, the plan, and that WP's implementation
  report, so a fresh worker changes what the list touches and re-explores
  nothing; at the "reproducible failure" row of "Models and effort"
  (`effort: high`). The WPs are merged, so in one
  repo they run one after another.
- **WP review fixes:** one pass, no round counted; a delta review only for a
  risk-area fix or a CRITICAL. The gate review sees the merged result anyway.
- **Re-check the delta only.** After a fix, a
  `harnex:reviewer` in delta mode gets its previous findings and the fix
  diff and verifies those, not the whole change, only when the fix touches
  a risk area (sync, insertion, schema, data loss, anything under "Risk
  areas") or answers a CRITICAL. A low-risk fix skips it. Every fix, risk
  area or not, gets its impacted tests re-run: yourself on Quick (on
  `Tier: full` the validator), else a `harnex:suite-runner` on the tier profile's impacted command (numbers not
  authoritative: the validator that follows runs the tier). A fix after the
  validator ran (its own failures) re-runs the validator on the plan's tier,
  journeys of the touched WPs only, plus the live smoke when the fix touches
  its path.
- **UI review fixes:** the UI reviewer re-runs in delta mode only when a fix
  went beyond wording (copy, labels): touched screens and journeys plus its
  previous findings. A wording-only fix gets the impacted tests re-run, no
  browser session. Any UI fix beyond wording, and any that touched non-UI code,
  also gets the validator on the plan's tier (journeys of the touched
  screens), because the UI review runs after the validator and its
  impacted-test numbers are not authoritative.
- **Cap: 3 rounds** per run: the gate fix passes (gate review, validator, UI
  review) and inline fixes together; a round is one fix pass plus its
  re-check. WP review fixes, early-validate fixes and the high-risk extra
  attempt count no round. A fix that opens a new finding in the same file as
  the previous round: escalate after round 2, do not spend the third. Still failing: stop and escalate with what
  remains, what was tried, and a recommendation.

## Completion
Read report.md, `review-guide.md`, and `../pr-review/criteria.md` now; the
reviewer's guide and the `Criteria:` line are never skipped. Then follow
report.md, including the metrics record: one report shape for both
flows, timings on `/harnex` only (stamped from `run start`; stamp `run
end` first, from the target repo). Both flows: the
reviewer's guide per `review-guide.md`, the pre-PR gate
(report.md: the `/pr-review` criteria, so the second reviewer finds
nothing), and delivery
(report.md "Delivery"): commit, push, and the PR are each optional and only
on the developer's yes; an opened PR's link is the last line.
Before the report, run `node <this skill's folder>/harnex.mjs untracked new`
once (it uses up the baseline; a second call fails with "no baseline"). It
lists the untracked files this run added since `untracked save` at run start
(report.md "Timings"); remove the artifacts among them (standards.md "Test
organization"), or list them under `Not verified:`. Never remove a file
that was there at run start, or one the change adds (in the plan or the
diff).

## Headless
No one can answer: the caller says so (CI, a scripted or delegated run), or
AskUserQuestion is unavailable.
- Never wait. At every question (the greenfield round, brief, open questions, escalation, skip
  approvals) take the recommended option and record the
  question, its options, and the pick (report.md `Headless:`). No
  recommended option, or a CRITICAL finding: stop and report it; never
  guess.
- Still show the brief; it opens the report.
- Stay on the current branch (this overrides Quick step 1 and "/harnex"
  step 2) and never commit, push, or open a PR unless the caller said to:
  Delivery is "nothing", whatever its recommended option.
- A step the environment denies (a command, a browser): use the documented
  fallback if there is one (standards.md "Independent red check"), else NOT
  VERIFIED with the reason; never work around it.

## Gotchas
- Handoffs are the agent's entire context. Pass docs as paths and reports
  verbatim; a summary drops the line that mattered.
- Never substitute `general-purpose`, `harnex:suite-runner`, or a repo's own
  agent of a similar name (a repo `reviewer`, `test-runner`) for a harnex
  phase agent.
- On `/harnex`, test numbers come from the validator, never from you or the
  implementers. Theirs and yours there are NOT VERIFIED. The validator runs
  once, after the review and its fixes, never beside the gate review.
- Agents relabel severities (SHOULD, MINOR). Treat them as MUST-FIX; never
  downgrade a finding yourself.
- A failing test reported by a reviewer is a validation failure, not a
  review finding.
- A journey not `walked` in a Coverage line is an environment gap, not a code
  defect: re-run it per "Journey coverage", never a fix round or the implementer.
- A validator or UI reviewer run that says PASS or APPROVE without a
  `Coverage:` line covering its journeys has not finished: run "Journey
  coverage", never accept the verdict. Early runs and the code reviewer have
  no Coverage line.
- `NOT VERIFIED: no browser tool` is an environment gap: fix the tool and
  re-run that reviewer. It is not a fix round and never goes to the
  implementer.
- Never run the UI reviewer on a failing build or alongside another browser
  session.
- Green by loosening a test is not green (standards.md "Tests are the
  goalposts"), and neither is green by rewriting an acceptance test to fit
  the code: `acceptance check` catches it.
- Acceptance and journey tests come from the plan, never from the code that
  was built. A journey or acceptance test written after the implementation
  proves only that the code does what it does.
- Diff against `<base>` from `origin/HEAD`, never a hardcoded branch.
- A NICE-TO-HAVE never opens a round; three rounds of polish is the failure
  mode the cap exists for.
