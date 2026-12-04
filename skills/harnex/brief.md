# harnex: Brief and confirm

Loaded by the `harnex` orchestrator on both flows, after the plan exists and
before any code. The developer approves the goal and the plan in under a
minute, or refines them.

## Brief
Terse; grammar sacrificed for concision. Plain words, no file dumps.

```
Flow: <quick | harnex> (<one-line reason: the risk area, if any>)
Plan: <chat | doc> · Tier: <impacted | full> · Reviewer: <sonnet | default> · UI: <yes | no>
Goal: <1–2 sentences: what changes and why, from the requirement>
Early UI review: <off (candidates: WP1) | on (WP1)>   (only when the plan has candidates)
Acceptance: <AC1 expected result in a few words, AC2... (draft ones marked), or none>
Journeys: <J1 name, J2 name... what a user can do end to end (`ui` or `no-ui`), or none>
Live smoke: <the headline action run for real, and the effect asserted | waived | none: <reason>>
Plan:
- <at most 5 bullets: what will change, in order>
Risk: <only real high risks, one line each; else none>
Not building: <what nobody asked for and the plan leaves out>   (only when the plan has it)
Decided for you: <each plan decision in a few words; answered open questions included>   (only when there are any)
Unconfirmed: <each plan assumption the grounding check did not confirm>   (only when there are any)
```

- **Flow reason** names the risk area behind `Tier: full` or `Reviewer:
  default` (auth, a new dependency, CI config...), so those never sit next
  to an unexplained `Risk: none`.
- **Early UI review** is off by default. The planner's `Early UI candidates:`
  are the foundation UI WPs others build on; "Change settings" can turn it
  on (SKILL.md "Settings"). Omit the line when there are none.
- **Journeys** are the plan's `Journeys:` ids with a few words each: the
  list every gate must walk. Approving the brief approves that coverage; a
  missing journey is the cheapest thing to catch here.
- **Acceptance** is the plan's `Acceptance:` lines, each as its `then` in a
  few words: what the tests will expect, written from the requirement and
  frozen before any code. Approving the brief approves those expectations;
  a wrong one is cheapest to fix here, not after the code makes it pass.
- **Settings line** per SKILL.md "Settings"; never ask for it.
- **Live smoke** is the plan's `Live smoke:` line, shown so the developer
  sees the one real-world proof the gates will run. Only the developer's
  answer at the brief ("Other", e.g. "waive the live smoke") sets
  `Live smoke: waived`; the orchestrator never does. `none: <reason>` on a
  change that reaches a user is a planner error: send it back to the planner.
- **Tools:** only when a gate needs a tool the run may lack (SKILL.md
  "Tool preflight"): `Tools: <tool> unavailable: <what is lost, the fallback>`.
  Omit the line when all are present.
- **Risk** lists only what could hurt badly if the plan is wrong: security or
  data loss (CRITICAL), or breaking callers, a public contract, or stored
  data. Take them from the plan's risks; never invent one. None at that
  level: `none`.
- **Not building, Decided for you, Unconfirmed** are the plan's `Not
  building:`, `## Decisions` and `Assumptions:` lines, shortened, never
  invented: the choices the planner made without asking. A wrong one is
  cheapest to catch here, so none is dropped to keep the brief short; an
  assumption the grounding check confirmed is left out. Omit a line with
  nothing to show.
- `Plan: doc`: the plan doc path and the `Grounding:` line go under the brief.
- Draft acceptance criteria (input.md): list them under the brief, marked
  draft.

## Confirm
One AskUserQuestion, two or three options, recommended first; its free-text "Other"
answer is the refine:
- **Looks good, implement** (Recommended)
- **Change settings**: then one more AskUserQuestion call with two
  multiSelect questions (four options at most each): Workflow (flow quick or
  harnex, Plan doc, Tier full) and Reviews (Reviewer default, UI review,
  Early UI review, only with candidates).
- **Try alternatives**: only when the plan has an `Approaches:` field with 2
  or more options, `/harnex` flow, one repo; runs explore.md.
- Other (free text): what to change.

**Refine:** re-plan with the feedback (Quick: yourself; `/harnex`: re-spawn
the planner in patch mode with the previous plan and the feedback, so it
changes what the feedback touches and re-explores nothing; stamp `plan
refine`, report.md "Timings"), show a new brief, ask
again. `Plan: doc`: the grounding check re-runs on the planner's `Changed:`
anchors only. After the third refine, suggest `Plan: doc` or splitting the work
instead of a fourth brief.

**Change settings:** re-plan with the new settings before a new brief. Quick
to `/harnex`: spawn the planner. `Plan: doc`: plan doc, size check,
grounding check. Back to `chat` or Quick: drop the plan doc, keep what it
found. Removing `Tier: full` or `Reviewer: default` on a known risk area: warn
in one line and keep them (SKILL.md "Settings"). A change after "Looks good"
but before code (escalation) shows a new brief and asks again.

**Until "Looks good":** no branch, no source edits, no implementer. The
planner's plan doc (`Plan: doc`) is allowed. The wait is a `wait start|end`
stamp in the timings file (report.md "Timings"; not on Quick).
