# The learning loop

How the site's agents get better at auditing and fixing it, instead of finding the same problems again.
Written 2026-12-01.

## The problem

The daily routine has run since July 2026 and keeps relearning the same lessons. CLAUDE.md records
them as prose: a session claimed 281 of 281 tests passing while the suite was red; four branches
were pushed and never opened as PRs; an LLC that does not exist appeared on a live page. Prose rules
cost tokens on every run and are easy to skim past. The lessons that stopped recurring are the ones
that became tests: `noTipJar.test.ts`, `narrative.test.ts`, `hiringReadiness.test.ts`.

So the loop has one job: **turn a repeated finding into a guard**, and do it on evidence.

## The pieces

| Piece | What it does |
|---|---|
| `docs/agents/classes.json` | The registry. Each failure class has an id, the dates it was seen, its guard, and where the evidence is. |
| `.claude/skills/site-audit` | The audit. Read-only checks grouped by beat; every finding is tagged with a class id. |
| `.claude/skills/verify-claims` | How to prove a check passed. Every session uses it before saying "green". |
| `.claude/skills/learn-loop` | The weekly retro. Counts findings by class and opens at most one PR that adds a guard. |
| `.claude/agents/auditor.md` | A read-only subagent that runs `site-audit` and returns findings. |
| `.claude/agents/fixer.md` | A subagent in its own worktree that fixes one finding and adds the test that would have caught it. |
| `src/lib/__tests__/learningLoop.test.ts` | Keeps the loop honest: every guard exists, and a class seen twice is guarded or says why not. |

## The cycle

1. **Audit.** The routine (or Brooks) runs the auditor. Findings come back as
   `[class-id] finding — evidence — owner`. A finding that fits no class is tagged `[new:<slug>]`.
2. **Record.** Findings go on the Board (the Notion ledger), with the class id at the start of the
   row's title, so they can be counted without a schema change.
3. **Fix.** The fixer takes one agent-owned finding, fixes it, and adds a test where one can exist.
4. **Retro, weekly.** `learn-loop` counts the week's findings by class and adds the dates to
   `classes.json`. When a class reaches two sightings and its guard is only a written rule, the retro's
   one PR promotes it to a test or a CI step, or writes `whyNoTest`. A `[new:…]` tag seen twice becomes
   a class.
5. **Prune.** A rule whose class has a test or CI guard is deleted from the prose instructions, since
   the test now carries it. The instructions should get shorter as the suite grows.

## Decisions and tradeoffs

- **The registry lives in the repo, not Notion.** Changes to it are diffs Brooks reviews in a PR, and a
  test can read it. Notion keeps the individual findings, which change daily. The cost is two homes;
  the class id is the join key.
- **The threshold is two, not three.** A class has to recur before it is worth a guard (one sighting
  may be noise), but waiting for a third has historically meant six weeks of a red suite.
- **One retro PR a week.** Brooks's review time is the scarce resource (Sustainable Cadence). The
  retro picks the class with the most sightings.
- **Some classes cannot be tested.** "Claimed green without output" happens in prose. Those carry a
  `whyNoTest` and the test only checks that the reason exists; the audit checks the behaviour.
- **The auditor cannot edit.** Separating finding from fixing keeps audits cheap to run often and
  keeps every change inside a reviewed PR.

## Where the guards stand (2026-12-16)

Output of `report()` on the real `classes.json`, run for 2026-12-16 (`src/lib/agents/__tests__/effectiveness.test.ts`
checks the shape of it on every run):

```
merge-skew         ci      before 1  after 0   15d  holding
false-green        rule    before 2  after 0   14d  holding
stale-doc-claim    rule    before 1  after 0   14d  holding
stranded-branch    rule    before 1  after 0   14d  holding
copy-misspelling   test    before 1  after 0   70d  holding
unstated-claim     test    before 2  after 0   41d  holding
unfinished-public  test    before 1  after 1   70d  revised
money-ask          test    before 0  after 1   54d  revised
secret-compare     test    before 1  after 0   69d  holding
unreadable-copy    pending before 1  after 0        pending
review-overload    rule    before 2  after 1   14d  rule-leaked
stale-artifact     test    before 1  after 0    5d  holding
Guards: 8 holding, 2 revised after a leak, 0 leaked, 1 written rules leaked, 1 pending.
```

Known weakness: "holding" means *not seen again*, with no control for volume. A guard on a class that
audits rarely look for reads as holding whether or not it works. `review-overload` is the one written rule
that leaked, which is the case for promoting it to a test.

## What it does not do

It does not merge, does not raise the four-PR cap, and does not change CLAUDE.md rules without a PR
(Quarterly Meta-Retro: change the routine only on evidence).
