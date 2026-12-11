---
name: learn-loop
description: The weekly retro that turns repeated audit findings into tests. Counts the week's findings by failure class, updates docs/agents/classes.json, and opens at most one PR that guards the most-repeated unguarded class. Use for the Monday retro, or when asked to run the retro or "learn from the findings".
---

# Learn loop

The design is in `docs/agents/learning-loop.md`. In one line: **a finding seen twice becomes a guard.**

## 1. Gather (read-only)

Collect the findings from the last 7 days:
- Board rows (the Notion ledger) whose titles start with `[class-id]` or `[new:…]`.
- `gh run list --status failure --created ">=$(date -d "7 days ago" +%F 2>/dev/null || date -v-7d +%F)"` on main: each red run is a finding.
  Name its class from the failure (a type error after two merges is `[merge-skew]`).
- `git log --since="7 days ago" --grep "^fix" --format="%cs %s"`: each fix names what broke.
- Corrections Brooks made in review comments: `gh pr list --state merged --search "merged:>=$(date -d "7 days ago" +%F 2>/dev/null || date -v-7d +%F)"`,
  then `gh pr view <n> --comments`.

## 2. Update the registry

In `docs/agents/classes.json`:
- Append each sighting's date to that class's `seen` (one date per distinct incident, not per row).
- A `[new:<slug>]` seen twice becomes a class: `id`, `summary`, `seen`, `guard`, `source`.
- Never delete a class. Never edit `seen` to make a class look quieter.

## 3. Pick one class to guard

Candidates are classes with **two or more sightings** whose guard `kind` is `rule` or `pending`
without a `whyNoTest`. Pick the one with the most sightings (ties: the most recent). Then, in one PR:
- **Test or CI step if one can exist.** Write the test that fails on the last sighting's mistake.
  Set `guard` to `{ "kind": "test", "ref": "<path>" }` or `{ "kind": "ci", "ref": "<step name>" }`.
- **If none can,** write `whyNoTest` (one sentence) and tighten the skill check that catches it.
- **Prune:** delete the prose rule in CLAUDE.md or a skill that the new guard now carries, if any.

The PR follows the Sustainable Cadence rules (it counts toward the four-PR cap) and `verify-claims`.
Its body includes a "What this teaches" box with a `Level:` line, usually "L6: cross-codebase
consistency" or "L5: measurement".

## 3b. Measure the guards

Run `yarn agents:effectiveness`. A class seen after its `guardedOn` date is a leak:
- **leaked** (test or CI guard): strengthen the test so it fails on the new sighting, and add that date
  to the class's `revised`. `effectiveness.test.ts` fails until you do.
- **rule-leaked**: the written rule did not stop it. Prefer this class when picking what to guard in step 3.
- A new guard gets `guardedOn` = the date its PR merged.

## 4. Report (four lines)

```
Retro <date>: <N> findings in <M> classes. Most repeated: [<id>] ×<n>.
Guarded: [<id>] by <test or CI step> (PR #<n>) | nothing crossed the threshold.
New classes: <ids or none>.
Guards: <the total line from yarn agents:effectiveness>.
```

Append the report to Running Notes' Session History. If no class crossed the threshold, open no PR.
