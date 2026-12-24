import { describe, it, expect, vi, beforeEach } from 'vitest'
import { sanitizeDailyChallenge, DAILY_HISTORY_MAX_DAYS } from 'src/lib/playerFields'

// What /api/pente/daily and /api/pente/join accept from the browser. The daily
// route used to upsert any JSON under any id, and join could be won twice.

const ID = '123e4567-e89b-42d3-a456-426614174000'

const calls: { table?: string; op?: string; payload?: any; filters: [string, unknown][] } = { filters: [] }
let result: { data: any; error: any } = { data: null, error: null }

function chain() {
  const q: any = {}
  for (const m of ['select', 'update', 'upsert', 'eq']) {
    q[m] = (...args: any[]) => {
      if (m === 'update' || m === 'upsert') {
        calls.op = m
        calls.payload = args[0]
      }
      if (m === 'eq') calls.filters.push([args[0], args[1]])
      return q
    }
  }
  q.single = async () => result
  return q
}

vi.mock('src/lib/supabase', () => ({
  supabase: { from: (t: string) => ((calls.table = t), chain()) },
}))

import daily from 'src/pages/api/pente/daily'
import join from 'src/pages/api/pente/join'

function call(handler: any, req: any) {
  const out: { status: number; body: any } = { status: 0, body: null }
  const res: any = {
    status(c: number) {
      out.status = c
      return res
    },
    json(b: any) {
      out.body = b
      return res
    },
  }
  return handler({ headers: {}, socket: { remoteAddress: `ip-${Math.random()}` }, query: {}, ...req }, res).then(() => out)
}

beforeEach(() => {
  calls.filters = []
  calls.op = calls.payload = calls.table = undefined
  result = { data: null, error: null }
})

describe('sanitizeDailyChallenge', () => {
  it('rebuilds the known shape and drops everything else', () => {
    const out = sanitizeDailyChallenge({ streak: 3, isAdmin: true, blob: 'x'.repeat(1e6), history: { '2026-12-01': { puzzleId: 'p1', evil: 1 } } })!
    expect(Object.keys(out).sort()).toEqual(['bestStreak', 'history', 'lastCompletedDate', 'streak', 'totalCompleted'])
    expect(out.streak).toBe(3)
    expect((out.history as any)['2026-12-01']).toMatchObject({ puzzleId: 'p1', attempts: 0, usedHint: false })
    expect((out.history as any)['2026-12-01'].evil).toBeUndefined()
    expect(JSON.stringify(out).length).toBeLessThan(500)
  })

  it('clamps counts, drops non-date history keys and caps the history length', () => {
    const history: Record<string, unknown> = { 'not-a-date': {}, '__proto__': {} }
    const start = Date.UTC(2020, 0, 1)
    for (let i = 0; i < 1000; i++) history[new Date(start + i * 864e5).toISOString().slice(0, 10)] = { attempts: 1e9 }
    const out = sanitizeDailyChallenge({ streak: 1e12, totalCompleted: -4, history })!
    expect(out.streak).toBe(100_000)
    expect(out.totalCompleted).toBe(0)
    const keys = Object.keys(out.history as object)
    expect(keys).toHaveLength(DAILY_HISTORY_MAX_DAYS)
    expect(keys.every((k) => /^\d{4}-\d{2}-\d{2}$/.test(k))).toBe(true)
    expect((out.history as any)[keys[0]].attempts).toBe(1000)
  })

  it('rejects non-objects', () => {
    for (const v of [null, undefined, 'x', 5, [1]]) expect(sanitizeDailyChallenge(v)).toBeNull()
  })
})

describe('/api/pente/daily', () => {
  it('refuses ids that are not UUIDs, on read and write', async () => {
    expect((await call(daily, { method: 'GET', query: { id: 'anything' } })).status).toBe(400)
    expect((await call(daily, { method: 'POST', body: { id: 'x', daily: {} } })).status).toBe(400)
    expect(calls.table).toBeUndefined()
  })

  it('writes only the sanitized object', async () => {
    result = { data: { daily_challenge: {} }, error: null }
    const r = await call(daily, { method: 'POST', body: { id: ID, daily: { streak: 2, junk: 'x'.repeat(5e5) } } })
    expect(r.status).toBe(200)
    expect(calls.payload.id).toBe(ID)
    expect(JSON.stringify(calls.payload.daily_challenge)).not.toContain('junk')
  })

  it('does not echo database error text', async () => {
    result = { data: null, error: { code: 'XX000', message: 'secret internal detail' } }
    const r = await call(daily, { method: 'POST', body: { id: ID, daily: { streak: 1 } } })
    expect(r.status).toBe(500)
    expect(JSON.stringify(r.body)).not.toContain('secret')
  })

  it('rate-limits one IP', async () => {
    const req = { method: 'GET', query: { id: 'bad' }, socket: { remoteAddress: 'one-ip' } }
    let last = 0
    for (let i = 0; i < 241; i++) last = (await call(daily, req)).status
    expect(last).toBe(429)
  })
})

describe('/api/pente/join', () => {
  it('only updates a game that is still waiting, so a second joiner loses', async () => {
    // The first single() is the read of the game; the second is the update, which matches no row.
    const original = { data: null, error: { code: 'PGRST116', message: 'no rows' } }
    let n = 0
    const g = { id: 'g1', status: 'waiting', player_black_id: 'other' }
    const mod = await import('src/lib/supabase')
    const from = (mod.supabase as any).from
    ;(mod.supabase as any).from = (t: string) => {
      const q = from(t)
      q.single = async () => (++n === 1 ? { data: g, error: null } : original)
      return q
    }
    const r = await call(join, { method: 'POST', body: { gameId: 'g1', playerId: ID, playerName: 'Ada' } })
    ;(mod.supabase as any).from = from
    expect(r.status).toBe(409)
    expect(calls.filters).toContainEqual(['status', 'waiting'])
  })

  it('refuses a non-UUID player id', async () => {
    expect((await call(join, { method: 'POST', body: { gameId: 'g1', playerId: 'nope' } })).status).toBe(400)
  })
})
