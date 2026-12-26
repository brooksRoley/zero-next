import { describe, expect, it } from 'vitest'
import { contrast, type RGB } from 'src/lib/contrast'
import { INTERNAL_ROUTE_KEYS, type RouteKey } from 'src/lib/routes'
import { anchorFor, cameraFor, unitFor } from 'src/lib/world/camera'
import { CHAPTERS, SHADE, type Chapter, type ChapterId } from 'src/lib/world/chapters'
import { drawWorld, stripPoint, type Frame } from 'src/lib/world/draw'
import { project, type Pt } from 'src/lib/world/iso'
import { platform, PLATFORMS, standingPoint } from 'src/lib/world/level'
import { roamGraph } from 'src/lib/world/roam'

type Call = { op: string; args: number[]; style: unknown }

const GRADIENT = { addColorStop() {} }

/** A context that writes down what it is asked to draw. */
function recorder() {
  const calls: Call[] = []
  const state: Record<string, unknown> = {}
  const ctx = new Proxy(state, {
    get(target, op: string) {
      if (op in target) return target[op]
      return (...args: number[]) => {
        calls.push({ op, args, style: op === 'stroke' ? target.strokeStyle : target.fillStyle })
        return op === 'createLinearGradient' ? GRADIENT : undefined
      }
    },
  }) as unknown as CanvasRenderingContext2D
  /** The closed polygons that were filled. */
  const polygons = () => {
    const out: Pt[][] = []
    for (const { op, args } of calls) {
      if (op === 'moveTo') out.push([{ x: args[0], y: args[1] }])
      if (op === 'lineTo') out[out.length - 1]?.push({ x: args[0], y: args[1] })
    }
    return out
  }
  return { ctx, calls, polygons }
}

const [W, H] = [1440, 900]
function frame(key: RouteKey, over: Partial<Frame> = {}): Frame {
  const unit = unitFor(W, H)
  const character = standingPoint(platform(key))
  return { width: W, height: H, unit, camera: cameraFor(character, anchorFor(W, H, 'page'), W, H, unit), character, at: key, found: [], mode: 'iso', ...over }
}
const stripFrame = (key: RouteKey, over: Partial<Frame> = {}): Frame => {
  const p = stripPoint(key)
  return { width: 390, height: 780, unit: 22, camera: { x: p.x + 3, y: 0, z: 14 }, character: p, at: key, found: [], mode: 'strip', quiet: true, ...over }
}
const run = (f: Frame) => {
  const r = recorder()
  drawWorld(r.ctx, f)
  return r
}

const ONE_PER_CHAPTER: [ChapterId, RouteKey][] = [['home', 'home'], ['resume', 'resume'], ['games', 'theater'], ['tools', 'nba'], ['posts', 'basketballTactics']]
const hex = (h: string): RGB => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB
const parse = (s: string): RGB => (s.startsWith('#') ? hex(s) : ((s.match(/\d+/g) ?? []).map(Number) as RGB))
const colours = (calls: Call[]) => [...new Set(calls.filter((c) => ['fill', 'stroke', 'fillRect'].includes(c.op) && typeof c.style === 'string').map((c) => c.style as string))]
/** The lowest contrast of any page text here, with the overlay and vignette at their darkest. */
function worstText(c: Chapter, ground: RGB): number {
  const keep = (1 - SHADE.overlay) * (1 - SHADE.vignette)
  const shaded = ground.map((v, i) => v * keep + hex(c.ink)[i] * (1 - keep)) as RGB
  return Math.min(...(['ink', 'body', 'muted', 'accent'] as const).map((t) => contrast(hex(c[t]), shaded)))
}

