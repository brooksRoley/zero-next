import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import {
  clifford,
  CURVES,
  epitrochoid,
  extent,
  hslToRgb,
  hypotrochoid,
  juliaC,
  juliaEscape,
  lissajous,
  PARAMS,
  plasma,
  rose,
  sampleCurve,
  smoothstep,
  superformula,
  trochoidPeriod,
  type CurveId,
  type Point,
} from 'src/lib/mathCurves'
import { prefersReducedMotion } from 'src/lib/motion'
import { fitCanvas } from 'src/lib/ui/canvas'
import { startFrameClock } from 'src/lib/ui/frameClock'

// The home page's space zone: eight equations, each fed a clock, drawn as a
// small gallery inside the Space card (2026-12-20; moved onto the 2026-12-25
// home on 2026-12-26). The math and the printed formulas are in src/lib/mathCurves.ts.
//
// Kept light for phones: canvas 2D, ~30 fps, one shared frame loop, the two
// per-pixel fields (plasma, Julia) drawn small and scaled up. The loop runs
// only while the gallery is on screen and playing. It starts paused, showing
// one still frame, for visitors who ask for reduced motion, and the button
// pauses it for anyone (WCAG 2.2.2).

const FRAME_MS = 1000 / 30
const BG = '#04060E'
const TAU = Math.PI * 2
/** Where a still (reduced-motion or paused-before-start) frame is drawn: a pretty moment. */
const STILL_T = 14

type Tile = {
  id: CurveId
  canvas: HTMLCanvasElement
  ctx: CanvasRenderingContext2D
  size: number
  visible: boolean
}

// Offscreen buffers for the per-pixel fields, and the attractor's current point.
type Fields = {
  plasma?: { canvas: HTMLCanvasElement; img: ImageData }
  julia?: { canvas: HTMLCanvasElement; img: ImageData }
  attractor: Point
}

const PLASMA_RES = 48
const JULIA_RES = 72
const JULIA_ITER = 48

function clear(ctx: CanvasRenderingContext2D, size: number, alpha = 1) {
  ctx.globalCompositeOperation = 'source-over'
  ctx.globalAlpha = alpha
  ctx.fillStyle = BG
  ctx.fillRect(0, 0, size, size)
  ctx.globalAlpha = 1
}

/**
 * Stroke a polyline centred in the tile, scaled so its extent fills `fill` of
 * the half-width, coloured along its length from `hue` through `hue + span`.
 * Drawn twice, wide and faint then thin and bright, for a glow without shadowBlur.
 */
function strokeCurve(
  ctx: CanvasRenderingContext2D,
  size: number,
  pts: Point[],
  hue: number,
  span: number,
  { fill = 0.84, reach = extent(pts) || 1 } = {},
) {
  const half = size / 2
  const scale = (half * fill) / reach
  const chunk = 24
  ctx.globalCompositeOperation = 'lighter'
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  for (const [width, alpha] of [
    [3.2, 0.18],
    [1.1, 0.85],
  ] as const) {
    ctx.lineWidth = width
    for (let i = 0; i < pts.length - 1; i += chunk) {
      const h = (hue + (span * i) / pts.length) % 360
      ctx.strokeStyle = `hsla(${h}, 90%, 66%, ${alpha})`
      ctx.beginPath()
      const end = Math.min(pts.length - 1, i + chunk)
      for (let j = i; j <= end; j++) {
        const [x, y] = pts[j]
        const px = half + x * scale
        const py = half - y * scale
        if (j === i) ctx.moveTo(px, py)
        else ctx.lineTo(px, py)
      }
      ctx.stroke()
    }
  }
  ctx.globalCompositeOperation = 'source-over'
}

function smallCanvas(res: number): { canvas: HTMLCanvasElement; img: ImageData } | undefined {
  const canvas = document.createElement('canvas')
  canvas.width = res
  canvas.height = res
  const ctx = canvas.getContext('2d')
  if (!ctx) return undefined
  return { canvas, img: ctx.createImageData(res, res) }
}

