import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'

// Every `eslint-disable` comment under src/ is a lint rule switched off by hand.
// This ratchet may only shrink: fix the code, delete the comment, lower the
// count here. A new disable (or a new file with one) fails until someone
// argues for it in review by raising a number on purpose.
const BASELINE: Record<string, number> = {
  'src/components/EmberText.tsx': 1,
  'src/components/EndlessPuzzle.jsx': 1,
  'src/components/PuzzleBoard.jsx': 1,
  'src/components/WaxSeal.jsx': 1,
  'src/components/__tests__/NavHeader.test.jsx': 1,
  'src/hooks/useMatchmaking.js': 2,
  'src/pages/_app.tsx': 1,
  'src/pages/nba.tsx': 2,
  'src/pages/posts/go/index.js': 4,
  'src/pages/posts/pente.js': 5,
}

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name)
    if (entry.isDirectory()) walk(p, out)
    else if (/\.(jsx?|tsx?)$/.test(entry.name)) out.push(p.split(path.sep).join('/'))
  }
  return out
}

function countDisables(file: string): number {
  // Count comment directives only, so this test file's own prose is not counted.
  return (fs.readFileSync(file, 'utf8').match(/(\/\/|\/\*)\s*eslint-disable/g) ?? []).length
}

describe('eslint-disable ratchet', () => {
  const found: Record<string, number> = {}
  for (const f of walk('src')) {
    const n = countDisables(f)
    if (n > 0) found[f] = n
  }

  it('no file has more eslint-disable comments than its baseline', () => {
    const over = Object.entries(found)
      .filter(([f, n]) => n > (BASELINE[f] ?? 0))
      .map(([f, n]) => `${f}: ${n} > ${BASELINE[f] ?? 0}`)
    expect(over).toEqual([])
  })

  it('the baseline has no stale slack: lower a count when a disable is removed', () => {
    const slack = Object.entries(BASELINE)
      .filter(([f, n]) => (found[f] ?? 0) < n)
      .map(([f, n]) => `${f}: baseline ${n}, found ${found[f] ?? 0}`)
    expect(slack).toEqual([])
  })
})
