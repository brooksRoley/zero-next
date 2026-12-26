import { describe, expect, it } from 'vitest'
import { intersects, isBehind, overlapOnScreen, paintOrder, prismFaces, project, silhouette, type Prism, type Pt } from 'src/lib/world/iso'

const box = (x: number, y: number, z: number, w = 1, d = 1, h = 1): Prism => ({ x, y, z, w, d, h })
const angle = (a: Pt, b: Pt) => ((Math.round((Math.atan2(a.y - b.y, b.x - a.x) * 180) / Math.PI) % 180) + 180) % 180

describe('the projection', () => {
  it('puts every edge of a box at 30, 150 or 90 degrees', () => {
    const { top, left, right } = prismFaces(box(1, 2, 3, 4, 2, 5))
    for (const quad of [top, left, right, silhouette(box(1, 2, 3, 4, 2, 5))]) {
      quad.forEach((p, i) => expect([30, 90, 150]).toContain(angle(p, quad[(i + 1) % quad.length])))
    }
  })

  it('moves right-and-down along x, left-and-down along y, up along z', () => {
    expect(project({ x: 1, y: 0, z: 0 }).x).toBeGreaterThan(0)
    expect(project({ x: 0, y: 1, z: 0 }).x).toBeLessThan(0)
    expect(project({ x: 0, y: 0, z: 1 }, 10)).toEqual({ x: 0, y: -10 })
  })
})

describe('painting order', () => {
  it('counts touching boxes as separate and overlapping ones as not', () => {
    expect(intersects(box(0, 0, 0), box(1, 0, 0))).toBe(false)
    expect(intersects(box(0, 0, 0), box(0.5, 0.5, 0.5))).toBe(true)
  })

  it('knows which boxes share pixels', () => {
    expect(overlapOnScreen(box(0, 0, 0), box(3, 3, 3))).toBe(true) // straight down the line of sight
    expect(overlapOnScreen(box(0, 0, 0), box(5, 0, 0))).toBe(false)
  })

  it('draws the far box first even when its corner sum says otherwise', () => {
    // A long bridge behind a small near box: comparing corners alone gets this wrong.
    const bridge = box(0, 0, 0, 20, 1, 1)
    const near = box(-1, 1, 0)
    const far = box(18, -1, 0.5)
    const boxes = [near, bridge, far]
    const order = paintOrder(boxes)
    expect(order).toHaveLength(3)
    boxes.forEach((a, i) => boxes.forEach((b, j) => {
      if (i !== j && overlapOnScreen(a, b) && isBehind(a, b)) expect(order.indexOf(i)).toBeLessThan(order.indexOf(j))
    }))
  })
})