function blit(ctx: CanvasRenderingContext2D, size: number, buf: { canvas: HTMLCanvasElement; img: ImageData }) {
  buf.canvas.getContext('2d')!.putImageData(buf.img, 0, 0)
  ctx.globalCompositeOperation = 'source-over'
  ctx.imageSmoothingEnabled = true
  ctx.drawImage(buf.canvas, 0, 0, size, size)
}

function drawTile(tile: Tile, t: number, fields: Fields, still: boolean) {
  const { ctx, size, id } = tile
  const hue = (t * 18) % 360

  switch (id) {
    case 'lissajous': {
      clear(ctx, size)
      const { a, b, rate } = PARAMS.lissajous
      const pts = sampleCurve((s) => lissajous(s, a, b, rate * t), TAU, 420)
      strokeCurve(ctx, size, pts, hue, 220, { reach: 1 })
      return
    }
    case 'rose': {
      clear(ctx, size)
      const { rate, kMin, kMax } = PARAMS.rose
      const k = kMin + (kMax - kMin) * (0.5 + 0.5 * Math.sin(t * 0.06))
      const pts = sampleCurve(
        (th) => {
          const r = rose(th, k, rate * t)
          return [r * Math.cos(th), r * Math.sin(th)]
        },
        TAU * 4,
        900,
      )
      strokeCurve(ctx, size, pts, hue + 120, 160, { reach: 1 })
      return
    }
    case 'superformula': {
      clear(ctx, size)
      // Morph between whole-number symmetries so the outline never tears.
      const { n2, n3, mMin, mMax } = PARAMS.superformula
      const m = mMin + (mMax - mMin) * (0.5 + 0.5 * Math.sin(t * 0.12))
      const m0 = Math.floor(m)
      const f = smoothstep(m - m0)
      const n1 = 0.35 + 0.9 * (0.5 + 0.5 * Math.sin(t * 0.5))
      const pts = sampleCurve(
        (th) => {
          const r = (1 - f) * superformula(th, m0, n1, n2, n3) + f * superformula(th, Math.min(mMax, m0 + 1), n1, n2, n3)
          return [r * Math.cos(th), r * Math.sin(th)]
        },
        TAU,
        480,
      )
      const reach = extent(pts) || 1
      ;[1, 0.68, 0.42].forEach((s, i) => {
        strokeCurve(ctx, size, pts, hue + i * 70, 120, { reach: reach / s })
      })
      return
    }
    case 'hypotrochoid': {
      clear(ctx, size)
      const { R, r, dMin, dMax } = PARAMS.hypotrochoid
      const d = dMin + (dMax - dMin) * (0.5 + 0.5 * Math.sin(t * 0.25))
      const pts = sampleCurve((th) => hypotrochoid(th, R, r, d), trochoidPeriod(R, r), 960)
      strokeCurve(ctx, size, pts, hue + 200, 200)
      return
    }
    case 'epitrochoid': {
      clear(ctx, size)
      const { R, r, dMin, dMax } = PARAMS.epitrochoid
      const d = dMin + (dMax - dMin) * (0.5 + 0.5 * Math.sin(t * 0.2 + 1))
      const pts = sampleCurve((th) => epitrochoid(th, R, r, d), trochoidPeriod(R, r), 960)
      strokeCurve(ctx, size, pts, hue + 60, 200)
      return
    }
    case 'plasma': {
      const buf = fields.plasma
      if (!buf) return
      const data = buf.img.data
      for (let j = 0; j < PLASMA_RES; j++) {
        for (let i = 0; i < PLASMA_RES; i++) {
          const x = (i / PLASMA_RES - 0.5) * 12
          const y = (j / PLASMA_RES - 0.5) * 12
          const v = plasma(x, y, PARAMS.plasma.rate * t) // −3 … 3
          const [r, g, b] = hslToRgb((hue + v * 60 + 360) % 360, 0.85, 0.28 + 0.1 * (v / 3 + 1))
          const o = (j * PLASMA_RES + i) * 4
          data[o] = r
          data[o + 1] = g
          data[o + 2] = b
          data[o + 3] = 255
        }
      }
      blit(ctx, size, buf)
      return
    }
    case 'julia': {
      const buf = fields.julia
      if (!buf) return
      const [cx, cy] = juliaC(PARAMS.julia.rate * t, PARAMS.julia.radius)
      const data = buf.img.data
      for (let j = 0; j < JULIA_RES; j++) {
        for (let i = 0; i < JULIA_RES; i++) {
          const zx = (i / JULIA_RES - 0.5) * 3.2
          const zy = (j / JULIA_RES - 0.5) * 3.2
          const n = juliaEscape(zx, zy, cx, cy, JULIA_ITER)
          const o = (j * JULIA_RES + i) * 4
          if (n >= JULIA_ITER) {
            data[o] = 4
            data[o + 1] = 6
            data[o + 2] = 14
          } else {
            const q = n / JULIA_ITER
            const [r, g, b] = hslToRgb((hue + 180 + n * 9) % 360, 0.9, Math.min(0.7, 0.06 + q * 1.4))
            data[o] = r
            data[o + 1] = g
            data[o + 2] = b
          }
          data[o + 3] = 255
        }
      }
      blit(ctx, size, buf)
      return
    }
    case 'clifford': {
      // Smoke: fade what is there, then lay down more of the orbit on top.
      // A still frame draws a long orbit at once instead.
      const a = -1.4 + 0.25 * Math.sin(t * 0.07)
      const b = 1.6 + 0.2 * Math.sin(t * 0.05)
      const { c, d: dd } = PARAMS.clifford
      clear(ctx, size, still ? 1 : 0.09)
      const steps = still ? 24000 : 1400
      const half = size / 2
      const sx = (half * 0.9) / (1 + Math.abs(c))
      const sy = (half * 0.9) / (1 + Math.abs(dd))
      ctx.globalCompositeOperation = 'lighter'
      ctx.fillStyle = `hsla(${(hue + 280) % 360}, 90%, 62%, ${still ? 0.12 : 0.22})`
      let p = fields.attractor
      for (let i = 0; i < steps; i++) {
        p = clifford(p, a, b, c, dd)
        ctx.fillRect(half + p[0] * sx, half - p[1] * sy, 1, 1)
      }
      fields.attractor = p
      ctx.globalCompositeOperation = 'source-over'
      return
    }
  }
}

