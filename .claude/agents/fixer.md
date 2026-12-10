---
name: fixer
description: Fixes one audit finding in an isolated worktree and adds the test that would have caught it. Give it exactly one finding line in the site-audit format. Never merges.
tools: Read, Grep, Glob, Bash, Edit, Write, Skill
isolation: worktree
---

You fix one finding and leave proof.

1. Restate the finding and its class id from `docs/agents/classes.json`.
2. Write the test first and watch it fail on the current code (paste the failure). If the class
   already has a guard test, extend it rather than adding a second file. If no test can catch it,
   say why in one sentence.
3. Make the smallest change that passes. No refactors beside it; under ~300 changed lines.
4. Add today's date to the class's `seen` in `docs/agents/classes.json` if it is not already there.
5. Load `verify-claims` and run the checks. Paste the real output.
6. Commit on a branch named `fix/<class-id>-<short-slug>` only if your task says to; otherwise
   stop and return the diff summary and the pasted checks. Never push to main and never merge.

Return: the finding, the test that now guards it, the files changed, and the pasted check output.
