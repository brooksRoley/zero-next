import { describe, it, expect, vi } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

// The BballTactics write routes are open to any origin. Each must rate-limit by
// IP before touching Neon, and run/start must reject an id it would not store.

const insert = vi.fn(async () => [])
vi.mock('src/lib/db', () => ({ sql: Object.assign((..._a: unknown[]) => insert(), {}) }))

import { isValidPlayerId, startLimiter, matchLimiter } from 'src/lib/bballLimits'
import start from 'src/pages/api/bball/run/start'

function call(req: any) {
  const out: { status: number; body: any } = { status: 0, body: null }
  const res: any = {
    setHeader() {},
    status(c: number) { out.status = c; return res },
    json(b: any) { out.body = b; return res },
    end() { return res },
  }
  return start({ method: 'POST', headers: {}, body: {}, socket: { remoteAddress: '9.9.9.9' }, ...req }, res).then(() => out)
}

describe('isValidPlayerId', () => {
  it('accepts the two shapes the client makes', () => {
    expect(isValidPlayerId('123e4567-e89b-42d3-a456-426614174000')).toBe(true)
    expect(isValidPlayerId('p-1766764800000-482113')).toBe(true)
  })
  it('rejects non-strings, empty, long and odd characters', () => {
    for (const v of [undefined, null, 5, {}, [], '', 'x'.repeat(65), "a'b", 'a b', '<script>', 'a\nb']) {
      expect(isValidPlayerId(v)).toBe(false)
    }
  })
})

describe('POST /api/bball/run/start', () => {
  it('400s a bad id without writing', async () => {
    insert.mockClear()
    const r = await call({ body: { player_id: 'x'.repeat(5000) } })
    expect(r.status).toBe(400)
    expect(insert).not.toHaveBeenCalled()
  })
  it('creates a run for a good id', async () => {
    const r = await call({ body: { player_id: 'p-1-2' }, socket: { remoteAddress: '1.1.1.1' } })
    expect(r.status).toBe(200)
    expect(r.body.health).toBe(100)
  })
  it('429s once the per-IP budget is spent, then stops writing', async () => {
    insert.mockClear()
    const ip = { socket: { remoteAddress: '2.2.2.2' }, body: { player_id: 'p-1-2' } }
    let last = 0
    for (let i = 0; i < 25; i++) last = (await call(ip)).status
    expect(last).toBe(429)
    expect(insert).toHaveBeenCalledTimes(20)
  })
})

describe('limits are sized for real play', () => {
  it('a full 10-round run fits the match budget', () => {
    expect(startLimiter.isRateLimited('t')).toBe(false)
    for (let i = 0; i < 20; i++) expect(matchLimiter.isRateLimited('fit')).toBe(false) // 10 rounds x submit+resolve
  })
})

describe('guard: every bball POST route is limited', () => {
  const root = join(process.cwd(), 'src/pages/api/bball')
  const files: string[] = []
  const walk = (d: string) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      if (e.isDirectory()) walk(join(d, e.name))
      else if (/\.ts$/.test(e.name)) files.push(join(d, e.name))
    }
  }
  walk(root)
  // setup and admin routes are key-gated, roster is a read.
  const open = files.filter((f) => {
    const src = readFileSync(f, 'utf8')
    return src.includes('applyBballCors') && src.includes('req.method !== "POST"') && !src.includes('x-admin-key')
  })
  it('finds the three public write routes', () => {
    expect(open.map((f) => f.split('/bball/')[1]).sort()).toEqual(['match/resolve.ts', 'match/submit-and-fetch.ts', 'run/start.ts'])
  })
  it.each(open)('%s calls overLimit before any sql', (f) => {
    const src = readFileSync(f, 'utf8')
    const lim = src.indexOf('overLimit(')
    expect(lim).toBeGreaterThan(-1)
    const handler = src.indexOf('export default async function handler')
    const firstDb = src.slice(handler).search(/sql`|await sql/)
    expect(lim).toBeGreaterThan(handler)
    expect(lim - handler).toBeLessThan(firstDb === -1 ? Infinity : firstDb)
  })
})
