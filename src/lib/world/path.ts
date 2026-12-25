import type { RouteKey } from 'src/lib/routes'
import type { Prism, Vec3 } from 'src/lib/world/iso'
import { LINKS, ledges, platform, type Link } from 'src/lib/world/level'

// The ways between platforms: what they are built from, and how to walk them.

export const PATH_WIDTH = 0.9
const DECK = 0.28
const STEP_RISE = 0.2

export type PathPiece = Prism & { part: 'deck' | 'step' | 'pier' | 'cap' }

/** Decks, thin steps, and piers with stepped caps that make the arches, for one link. */
export function linkPieces({ points }: Link): PathPiece[] {
  const half = PATH_WIDTH / 2
  const out: PathPiece[] = []
  points.forEach((p, i) => {
    if (i === 0) return
    const q = points[i - 1]
    const axis = p.x !== q.x ? 'x' : 'y'
    const dir = Math.sign(p[axis] - q[axis])
    // Landings sit on every middle point; runs go between them.
    const start = q[axis] + (i > 1 ? half * dir : 0)
    const isLast = i === points.length - 1
    const end = p[axis] - (isLast ? 0 : half * dir)
    const run = Math.abs(end - start)
    const box = (from: number, to: number, z: number, h: number, part: PathPiece['part'], inset = 0): PathPiece => {
      const lo = Math.min(from, to)
      const len = Math.abs(to - from)
      const wide = PATH_WIDTH - inset * 2
      return axis === 'x'
        ? { x: lo, y: p.y - half + inset, z, w: len, d: wide, h, part }
        : { x: p.x - half + inset, y: lo, z, w: wide, d: len, h, part }
    }
    if (Math.abs(p.z - q.z) < 1e-6) {
      out.push(box(start, end, p.z - DECK, DECK, 'deck'))
      // A long flat run stands on piers: an arch between each pair.
      const bays = run > 3 ? Math.round(run / 2.2) : 0
      for (let k = 1; k < bays; k++) {
        const c = start + ((end - start) * k) / bays
        out.push(box(c - 0.5, c + 0.5, p.z - DECK - 0.22, 0.22, 'cap'))
        out.push(box(c - 0.34, c + 0.34, p.z - DECK - 0.44, 0.22, 'cap', 0.1))
        out.push(box(c - 0.2, c + 0.2, p.z - DECK - 2.1, 1.66, 'pier', 0.2))
      }
    } else {
      const n = Math.max(1, Math.round(Math.abs(p.z - q.z) / STEP_RISE))
      for (let k = 0; k < n; k++) {
        const z = q.z + ((p.z - q.z) * (k + 0.5)) / n
        out.push(box(start + ((end - start) * k) / n, start + ((end - start) * (k + 1)) / n, z - DECK - 0.12, DECK + 0.12, 'step'))
      }
    }
    if (!isLast) {
      out.push({ x: p.x - half, y: p.y - half, z: p.z - DECK, w: PATH_WIDTH, d: PATH_WIDTH, h: DECK, part: 'deck' })
      out.push({ x: p.x - 0.3, y: p.y - 0.3, z: p.z - DECK - 0.25, w: 0.6, d: 0.6, h: 0.25, part: 'cap' })
      out.push({ x: p.x - 0.18, y: p.y - 0.18, z: p.z - DECK - 1.25, w: 0.36, d: 0.36, h: 1, part: 'pier' })
    }
  })
  return out
}

/** The platforms to pass through, ends included. Null when a hidden platform is still in the way. */
export function routeBetween(from: RouteKey, to: RouteKey, found: readonly RouteKey[] = []): RouteKey[] | null {
  const open = (l: Link) => !l.hidden || [l.a, l.b].every((k) => !platform(k).hidden || found.includes(k))
  const cameFrom = new Map<RouteKey, RouteKey | null>([[from, null]])
  const queue: RouteKey[] = [from]
  for (let key = queue.shift(); key; key = queue.shift()) {
    if (key === to) {
      const keys: RouteKey[] = []
      for (let k: RouteKey | null = to; k; k = cameFrom.get(k) ?? null) keys.unshift(k)
      return keys
    }
    for (const l of LINKS) {
      const next = l.a === key ? l.b : l.b === key ? l.a : null
      if (!next || cameFrom.has(next) || !open(l)) continue
      cameFrom.set(next, key)
      queue.push(next)
    }
  }
  return null
}

/** Which ledge a link's end rests on. */
export function ledgeAt(key: RouteKey, p: Vec3): number {
  return ledges(platform(key)).findIndex(
    (l) => Math.abs(l.stand.z - p.z) < 1e-6 && p.x >= l.x - 1e-6 && p.x <= l.x + l.w + 1e-6 && p.y >= l.y - 1e-6 && p.y <= l.y + l.d + 1e-6,
  )
}

/** Every point the character passes through, from one platform's top ledge to another's. */
export function walkBetween(from: RouteKey, to: RouteKey, found: readonly RouteKey[] = []): Vec3[] {
  const stands = (key: RouteKey) => ledges(platform(key)).map((l) => l.stand)
  const keys = routeBetween(from, to, found)
  if (!keys) return [stands(from)[0], stands(to)[0]]
  const walk: Vec3[] = [stands(from)[0]]
  let ledge = 0
  const along = (key: RouteKey, target: number) => {
    const s = stands(key)
    while (ledge !== target) {
      ledge += Math.sign(target - ledge)
      walk.push(s[ledge])
    }
  }
  for (let i = 1; i < keys.length; i++) {
    const [a, b] = [keys[i - 1], keys[i]]
    const l = LINKS.find((c) => (c.a === a && c.b === b) || (c.a === b && c.b === a)) as Link
    const points = l.a === a ? l.points : [...l.points].reverse()
    along(a, ledgeAt(a, points[0]))
    walk.push(...points)
    ledge = ledgeAt(b, points[points.length - 1])
    walk.push(stands(b)[ledge])
  }
  along(to, 0)
  return walk
}

/** The point a share `t` (0 to 1) of the way along a walk, by distance. */
export function pointAlong(walk: readonly Vec3[], t: number): Vec3 {
  if (t >= 1) return walk[walk.length - 1]
  const legs = walk.slice(1).map((p, i) => Math.hypot(p.x - walk[i].x, p.y - walk[i].y, p.z - walk[i].z))
  let left = legs.reduce((a, b) => a + b, 0) * Math.max(0, t)
  for (let i = 0; i < legs.length; i++) {
    if (left <= legs[i] && legs[i] > 0) {
      const [a, b, k] = [walk[i], walk[i + 1], left / legs[i]]
      return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k }
    }
    left -= legs[i]
  }
  return walk[walk.length - 1]
}
