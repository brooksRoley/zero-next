import { describe, expect, it } from 'vitest'
import { INTERNAL_ROUTE_KEYS, type RouteKey } from 'src/lib/routes'
import { CHAPTER_OF } from 'src/lib/world/chapters'
import { intersects, isBehind, overlapOnScreen, paintOrder } from 'src/lib/world/iso'
import { isHidden, ledges, LINKS, platform, PLATFORMS, standingPoint, walkPoint } from 'src/lib/world/level'
import { ledgeAt, linkPieces, pointAlong, routeBetween, walkBetween } from 'src/lib/world/path'
import { solids } from 'src/lib/world/scenery'

const name = (owner: RouteKey[]) => owner.join('-')

describe('the level', () => {
  it('has exactly one platform for every internal route', () => {
    // A new route needs a row in SPECS (level.ts), a chapter, and a path in LINKS.
    expect(PLATFORMS.map((p) => p.key).sort()).toEqual([...INTERNAL_ROUTE_KEYS].sort())
    for (const p of PLATFORMS) expect(CHAPTER_OF[p.key], p.key).toBe(p.chapter)
  })

  it('hides Luminous Flow and nothing else', () => {
    expect(PLATFORMS.filter((p) => p.hidden).map((p) => p.key)).toEqual(['luminousFlow'])
    expect([isHidden('luminousFlow'), isHidden('home'), isHidden('nonsense')]).toEqual([true, false, false])
  })

  it('makes the resume the tallest and the theater the largest that floats', () => {
    const floating = PLATFORMS.filter((p) => p.kind === 'floating')
    expect(Math.max(...PLATFORMS.map((p) => p.h))).toBe(platform('resume').h)
    expect(Math.max(...floating.map((p) => p.w * p.d))).toBe(platform('theater').w * platform('theater').d)
  })

  it('lets no two boxes share space: platforms, landmarks, roots and paths alike', () => {
    const all = solids()
    const clashes: string[] = []
    all.forEach((a, i) => all.slice(i + 1).forEach((b) => {
      if (intersects(a, b)) clashes.push(`${name(a.owner)} × ${name(b.owner)}`)
    }))
    expect(clashes).toEqual([])
    expect(() => paintOrder(all)).not.toThrow()
  })

  it('keeps every landmark on its own platform', () => {
    for (const s of solids()) {
      if (s.owner.length !== 1) continue
      const p = platform(s.owner[0])
      expect(s.x >= p.x - 1e-6 && s.y >= p.y - 1e-6 && s.x + s.w <= p.x + p.w + 1e-6 && s.y + s.d <= p.y + p.d + 1e-6, name(s.owner)).toBe(true)
    }
  })
})

describe('ledges', () => {
  it('each step down, nearer the viewer, and join the one before', () => {
    for (const p of PLATFORMS) {
      const all = ledges(p)
      expect(all, p.key).toHaveLength(p.floors)
      all.slice(1).forEach((l, i) => {
        const above = all[i]
        expect(l.stand.z, p.key).toBeLessThan(above.stand.z)
        expect(l.stand.x + l.stand.y, p.key).toBeGreaterThan(above.stand.x + above.stand.y)
        const touches = Math.abs(above.x + above.w - l.x) < 1e-6 || Math.abs(above.y + above.d - l.y) < 1e-6
        expect(touches, p.key).toBe(true)
      })
    }
  })

  it('stand the character on the surface, with nothing in front of it', () => {
    for (const p of PLATFORMS) {
      ledges(p).forEach(({ stand }, i) => {
        expect(ledgeAt(p.key, stand), `${p.key} ${i}`).toBe(i)
        const body = { x: stand.x - 0.25, y: stand.y - 0.25, z: stand.z, w: 0.5, d: 0.5, h: 1.35 }
        const blocking = solids().filter((s) => overlapOnScreen(s, body) && !isBehind(s, body))
        expect(blocking.map((s) => name(s.owner)), `${p.key} ledge ${i}`).toEqual([])
      })
    }
  })

  it('walks down them with scroll, without jumps, ending where the floors do', () => {
    for (const p of PLATFORMS) {
      expect(walkPoint(p, 0)).toEqual(standingPoint(p, 0))
      expect(walkPoint(p, 1)).toEqual(standingPoint(p, 1))
      let last = walkPoint(p, 0)
      for (let i = 1; i <= 2000; i++) {
        const next = walkPoint(p, i / 2000)
        expect(Math.hypot(next.x - last.x, next.y - last.y, next.z - last.z)).toBeLessThan(0.06)
        last = next
      }
    }
    expect(standingPoint(platform('home'), 7)).toEqual(standingPoint(platform('home'), 1))
  })
})

describe('paths', () => {
  it('start and end on a ledge, and climb no steeper than a stair', () => {
    for (const { a, b, points } of LINKS) {
      expect(ledgeAt(a, points[0]), `${a} to ${b} start`).toBeGreaterThanOrEqual(0)
      expect(ledgeAt(b, points[points.length - 1]), `${a} to ${b} end`).toBeGreaterThanOrEqual(0)
      points.slice(1).forEach((p, i) => {
        const q = points[i]
        const run = Math.abs(p.x - q.x) + Math.abs(p.y - q.y)
        expect(p.x === q.x || p.y === q.y, `${a} to ${b} turns square`).toBe(true)
        expect(Math.abs(p.z - q.z), `${a} to ${b} slope`).toBeLessThanOrEqual(run)
      })
    }
  })

  it('have something underfoot all the way', () => {
    for (const l of LINKS) {
      const ground = linkPieces(l).filter((p) => p.part === 'deck' || p.part === 'step')
      for (let t = 0.001; t < 1; t += 0.01) {
        const p = pointAlong(l.points, t)
        const under = ground.some((g) => p.x >= g.x - 1e-6 && p.x <= g.x + g.w + 1e-6 && p.y >= g.y - 1e-6 && p.y <= g.y + g.d + 1e-6 && Math.abs(g.z + g.h - p.z) < 0.6)
        expect(under, `${l.a} to ${l.b} at ${t.toFixed(2)}`).toBe(true)
      }
    }
  })

  it('reach every platform from home, and the hidden one only once found', () => {
    for (const key of INTERNAL_ROUTE_KEYS) {
      if (isHidden(key)) expect(routeBetween('home', key)).toBeNull()
      expect(routeBetween('home', key, ['luminousFlow'])?.at(-1), key).toBe(key)
    }
  })

  it('take the shortest way, and walk it from top ledge to top ledge', () => {
    expect(routeBetween('home', 'intake')).toEqual(['home', 'resume', 'intake'])
    expect(routeBetween('home', 'home')).toEqual(['home'])
    const walk = walkBetween('intake', 'theater')
    expect(walk[0]).toEqual(standingPoint(platform('intake')))
    expect(walk.at(-1)).toEqual(standingPoint(platform('theater')))
    expect(pointAlong(walk, 0)).toEqual(walk[0])
    expect(pointAlong(walk, 1)).toEqual(walk.at(-1))
    // With no way there yet, straight across.
    expect(walkBetween('home', 'luminousFlow')).toHaveLength(2)
  })
})
