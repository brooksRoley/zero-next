---
name: site-audit
description: Read-only audit of brooksroley.com and this repo, grouped by beat (readiness, public copy, live site, accessibility, games, process). Every finding is tagged with a failure-class id from docs/agents/classes.json. Use when asked to audit the site, before choosing a session's work, or from the auditor agent.
---

# Site audit

Read-only. Find problems; do not fix them. Fixing is the fixer agent's job, one finding per PR.

## Before you start

1. Read `docs/agents/classes.json`. Those ids are the vocabulary for findings.
2. Pick the beats to run. The routine runs the beat for the day's role (below) plus **Readiness**
   every session. "Audit the site" with no beat named means all of them.

| Role | Beat |
|---|---|
| CEO, Business PM + UXR | Public copy, Accessibility |
| CTO, Staff Engineer | Process, Live site |
| Technical PM, CFO | Process |
| Chief Data Scientist | Games (the player metrics) |

## Beats

Each check names the class its failure belongs to. A check that already has a test is cheap: run the
test and report only if it fails.

### Readiness (every session)
- `[unfinished-public]` `yarn vitest run src/lib/__tests__/hiringReadiness.test.ts`
- `[copy-misspelling]` `yarn vitest run src/lib/__tests__/resume.test.ts`
- `[stale-doc-claim]` `public/Brooks_Roley.pdf` is not older than `src/lib/resume.ts`
  (`git log -1 --format=%cs -- <file>` on each).

### Public copy
- `[unstated-claim]` Read the home page, `/resume` and `/consulting` copy (`src/lib/resume.ts`,
  `src/lib/narrative.ts`, `src/lib/deepDive.ts`). Every claim about employers, clients, scale or
  skills must trace to `src/lib/resume.ts`.
- `[money-ask]` `yarn vitest run src/lib/__tests__/noTipJar.test.ts`
- `[copy-misspelling]` Product names against their official spelling (TypeScript, Next.js, Vue,
  Vuetify, Node.js, PostgreSQL, WebAssembly, Box2D).

### Live site
- `[unfinished-public]` Fetch the production home page, `/resume` and `/theater`: status 200, a
  `<title>` that names Brooks Roley, no "Coming soon".
- `[stale-doc-claim]` The CLAUDE.md test count against the real count from `yarn test`.

### Accessibility
- `[unreadable-copy]` Any text drawn over a canvas or image has a contrast test, or report it.
- Focus is visible on every link and button you can tab to on the page under audit.

### Games
- Per CLAUDE.local.md's Players rules: each game a visitor can reach fires `game_start` and
  `game_end` (`src/lib/__tests__/gameTracking.test.ts`).
- One instruction on screen at a time for a first-time player; the game works at phone width.

### Process
- `[review-overload]` `gh pr list --state open --json number,createdAt` — count, and the age of the
  oldest. Four or more is a finding.
- `[stranded-branch]` `git ls-remote --heads origin` against `gh pr list --state all --json headRefName`:
  any pushed branch with no PR.
- `[merge-skew]` Is main green? `gh run list --branch main --limit 1`.
- `[false-green]` Do the last three PR bodies paste real command output?
- `[secret-compare]` `git grep -nE "(===|!==) *process\.env\.[A-Z_]*(KEY|SECRET|TOKEN)|process\.env\.[A-Z_]*(KEY|SECRET|TOKEN)[^;]*(===|!==)" -- src`: any
  secret compared without `safeEqual`, or a new secret accepted by a route it was not issued for.

## Reporting

One line per finding, worst first:

```
[class-id] what is wrong — evidence (file:line, URL, command output) — owner: agent | brooks
```

- A problem no class fits gets `[new:<short-slug>]`. The retro promotes it when it recurs.
- Nothing found in a beat: one line, "<beat>: clean".
- Record findings on the Board (the Notion ledger) with the class id at the start of the row title,
  so the weekly retro can count them. Never re-file a finding the Board already has open; add one to
  its flag count instead.
- Follow `verify-claims` for anything you report as passing.
