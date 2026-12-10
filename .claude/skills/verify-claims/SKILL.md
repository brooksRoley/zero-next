---
name: verify-claims
description: How to prove that tests, lint, the type check or a build passed before saying so in a PR, brief or reply. Use before any "green", "passing" or "clean" claim, and before committing.
---

# Verify claims

A pass is a command's output, not a sentence. Two failures this rule exists for are logged in
`docs/agents/classes.json` as `[false-green]`: a session reported 281 of 281 tests passing while the
suite had been red for six weeks, and another read `tsc`'s exit code from `$?` after piping it into
`tail`, which reports `tail`'s exit code.

## The checks, run separately

```bash
yarn test                 # paste the "Test Files" and "Tests" lines
yarn lint; echo "lint exit $?"
npx tsc --noEmit; echo "tsc exit $?"
```

- **Never read an exit code through a pipe.** `cmd | tail; echo $?` reports `tail`. Run the command
  bare, or use `set -o pipefail`, or `${PIPESTATUS[0]}` in bash.
- `next build` type-checks pages only. Test files are covered by `npx tsc --noEmit` and nothing else.
- **On a branch behind main, merge main first,** then run the checks. Two PRs that each pass can
  break main together (`[merge-skew]`).
- Paste real counts. If a check could not run (missing secret, no Chrome), say "not run" and why;
  never estimate.

## Before a commit

- **Interactive session:** Brooks verifies locally before anything is committed. Stop after the
  checks pass, say what changed and how to try it, and wait for his word.
- **Scheduled routine:** commit and open the PR with the pasted output in its body. Brooks reviews
  and merges; the routine never merges.
