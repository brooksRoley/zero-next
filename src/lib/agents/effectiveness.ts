/**
 * Does each guard in docs/agents/classes.json actually work?
 *
 * The learning loop adds a guard when a failure class recurs. This measures
 * the guard afterwards: a class seen again after its guard shipped means the
 * guard leaked. A leaked test or CI guard must be strengthened (a date in
 * `revised` on or after the leak); a leaked written rule is the signal to
 * promote it to a test. Pure: no I/O, so the retro and the tests share it.
 */

export type GuardKind = 'test' | 'ci' | 'rule' | 'pending'

export interface FailureClass {
  id: string
  summary: string
  seen: string[]
  guard: { kind: GuardKind; ref: string }
  /** When the guard landed on main (YYYY-MM-DD). Absent only while pending. */
  guardedOn?: string
  /** Dates the guard was strengthened after a leak. */
  revised?: string[]
  source: string
  whyNoTest?: string
}

export type Verdict = 'holding' | 'leaked' | 'revised' | 'rule-leaked' | 'pending'

export interface Effectiveness {
  id: string
  kind: GuardKind
  before: number
  after: number
  daysGuarded: number | null
  verdict: Verdict
}

const DAY = 86_400_000
const days = (from: string, to: string) => Math.floor((Date.parse(to) - Date.parse(from)) / DAY)

/**
 * A sighting on the day the guard shipped counts as "before": the guard was
 * the answer to it. Sightings after that day are leaks.
 */
export function measure(c: FailureClass, today: string): Effectiveness {
  const base = { id: c.id, kind: c.guard.kind }
  if (c.guard.kind === 'pending' || !c.guardedOn) {
    return { ...base, before: c.seen.length, after: 0, daysGuarded: null, verdict: 'pending' }
  }
  const leaks = c.seen.filter((d) => d > c.guardedOn!)
  const lastLeak = leaks[leaks.length - 1]
  const answered = !lastLeak || (c.revised ?? []).some((r) => r >= lastLeak)
  let verdict: Verdict = 'holding'
  if (leaks.length) verdict = c.guard.kind === 'rule' ? 'rule-leaked' : answered ? 'revised' : 'leaked'
  return {
    ...base,
    before: c.seen.length - leaks.length,
    after: leaks.length,
    daysGuarded: days(c.guardedOn, today),
    verdict,
  }
}

/** One line per class plus a total, for the weekly retro's report. */
export function report(classes: FailureClass[], today: string): string {
  const rows = classes.map((c) => measure(c, today))
  const count = (v: Verdict) => rows.filter((r) => r.verdict === v).length
  const lines = rows.map(
    (r) =>
      `${r.id.padEnd(18)} ${r.kind.padEnd(7)} before ${r.before}  after ${r.after}  ` +
      `${r.daysGuarded === null ? '      ' : `${String(r.daysGuarded).padStart(3)}d  `}${r.verdict}`,
  )
  lines.push(
    `Guards: ${count('holding')} holding, ${count('revised')} revised after a leak, ` +
      `${count('leaked')} leaked, ${count('rule-leaked')} written rules leaked, ${count('pending')} pending.`,
  )
  return lines.join('\n')
}