describe('drawWorld', () => {
  it.each(INTERNAL_ROUTE_KEYS)('draws every architectural edge at 30, 150 or 90 degrees: %s', (key) => {
    for (const mini of [false, true]) {
      const shapes = run(frame(key, { character: null, found: ['luminousFlow'], mini })).polygons()
      expect(shapes.length).toBeGreaterThan(10)
      const off = shapes.flatMap((quad) => quad.map((a, i) => {
        const b = quad[(i + 1) % quad.length]
        return Math.abs((Math.atan2(a.y - b.y, b.x - a.x) * 180) / Math.PI)
      })).filter((deg) => [30, 90, 150].every((ok) => Math.abs(deg - ok) > 0.01))
      expect(off).toEqual([])
    }
  })

  it('draws the same frame the same way every time', () => {
    for (const f of [frame('theater'), stripFrame('theater')]) expect(run(f).calls).toEqual(run(f).calls)
  })

  it.each(ONE_PER_CHAPTER)('uses nothing page text could be lost on, in the %s chapter', (id, key) => {
    const c = CHAPTERS[id]
    for (const f of [frame(key, { character: null }), frame(key, { quiet: true }), stripFrame(key)]) {
      for (const colour of colours(run(f).calls)) expect(worstText(c, parse(colour)), colour).toBeGreaterThanOrEqual(4.5)
    }
  })

  it.each(ONE_PER_CHAPTER)('outlines the character at 3:1 or better against the %s chapter', (id, key) => {
    const c = CHAPTERS[id]
    const outline = parse(run(frame(key)).calls.find((call) => call.op === 'stroke')?.style as string)
    for (const ground of [...c.sky, c.top, c.left, c.right]) expect(contrast(outline, hex(ground))).toBeGreaterThanOrEqual(3)
  })

  it('shows the hidden platform and its path only once found', () => {
    for (const make of [frame, stripFrame]) {
      const f = make('guestbook', { character: null })
      const before = run(f).calls.length
      expect(run({ ...f, found: ['luminousFlow'] }).calls.length).toBeGreaterThan(before)
    }
  })

  it('lights the platform the character is on', () => {
    const f = frame('home')
    expect(colours(run(f).calls)).not.toEqual(colours(run({ ...f, at: 'resume', weights: { home: 1 } }).calls))
  })

  it('blends the sky between chapters', () => {
    const sun = (weights: Frame['weights']) => parse(run(frame('home', { weights, character: null })).calls.find((c) => c.op === 'fill')?.style as string)
    const [a, mid, b] = [sun({ home: 1 }), sun({ home: 0.5, resume: 0.5 }), sun({ resume: 1 })]
    mid.forEach((v, i) => expect(Math.abs(v - (a[i] + b[i]) / 2)).toBeLessThanOrEqual(1))
  })

  it('stays inside a small budget of operations', () => {
    for (const { key } of PLATFORMS) {
      const fills = run(frame(key)).calls.filter((c) => c.op === 'fill').length
      expect(fills, key).toBeLessThan(2500)
    }
  })
})

describe('the minimap', () => {
  const mini = (key: RouteKey, over: Partial<Frame> = {}) => {
    const character = standingPoint(platform(key))
    return run({ width: 64, height: 36, unit: 2.2, camera: character, character, at: key, found: [], mode: 'iso', mini: true, ...over })
  }

  it('lands the camera at the exact centre, where the level select puts its targets', () => {
    // LevelPicture.tsx places links by project(platform - camera) from the centre.
    const [width, height, unit] = [960, 340, 3]
    const camera = { x: 5, y: -7, z: 0 }
    const p = platform('pente')
    const corners = run({ width, height, unit, camera, character: null, at: null, found: [], mode: 'iso', mini: true }).polygons().flat()
    const want = project({ x: p.x - camera.x, y: p.y - camera.y, z: p.z + p.h - camera.z }, unit)
    expect(corners.some((q) => Math.hypot(q.x - width / 2 - want.x, q.y - height / 2 - want.y) < 1e-6)).toBe(true)
    // And the walker's feet, when the camera follows it.
    expect(mini('home').calls.find((c) => c.op === 'translate')?.args).toEqual([32, 18])
  })

  it('leaves the transform it was given alone, and paints no sky', () => {
    const ops = mini('home').calls.map((c) => c.op)
    expect(ops).not.toContain('setTransform')
    expect(ops).not.toContain('resetTransform')
    expect(ops).not.toContain('fillRect')
    expect(ops.filter((o) => o === 'save').length).toBe(ops.filter((o) => o === 'restore').length)
  })
})

describe('the walker on the paths', () => {
  const inside = (p: Pt, poly: Pt[]) => {
    let hit = false
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [a, b] = [poly[i], poly[j]]
      if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) hit = !hit
    }
    return hit
  }

  // Climbing used to sink the traveller into each step, sometimes up to the hat.
  it('is hardly ever hidden, wherever it walks', () => {
    const { nodes } = roamGraph()
    let [steps, lost] = [0, 0]
    nodes.forEach(({ p, ways }, i) => {
      for (const w of ways.filter((n) => n > i)) {
        const q = nodes[w].p
        for (const t of [0.2, 0.5, 0.8]) {
          const character = { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t, z: p.z + (q.z - p.z) * t }
          const { ctx, calls } = recorder()
          drawWorld(ctx, { width: 400, height: 400, unit: 30, camera: character, character, at: 'home', found: [], mode: 'iso' })
          const after = calls.slice(calls.findIndex((c) => c.op === 'clip') + 1)
          const over: Pt[][] = []
          if (after.length < calls.length) {
            for (const { op, args } of after) {
              if (op === 'moveTo') over.push([{ x: args[0], y: args[1] }])
              if (op === 'lineTo') over[over.length - 1]?.push({ x: args[0], y: args[1] })
            }
          }
          const body = [-0.15, 0, 0.15].flatMap((x) => [0.1, 0.4, 0.7, 1, 1.2].map((y) => ({ x: 200 + x * 30, y: 200 - y * 30 })))
          const hidden = body.filter((b) => over.some((poly) => inside(b, poly))).length / body.length
          steps++
          if (hidden > 0.6) lost++
        }
      }
    })
    expect(steps).toBeGreaterThan(300)
    expect(lost / steps).toBeLessThan(0.04)
  })
})
