import fs from 'fs'
import path from 'path'
import { describe, expect, it } from 'vitest'
import { measure, report, type FailureClass, type GuardKind, type Verdict } from '../effectiveness'

// Is each guard working? A class seen again after its guard shipped is a
// leak. The loop adds guards on evidence; this holds it to removing or
// strengthening the ones that don't work (docs/agents/learning-loop.md).

const registry = JSON.parse(
  fs.readFileSync(path.join(process.cwd(), 'docs/agents/classes.json'), 'utf8'),
) as { classes: FailureClass[] }
const today = new Date().toISOString().slice(0, 10)

const cls = (over: Partial<FailureClass>): FailureClass => ({
  id: 'x', summary: 's', source: 'src', seen: ['2026-10-01'],
  guard: { kind: 'test', ref: 'a.test.ts' }, guardedOn: '2026-10-01', ...over,
})

describe('measure', () => {
  it('counts a sighting on the guard day as the reason for it, not a leak', () => {
    expect(measure(cls({}), '2026-10-31')).toMatchObject({ before: 1, after: 0, daysGuarded: 30, verdict: 'holding' })
  })

  it('calls a later sighting a leak until the guard is revised on or after it', () => {
    const leaked = cls({ seen: ['2026-10-01', '2026-10-20'] })
    expect(measure(leaked, '2026-11-01')).toMatchObject({ before: 1, after: 1, verdict: 'leaked' })
    expect(measure({ ...leaked, revised: ['2026-10-19'] }, '2026-11-01').verdict).toBe('leaked')
    expect(measure({ ...leaked, revised: ['2026-10-20'] }, '2026-11-01').verdict).toBe('revised')
  })

  it('reports a leaked written rule separately, as the case for a test', () => {
    const rule = cls({ guard: { kind: 'rule', ref: 'SKILL.md' }, seen: ['2026-10-01', '2026-11-01'] })
    expect(measure(rule, '2026-12-01').verdict).toBe('rule-leaked')
  })

  it('does not measure a pending guard', () => {
    const pending = cls({ guard: { kind: 'pending', ref: 'tests/x' }, guardedOn: undefined })
    expect(measure(pending, '2026-12-01')).toMatchObject({ verdict: 'pending', daysGuarded: null })
  })
})

describe('the registry', () => {
  it('dates every guard that has landed, never before the date it was added', () => {
    for (const c of registry.classes) {
      if (c.guard.kind === 'pending') continue
      expect(c.guardedOn, c.id).toMatch(/^\d{4}-\d{2}-\d{2}$/)
      expect(c.guardedOn! <= today, c.id).toBe(true)
      for (const r of c.revised ?? []) expect(r >= c.guardedOn!, `${c.id} revised ${r}`).toBe(true)
    }
  })

  // The recursive step: a test or CI guard that let its class through has to
  // be strengthened, and the date of that change recorded in `revised`.
  it('leaves no test or CI guard leaked without a revision', () => {
    const leaked = registry.classes.filter((c) => measure(c, today).verdict === 'leaked').map((c) => c.id)
    expect(leaked).toEqual([])
  })

  it('prints one line per class and a total for the retro', () => {
    const out = report(registry.classes, today).split('\n')
    expect(out).toHaveLength(registry.classes.length + 1)
    expect(out.at(-1)).toMatch(/^Guards: \d+ holding/)
  })
})

// Real data, fixed date: the same measure() the retro uses, run on the actual
// registry so a bad entry fails here instead of silently reading as "holding".
describe('the registry, measured on a fixed date', () => {
  const FIXED = '2026-12-16'
  const KINDS: GuardKind[] = ['test', 'ci', 'rule', 'pending']
  const VERDICTS: Verdict[] = ['holding', 'leaked', 'revised', 'rule-leaked', 'pending']

  it('uses only known guard kinds and gives every class an allowed verdict', () => {
    for (const c of registry.classes) {
      expect(KINDS, `${c.id} guard kind "${c.guard.kind}"`).toContain(c.guard.kind)
      expect(VERDICTS, c.id).toContain(measure(c, FIXED).verdict)
    }
  })

  // Not "guard after first sighting": money-ask's guard (10-23) predates its
  // only sighting (11-04), which is exactly a leak that was then revised.
  it('keeps every sighting a real date that is not in the future', () => {
    for (const c of registry.classes) {
      for (const d of c.seen) {
        expect(d, c.id).toMatch(/^\d{4}-\d{2}-\d{2}$/)
        expect(Number.isNaN(Date.parse(d)), `${c.id} ${d}`).toBe(false)
        // Against today, not FIXED: the next sighting logged must not fail CI.
        expect(d <= today, `${c.id} saw ${d}, which is in the future`).toBe(true)
      }
    }
  })

  it('has no test or CI guard leaking without a revision', () => {
    const verdicts = Object.fromEntries(registry.classes.map((c) => [c.id, measure(c, FIXED).verdict]))
    expect(Object.entries(verdicts).filter(([, v]) => v === 'leaked')).toEqual([])
  })

  it('reports a verdict for every class on the fixed date', () => {
    const lines = report(registry.classes, FIXED).split('\n')
    expect(lines).toHaveLength(registry.classes.length + 1)
    for (const c of registry.classes) expect(lines.some((l) => l.startsWith(c.id)), c.id).toBe(true)
  })
})
