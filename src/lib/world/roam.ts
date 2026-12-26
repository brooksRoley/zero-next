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
/** A way off a platform: the ledge it leaves from, and the first step of the path. */
type Exit = { ledge: number; out: number }
export type Graph = { exits: Map<RouteKey, Exit[]>; arrows: Map<RouteKey, (Exit | undefined)[]>; nodes: Node[]; tops: Map<RouteKey, number> }

/** On a node (`to` null), or `along` grid units down the way from `at` to `to`. `last`: the arrows last
 * held. `choose`: they changed on a platform, so its next ledge is a fresh choice. `goal`: the exit being walked to. */
export type Roamer = { at: number; to: number | null; along: number; prev: number | null; last?: Pt; choose?: boolean; goal?: Exit }

/** The lanterns to light: one on every platform that isn't a secret. */
export const LANTERNS: readonly RouteKey[] = PLATFORMS.filter((p) => !p.hidden).map((p) => p.key)

const graphs = new Map<string, Graph>()

/**
 * Everywhere the character can walk, with the hidden paths that have been found.
 * A shut path keeps its nodes and loses its joins, so finding one renumbers
 * nothing under a character already standing somewhere.
 */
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
  for (const p of PLATFORMS) {
    ledges(p).forEach((l, i) => {
      const n = add(l.stand, p.key, true)
      if (i === 0) {
        if (open.includes(p)) tops.set(p.key, n)
        first.set(p.key, n)
      } else join(n - 1, n)
    })
  }
  for (const { a, b, points } of LINKS) {
    const [from, to] = [first.get(a), first.get(b)]
    if (from === undefined || to === undefined) continue
    const shut = !tops.has(a) || !tops.has(b)
    let last = from + ledgeAt(a, points[0])
    points.forEach((p, i) => {
      const n = add(p, i === 0 ? a : i === points.length - 1 ? b : null)
      if (!shut) join(last, n)
      last = n
    })
    if (!shut) join(last, to + ledgeAt(b, points[points.length - 1]))
  }
  const exits = new Map<RouteKey, Exit[]>()
  nodes.forEach(({ key, ledge, ways }, n) => {
    if (!ledge || !key) return
    const out = ways.filter((w) => !nodes[w].ledge).map((w) => ({ ledge: n, out: w }))
    exits.set(key, [...(exits.get(key) ?? []), ...out])
  })
  const graph = { nodes, tops, exits, arrows: new Map() }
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

/** How far ahead a way is judged: past the short stub at a ledge, to where it is really going. */
const AHEAD = 4
/**
 * Paths run along the diagonals, so an arrow often sits exactly between two of
 * them. A small clockwise lean settles it the same way everywhere: up is up and
 * right, right is down and right, and so on round, one arrow to each diagonal.
 */
const LEAN = (8 * Math.PI) / 180
const lean = ({ x, y }: Pt): Pt => ({ x: x * Math.cos(LEAN) - y * Math.sin(LEAN), y: x * Math.sin(LEAN) + y * Math.cos(LEAN) })

/** How well a way agrees with the arrows, by where it leads and not only by its first step. */
function fits(g: Graph, a: number, w: number, dir: Pt): number {
  let [prev, n] = [a, w]
  let seen = lengthOf(g, a, w)
  while (seen < AHEAD && g.nodes[n].ways.length === 2) {
    const next = g.nodes[n].ways[0] === prev ? g.nodes[n].ways[1] : g.nodes[n].ways[0]
    seen += lengthOf(g, n, next)
    ;[prev, n] = [n, next]
  }
  return agrees(g, a, n, dir)
}

const ARROWS: Pt[] = [{ x: 0, y: -1 }, { x: 1, y: 0 }, { x: 0, y: 1 }, { x: -1, y: 0 }]

/**
 * Which exit each arrow (up, right, down, left) takes. Shared out as a set, for
 * the best fit overall, so no exit is left without an arrow of its own; an arrow
 * left over takes the best exit it roughly points at, or none.
 */
