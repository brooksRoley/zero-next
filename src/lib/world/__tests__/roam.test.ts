import { describe, expect, it } from 'vitest'
import type { RouteKey } from 'src/lib/routes'
import type { Pt } from 'src/lib/world/iso'
import { advance, LANTERNS, platformAt, roamFrom, roamGraph, roamPoint, steer, type Roamer } from 'src/lib/world/roam'

const g = roamGraph()
const DIRS: Pt[] = [-1, 0, 1].flatMap((x) => [-1, 0, 1].map((y) => ({ x, y }))).filter((d) => d.x || d.y)

/** Hold these arrows until a platform is reached or there is nowhere to go. */
function hold(from: Roamer, dir: Pt) {
  let r = steer(g, from, dir)
  for (let i = 0; i < 2000; i++) {
    const { roamer, moved, arrived } = advance(g, r, dir, 0.15)
    r = roamer
    if (arrived || !moved) return { roamer: r, arrived }
  }
  throw new Error('walked for ever')
}

describe('walking with the arrow keys', () => {
  // The game can only be won if every lantern can be reached by steering.
  it('reaches every platform from home, using nothing but the arrows', () => {
    const seen = new Set<RouteKey>(['home'])
    const id = (r: Roamer) => `${r.at}>${r.to}@${r.along.toFixed(1)}`
    const tried = new Set<string>()
    const queue: Roamer[] = [roamFrom(g, 'home')]
    while (queue.length && tried.size < 5000) {
      const r = queue.shift() as Roamer
      if (tried.has(id(r))) continue
      tried.add(id(r))
      for (const d of DIRS) {
        const { roamer, arrived } = hold(r, d)
        if (arrived) seen.add(arrived)
        queue.push(roamer)
      }
    }
    expect(LANTERNS.filter((k) => !seen.has(k))).toEqual([])
  })

  it('one held arrow follows a winding path, and goes where the map says', () => {
    const from = (dir: Pt) => hold(roamFrom(g, 'home'), dir).arrived
    // The viaduct to the tower turns four times.
    expect(from({ x: 1, y: 0 })).toBe('resume')
    expect(from({ x: 0, y: -1 })).toBe('theater')
    expect(from({ x: 0, y: 1 })).toBe('nba')
    expect(from({ x: -1, y: 0 })).toBe('basketballPlatform')
  })

  it('turns round partway when the arrow is reversed', () => {
    const dir = { x: 1, y: 0 }
    const out = advance(g, steer(g, roamFrom(g, 'home'), dir), dir, 1.2).roamer
    const back = steer(g, out, { x: -1, y: 0 })
    expect(back).toMatchObject({ at: out.to, to: out.at })
    const [a, b] = [roamPoint(g, out), roamPoint(g, back)]
    expect(a.x).toBeCloseTo(b.x)
    expect(a.y).toBeCloseTo(b.y)
  })

  it('changing your mind just outside home takes you the new way', () => {
    const right = { x: 1, y: 0 }
    const out = advance(g, steer(g, roamFrom(g, 'home'), right), right, 0.5).roamer
    // Back over home first, then on without letting go.
    let { roamer, arrived } = hold(out, { x: 0, y: -1 })
    expect(arrived).toBe('home')
    for (arrived = null; !arrived; ) ({ roamer, arrived } = advance(g, roamer, { x: 0, y: -1 }, 0.15))
    expect(arrived).toBe('theater')
  })

  it('stands still when no way agrees, and knows what is underfoot', () => {
    const start = roamFrom(g, 'home')
    expect(platformAt(g, start)).toBe('home')
    expect(advance(g, start, { x: 0, y: 0 }, 0)).toMatchObject({ moved: false, arrived: null })
  })

  it('keeps the hidden path shut until it is found', () => {
    expect(g.tops.has('luminousFlow')).toBe(false)
    expect(roamGraph(['luminousFlow']).tops.has('luminousFlow')).toBe(true)
    expect(LANTERNS).not.toContain('luminousFlow')
  })
})