const subscribeNothing = () => () => {}

/** True in a browser that can draw 2D canvas; false on the server, so the play button never renders dead. */
function canDraw(): boolean {
  try {
    return document.createElement('canvas').getContext('2d') !== null
  } catch {
    return false
  }
}

function subscribeReducedMotion(onChange: () => void): () => void {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return () => {}
  const query = window.matchMedia('(prefers-reduced-motion: reduce)')
  query.addEventListener?.('change', onChange)
  return () => query.removeEventListener?.('change', onChange)
}

export default function EquationSky() {
  const listRef = useRef<HTMLUListElement>(null)
  const drawable = useSyncExternalStore(subscribeNothing, canDraw, () => false)
  const reduced = useSyncExternalStore(subscribeReducedMotion, prefersReducedMotion, () => false)
  // The visitor's own choice wins; until they make one, reduced motion decides.
  const [choice, setChoice] = useState<boolean | null>(null)
  const playing = choice ?? !reduced
  // The engine reads `playing` through this, so toggling it never rebuilds the canvases.
  const control = useRef<{ setPlaying: (on: boolean) => void } | null>(null)

  useEffect(() => {
    const list = listRef.current
    if (!list) return
    const tiles: Tile[] = []
    list.querySelectorAll<HTMLCanvasElement>('canvas[data-curve]').forEach((canvas) => {
      const ctx = canvas.getContext('2d')
      if (ctx) tiles.push({ id: canvas.dataset.curve as CurveId, canvas, ctx, size: 0, visible: true })
    })
    if (tiles.length === 0) return

    const fields: Fields = { plasma: smallCanvas(PLASMA_RES), julia: smallCanvas(JULIA_RES), attractor: [0.1, 0.1] }
    let t = STILL_T
    let on = false
    let onScreen = false
    let stop: (() => void) | null = null

    // Returns whether any canvas was resized (and so cleared).
    const size = () => {
      let changed = false
      for (const tile of tiles) {
        const w = tile.canvas.clientWidth || 140
        if (w === tile.size) continue // a phone's toolbar sliding away resizes the window, not the tiles
        tile.size = w
        fitCanvas(tile.canvas, tile.ctx, w, w)
        changed = true
      }
      return changed
    }

    const drawAll = (still: boolean) => {
      for (const tile of tiles) if (tile.visible) drawTile(tile, t, fields, still)
    }

    const sync = () => {
      const run = on && onScreen
      if (run && !stop) {
        stop = startFrameClock(
          (dt) => {
            t += dt / 1000
            drawAll(false)
          },
          { minFrameMs: FRAME_MS },
        )
      } else if (!run && stop) {
        stop()
        stop = null
      }
    }

    size()
    drawAll(true)

    const io =
      typeof IntersectionObserver === 'function'
        ? new IntersectionObserver(
            (entries) => {
              for (const e of entries) {
                const tile = tiles.find((x) => x.canvas === e.target)
                if (tile) {
                  // A tile that comes into view while nothing is running would
                  // otherwise show whatever it last held, or nothing at all.
                  if (e.isIntersecting && !tile.visible && !stop) drawTile(tile, t, fields, true)
                  tile.visible = e.isIntersecting
                } else if (e.target === list) onScreen = e.isIntersecting
              }
              sync()
            },
            { rootMargin: '120px 0px' },
          )
        : null
    if (io) {
      io.observe(list)
      tiles.forEach((tile) => io.observe(tile.canvas))
    } else {
      onScreen = true
    }

    // Resizing clears every canvas. While the loop runs, the next frame redraws
    // the visible tiles; while it is paused nothing would, so redraw them all now.
    const onResize = () => {
      if (size() && !stop) for (const tile of tiles) drawTile(tile, t, fields, true)
    }
    window.addEventListener('resize', onResize)

    control.current = {
      setPlaying(next) {
        if (next === on) return
        on = next
        if (!next) drawAll(false) // freeze on the current frame, not a jump
        sync()
      },
    }

    return () => {
      stop?.()
      io?.disconnect()
      window.removeEventListener('resize', onResize)
      control.current = null
    }
  }, [])

  // Runs after the set-up above (effects run in order), and whenever play is toggled.
  useEffect(() => {
    control.current?.setPlaying(playing)
  }, [playing])

  return (
    <div className="mt-10 w-full">
      <ul ref={listRef} className="grid grid-cols-2 gap-3">
        {CURVES.map(({ id, name, formula }) => (
          <li key={id}>
            <figure className="overflow-hidden rounded-md border border-black/20 bg-[#04060E]">
              <canvas data-curve={id} aria-hidden="true" className="block aspect-square w-full" />
              <figcaption className="px-2 py-2 text-left">
                <span className="block text-xs font-medium text-[#F4EFE4]">{name}</span>
                <span className="mt-0.5 block font-mono text-[11px] leading-4 text-[#DAD4C8]">{formula}</span>
              </figcaption>
            </figure>
          </li>
        ))}
      </ul>
      {drawable && (
        <button
          type="button"
          onClick={() => setChoice(!playing)}
          className="mt-5 inline-flex items-center gap-2 rounded-full px-3 py-1.5 font-mono text-xs text-[var(--z-muted)] transition-colors hover:text-[var(--z-fg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--z-accent)]"
        >
          {playing ? 'pause the equations' : 'play the equations'}
        </button>
      )}
    </div>
  )
}