function share(g: Graph, exits: Exit[]): (Exit | undefined)[] {
  const fit = ARROWS.map((d) => exits.map((e) => fits(g, e.ledge, e.out, lean(d))))
  let best: { sum: number; arrows: number[] } = { sum: -Infinity, arrows: [] }
  const place = (arrows: number[], sum: number) => {
    const e = arrows.length
    if (e === exits.length) {
      if (sum > best.sum) best = { sum, arrows }
      return
    }
    ARROWS.forEach((_, a) => {
      if (!arrows.includes(a)) place([...arrows, a], sum + fit[a][e])
    })
  }
  place([], 0)
  return ARROWS.map((_, a) => {
    const own = best.arrows.indexOf(a)
    if (own >= 0) return exits[own]
    const top = Math.max(...fit[a])
    return top >= 0.15 ? exits[fit[a].indexOf(top)] : undefined
  })
}

/** The exit the held arrows mean, from anywhere on this platform. */
function pick(g: Graph, key: RouteKey, dir: Pt): Exit | undefined {
  const exits = g.exits.get(key) ?? []
  const arrow = ARROWS.findIndex((d) => d.x === dir.x && d.y === dir.y)
  if (arrow >= 0) {
    if (!g.arrows.has(key)) g.arrows.set(key, share(g, exits))
    return g.arrows.get(key)?.[arrow]
  }
  const [best] = exits.map((e) => ({ e, fit: fits(g, e.ledge, e.out, dir) })).sort((a, b) => b.fit - a.fit)
  return best?.fit >= 0.15 ? best.e : undefined
}

const turned = (g: Graph, r: Roamer, to: number): Roamer => ({ at: to, to: r.at, along: lengthOf(g, r.at, to) - r.along, prev: null, last: r.last })

/**
 * The arrows changed. The opposite arrow always goes back the way the character
 * came, whatever the path's shape; any other can turn it round partway, and at a
 * stop opens every way again.
 */
export function steer(g: Graph, r: Roamer, dir: Pt): Roamer {
  const back = !!r.last && r.last.x * dir.x + r.last.y * dir.y < 0
  // On a platform, or stepping onto it: finish the step, then choose. Turning back here would leave a place just reached.
  if (r.to !== null && !back && g.nodes[r.to].ledge) return { ...r, last: dir, choose: true, goal: undefined }
  if (r.to !== null) return { ...(back || agrees(g, r.at, r.to, dir) < 0 ? turned(g, r, r.to) : r), last: dir, goal: undefined }
  if (back && r.prev !== null) return { at: r.at, to: r.prev, along: 0, prev: null, last: dir }
  return { ...r, prev: null, last: dir, goal: undefined }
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
      const { ways, ledge, key } = g.nodes[now.at]
      let next: number | undefined
      if (ledge && key) {
        // A platform is one junction, whichever ledge the character is on: pick
        // an exit by where its path heads, then take the stairs to it.
        const goal = now.goal ?? pick(g, key, dir)
        // Held on arrival, an arrow never turns straight back down the path it came by.
        if (goal && goal.out !== now.prev) {
          next = goal.ledge === now.at ? goal.out : now.at + Math.sign(goal.ledge - now.at)
          now = { ...now, goal: goal.ledge === now.at ? undefined : goal }
        }
      } else {
        // Out on a path there is only onward.
        next = ways.find((w) => w !== now.prev)
      }
      if (next === undefined) return { roamer: now, moved, arrived: null }
      now = { ...now, to: next, along: 0 }
    }
    const to = now.to as number
    const room = lengthOf(g, now.at, to) - now.along
    moved = true
    if (left < room) return { roamer: { ...now, along: now.along + left }, moved, arrived: null }
    left -= room
    const from = now.at
    now = { ...now, at: to, to: null, along: 0, prev: now.choose ? null : from, choose: false }
    const { ledge, key } = g.nodes[to]
    if (ledge && !g.nodes[from].ledge) return { roamer: now, moved, arrived: key }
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
