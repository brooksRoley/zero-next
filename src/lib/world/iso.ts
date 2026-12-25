// The isometric projection (docs/isometric-world.md, decision 2). One place turns
// grid coordinates into screen pixels, so every architectural edge lands at 30°,
// 150° or 90°. gx runs down-right, gy runs down-left, gz runs up.

export type Vec3 = { x: number; y: number; z: number }
export type Pt = { x: number; y: number }

const COS30 = Math.sqrt(3) / 2
const SIN30 = 0.5

/** Grid → screen, with `unit` pixels per grid step. */
export function project({ x, y, z }: Vec3, unit = 1): Pt {
  return { x: (x - y) * COS30 * unit, y: ((x + y) * SIN30 - z) * unit }
}

/** A box: its low corner, and its size along each axis. */
export type Prism = Vec3 & { w: number; d: number; h: number }

export type Faces = { top: Pt[]; left: Pt[]; right: Pt[] }

/** The three visible faces of a box, as flat quads. */
export function prismFaces(p: Prism, unit = 1): Faces {
  const at = (x: number, y: number, z: number) => project({ x: p.x + x, y: p.y + y, z: p.z + z }, unit)
  const { w, d, h } = p
  return {
    top: [at(0, 0, h), at(w, 0, h), at(w, d, h), at(0, d, h)],
    left: [at(0, d, h), at(w, d, h), at(w, d, 0), at(0, d, 0)],
    right: [at(w, 0, h), at(w, d, h), at(w, d, 0), at(w, 0, 0)],
  }
}

/** Painter's order: far boxes first. Correct for boxes that don't interpenetrate. */
export function drawOrder(a: Vec3, b: Vec3): number {
  return a.x + a.y + a.z - (b.x + b.y + b.z)
}

/** The box's outline on screen: one flat hexagon behind its three faces. */
export function silhouette(p: Prism, unit = 1): Pt[] {
  const at = (x: number, y: number, z: number) => project({ x: p.x + x, y: p.y + y, z: p.z + z }, unit)
  const { w, d, h } = p
  return [at(0, 0, h), at(w, 0, h), at(w, 0, 0), at(w, d, 0), at(0, d, 0), at(0, d, h)]
}

const EPS = 1e-6

/** Do two boxes share any volume? Touching faces don't count. */
export function intersects(a: Prism, b: Prism): boolean {
  return (
    a.x + a.w > b.x + EPS && b.x + b.w > a.x + EPS &&
    a.y + a.d > b.y + EPS && b.y + b.d > a.y + EPS &&
    a.z + a.h > b.z + EPS && b.z + b.h > a.z + EPS
  )
}

/** Do two boxes cover any of the same pixels? The viewer looks along (-1, -1, -1), so each outline is three bands. */
export function overlapOnScreen(a: Prism, b: Prism): boolean {
  return (
    a.x + a.w - a.y > b.x - b.y - b.d + EPS && b.x + b.w - b.y > a.x - a.y - a.d + EPS &&
    a.x + a.w - a.z > b.x - b.z - b.h + EPS && b.x + b.w - b.z > a.x - a.z - a.h + EPS &&
    a.y + a.d - a.z > b.y - b.z - b.h + EPS && b.y + b.d - b.z > a.y - a.z - a.h + EPS
  )
}

/** Is `a` further from the viewer than `b`? Only meaningful when they overlap on screen. */
export function isBehind(a: Prism, b: Prism): boolean {
  return a.x + a.w <= b.x + EPS || a.y + a.d <= b.y + EPS || a.z + a.h <= b.z + EPS
}

/**
 * Painter's order for boxes of any size, by sorting on "is behind" itself.
 * `drawOrder` compares corners, which is wrong once a long bridge passes a
 * tall tower. Returns indexes, far to near. Runs once per level.
 */
export function paintOrder(boxes: readonly Prism[]): number[] {
  const n = boxes.length
  const inFront: number[][] = boxes.map(() => [])
  const waiting = new Array<number>(n).fill(0)
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      if (!overlapOnScreen(boxes[i], boxes[j])) continue
      const [far, near] = isBehind(boxes[i], boxes[j]) ? [i, j] : [j, i]
      inFront[far].push(near)
      waiting[near]++
    }
  }
  const order: number[] = []
  const ready = waiting.flatMap((count, i) => (count === 0 ? [i] : []))
  while (ready.length) {
    const i = ready.pop() as number
    order.push(i)
    for (const j of inFront[i]) if (--waiting[j] === 0) ready.push(j)
  }
  if (order.length !== n) throw new Error('Boxes overlap in a ring and have no painting order')
  return order
}
