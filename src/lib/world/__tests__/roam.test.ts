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

  // The game can only be won if every lantern can be reached by steering.
  // Two keys at once is a trick, not a control: everything must work one arrow at a time.
  const SINGLE = DIRS.filter((d) => !d.x || !d.y)
  const walk = (r: Roamer, dir: Pt) => {
    let now = steer(g, r, dir)
    for (let i = 0; i < 2000; i++) {
      const { roamer, moved, arrived } = advance(g, now, dir, 0.15)
      now = roamer
      if (arrived || !moved) return { roamer: now, arrived }
    }
    throw new Error('walked for ever')
  }
  const reach = (from: RouteKey) => {
    const seen = new Set<RouteKey>([from])
    const tried = new Set<string>()
    const queue: Roamer[] = [roamFrom(g, from)]
    while (queue.length) {
      const r = queue.shift() as Roamer
      const id = `${r.at}>${r.to}<${r.prev}@${r.along.toFixed(1)}|${r.last?.x},${r.last?.y}`
      if (tried.has(id)) continue
      tried.add(id)
      for (const d of SINGLE) {
        const { roamer, arrived } = walk(r, d)
        if (arrived) seen.add(arrived)
        queue.push(roamer)
      }
    }
    return seen
  }

  it.each(['home', 'resume', 'pente', 'barrel', 'guestbook'] as RouteKey[])('from %s, single arrows reach every platform', (from) => {
    const seen = reach(from)
    expect(LANTERNS.filter((k) => !seen.has(k))).toEqual([])
  })

  it('the opposite arrow goes back the way you came', () => {
    const wrong: string[] = []
    for (const from of LANTERNS) {
      for (const d of SINGLE) {
        const out = walk(roamFrom(g, from), d)
        if (!out.arrived || out.arrived === from) continue
        const back = walk(out.roamer, { x: -d.x, y: -d.y })
        if (back.arrived !== from) wrong.push(`${from} ${d.x},${d.y} ${out.arrived} -> ${back.arrived}`)
      }
    }
    expect(wrong).toEqual([])
  })

  it('a new arrow on the edge of a platform steps on and goes the new way', () => {
    let r = steer(g, roamFrom(g, 'home'), { x: 0, y: -1 })
    while (platformAt(g, r) !== 'theater') r = advance(g, r, { x: 0, y: -1 }, 0.15).roamer
    let now = steer(g, r, { x: -1, y: 0 })
    const names: (RouteKey | null)[] = []
    for (let i = 0; i < 400; i++) {
      const { roamer, arrived } = advance(g, now, { x: -1, y: 0 }, 0.15)
      now = roamer
      if (arrived) names.push(arrived)
      if (names.length === 2) break
    }
    expect(names).toEqual(['theater', 'pente'])
  })

  it.each([[], ['luminousFlow']] as RouteKey[][])('every neighbour is one arrow away (found: %s)', (...found) => {
    const all = roamGraph(found)
    for (const key of all.tops.keys()) {
      const exits = all.exits.get(key) ?? []
      expect(exits.length, key).toBeLessThanOrEqual(4)
      const goes = SINGLE.map((d) => advance(all, steer(all, roamFrom(all, key), d), d, 200).arrived)
      expect(new Set(goes.filter((k) => k && k !== key)).size, `${key}: ${goes}`).toBe(exits.length)
    }
  })

  it('opening the hidden path moves nobody', () => {
    expect(roamGraph(['luminousFlow']).nodes.map((n) => n.p)).toEqual(g.nodes.map((n) => n.p))
  })
})
