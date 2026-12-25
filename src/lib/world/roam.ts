import type { RouteKey } from 'src/lib/routes'
import { project, type Pt, type Vec3 } from 'src/lib/world/iso'
import { LINKS, ledges, PLATFORMS } from 'src/lib/world/level'
import { ledgeAt } from 'src/lib/world/path'

// Walking the level with the arrow keys. Pure: the canvas says how far to go,
// this says where that leads. The character stays on the paths, so nobody can
// fall off, and holding one key follows a path round its corners: a visitor
// steers at the junctions, not on every bend.

/** `ledge`: somewhere to stand on a platform, not just the end of a path. */
type Node = { p: Vec3; key: RouteKey | null; ledge: boolean; ways: number[] }
export type Graph = { nodes: Node[]; tops: Map<RouteKey, number> }

/** On a node (`to` null), or `along` grid units down the way from `at` to `to`. */
export type Roamer = { at: number; to: number | null; along: number; prev: number | null }

const graphs = new Map<string, Graph>()

/** Everywhere the character can walk, with the hidden paths that have been found. */
export function roamGraph(found: readonly RouteKey[] = []): Graph {
  const open = PLATFORMS.filter((p) => !p.hidden || found.includes(p.key))
  const id = open.length === PLATFORMS.length ? 'all' : open.map((p) => p.key).join()
  const known = graphs.get(id)
  if (known) return known
  const nodes: Node[] = []
  const tops = new Map<RouteKey, number>()
  const first = new Map<RouteKey, number>()
  const add = (p: Vec3, key: RouteKey | null, ledge = false) => nodes.push({ p, key, ledge, ways: [] }) - 1
  const join = (a: number, b: number) => {
    nodes[a].ways.push(b)
    nodes[b].ways.push(a)
  }
  for (const p of open) {
    ledges(p).forEach((l, i) => {
      const n = add(l.stand, p.key, true)
      if (i === 0) {
        tops.set(p.key, n)
        first.set(p.key, n)
      } else join(n - 1, n)
    })
  }
  for (const { a, b, points } of LINKS) {
    const [from, to] = [first.get(a), first.get(b)]
    if (from === undefined || to === undefined) continue
    let last = from + ledgeAt(a, points[0])
    points.forEach((p, i) => {
      const n = add(p, i === 0 ? a : i === points.length - 1 ? b : null)
      join(last, n)
      last = n
    })
    join(last, to + ledgeAt(b, points[points.length - 1]))
  }
  const graph = { nodes, tops }
  graphs.set(id, graph)
  return graph
}

export const roamFrom = (g: Graph, key: RouteKey): Roamer => ({ at: g.tops.get(key) ?? 0, to: null, along: 0, prev: null })

const lengthOf = (g: Graph, a: number, b: number) => {
  const [p, q] = [g.nodes[a].p, g.nodes[b].p]
  return Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z)
}

/** How well a way agrees with the arrows held, on screen: 1 is dead on, -1 is backwards. */
function agrees(g: Graph, a: number, b: number, dir: Pt): number {
  const [p, q] = [project(g.nodes[a].p), project(g.nodes[b].p)]
  const [x, y] = [q.x - p.x, q.y - p.y]
  return (x * dir.x + y * dir.y) / ((Math.hypot(x, y) || 1) * (Math.hypot(dir.x, dir.y) || 1))
}

/** The arrows changed. Partway along, that can turn the character round; at a stop, any way is open again. */
export function steer(g: Graph, r: Roamer, dir: Pt): Roamer {
  if (r.to === null) return { ...r, prev: null }
  if (agrees(g, r.at, r.to, dir) >= 0) return r
  return { at: r.to, to: r.at, along: lengthOf(g, r.at, r.to) - r.along, prev: null }
}

/**
 * Walks up to `distance`. Stops early on stepping from a path onto a platform, so
 * each arrival is a moment of its own, and where no way agrees with the arrows.
 */
export function advance(g: Graph, r: Roamer, dir: Pt, distance: number): { roamer: Roamer; moved: boolean; arrived: RouteKey | null } {
  let now = r
  let left = distance
  let moved = false
  while (left > 0) {
    if (now.to === null) {
      const { ways } = g.nodes[now.at]
      const onward = ways.filter((w) => w !== now.prev)
      // A bend, not a choice: follow it.
      const bend = now.prev !== null && onward.length === 1
      const [best] = onward.map((w) => ({ w, fit: agrees(g, now.at, w, dir) })).sort((a, b) => b.fit - a.fit)
      if (!best || (!bend && best.fit < 0.15)) return { roamer: now, moved, arrived: null }
      now = { at: now.at, to: best.w, along: 0, prev: now.prev }
    }
    const to = now.to as number
    const room = lengthOf(g, now.at, to) - now.along
    moved = true
    if (left < room) return { roamer: { ...now, along: now.along + left }, moved, arrived: null }
    left -= room
    now = { at: to, to: null, along: 0, prev: now.at }
    const { ledge, key } = g.nodes[to]
    if (ledge && !g.nodes[now.prev as number].ledge) return { roamer: now, moved, arrived: key }
  }
  return { roamer: now, moved, arrived: null }
}

export function roamPoint(g: Graph, { at, to, along }: Roamer): Vec3 {
  const p = g.nodes[at].p
  if (to === null) return p
  const q = g.nodes[to].p
  const t = along / (lengthOf(g, at, to) || 1)
  return { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t, z: p.z + (q.z - p.z) * t }
}

/** The platform underfoot, or null out on a path. */
export function platformAt(g: Graph, { at, to }: Roamer): RouteKey | null {
  const { key } = g.nodes[at]
  return to === null || g.nodes[to].key === key ? key : null
}

/** The lanterns to light: one on every platform that isn't a secret. */
export const LANTERNS: readonly RouteKey[] = PLATFORMS.filter((p) => !p.hidden).map((p) => p.key)
