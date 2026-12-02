import { useEffect, useRef } from 'react'
import { colorAt, css, mix, scenery, seeded, type RGB } from 'src/lib/deepDive'
import { prefersReducedMotion } from 'src/lib/motion'
import { fitCanvas } from 'src/lib/ui/canvas'
import { startFrameClock } from 'src/lib/ui/frameClock'

// The home page's world: sky, waves and sea behind the copy, drawn for the
// camera's altitude (src/lib/deepDive.ts). One fixed canvas, decorative
// (aria-hidden), ~30fps. Visitors who ask for reduced motion get still waves
// and a frame redrawn only when they scroll.

type Props = {
  night: boolean
  /** The camera's altitude in screens; read every frame, so scrolling never re-renders React. */
  getAltitude: () => number
}

const FRAME_MS = 1000 / 30
const GRADIENT_STOPS = 10

type Dot = { x: number; z: number; r: number; phase: number; speed: number; depth: number }

// Seeded, so the sky and the sea look the same on every visit.
function scatter(seed: number, count: number, zMin: number, zMax: number, rMin: number, rMax: number): Dot[] {
  const rand = seeded(seed)
  return Array.from({ length: count }, () => ({
    x: rand(),
    z: zMin + (zMax - zMin) * rand(),
    r: rMin + (rMax - rMin) * rand(),
    phase: rand() * Math.PI * 2,
    speed: 0.4 + rand() * 0.8,
    depth: 0.85 + rand() * 0.3, // parallax: nearer things move a little faster
  }))
}

const STARS = scatter(7, 150, 1.85, 4.6, 0.4, 1.4)
const CLOUDS = scatter(11, 9, 0.75, 1.95, 0.7, 1.4)
const SNOW = scatter(23, 110, -5.2, -0.25, 0.5, 1.5)
const GLOW = scatter(31, 34, -5.2, -2.1, 1.2, 2.6)

// One soft cloud, drawn once and stamped wherever a cloud goes.
function cloudSprite(): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = 320
  c.height = 140
  const g = c.getContext('2d')!
  const puff = (x: number, y: number, r: number) => {
    const grad = g.createRadialGradient(x, y, 0, x, y, r)
    grad.addColorStop(0, 'rgba(255,255,255,0.9)')
    grad.addColorStop(0.6, 'rgba(255,255,255,0.45)')
    grad.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = grad
    g.beginPath()
    g.arc(x, y, r, 0, Math.PI * 2)
    g.fill()
  }
  puff(110, 82, 58)
  puff(170, 66, 66)
  puff(230, 84, 52)
  puff(150, 96, 60)
  puff(80, 98, 40)
  puff(262, 100, 36)
  return c
}

// The sea surface: two Gerstner-like waves summed. Crests are sharp and
// troughs broad, which is what makes it read as water rather than a sine.
function waveY(x: number, t: number, amp: number, layer: number): number {
  const k1 = 0.0062 + layer * 0.0011
  const k2 = 0.0137 + layer * 0.0007
  const p1 = x * k1 - t * (0.00052 + layer * 0.00009) + layer * 1.9
  const p2 = x * k2 + t * (0.00031 + layer * 0.00005) + layer * 0.7
  const crest = (p: number) => -Math.pow((Math.cos(p) + 1) / 2, 1.6) * 2 + 1
  return amp * (0.72 * crest(p1) + 0.28 * crest(p2))
}

export default function DeepDiveField({ night, getAltitude }: Props) {
  const ref = useRef<HTMLCanvasElement>(null)
  const altitude = useRef(getAltitude)
  altitude.current = getAltitude

  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return

    const still = prefersReducedMotion()
    const cloud = cloudSprite()
    let w = 0
    let h = 0
    let stop = () => {}

    const resize = () => {
      w = window.innerWidth
      h = window.innerHeight
      fitCanvas(canvas, ctx, w, h)
    }

    // World altitude ↔ screen row, for a camera at altitude c with parallax p.
    const rowOf = (z: number, c: number, p = 1) => h / 2 - (z - c) * h * p

    const fillBand = (top: number, bottom: number, c: number, color: (z: number) => RGB) => {
      const y0 = Math.max(0, top)
      const y1 = Math.min(h, bottom)
      if (y1 <= y0) return
      const grad = ctx.createLinearGradient(0, y0, 0, y1)
      for (let i = 0; i <= GRADIENT_STOPS; i++) {
        const y = y0 + ((y1 - y0) * i) / GRADIENT_STOPS
        grad.addColorStop(i / GRADIENT_STOPS, css(color(c + (h / 2 - y) / h)))
      }
      ctx.fillStyle = grad
      ctx.fillRect(0, y0, w, y1 - y0)
    }

    const draw = (t: number) => {
      const c = altitude.current()
      const water = h / 2 + c * h // the row where z = 0
      const amp = Math.max(6, Math.min(16, h * 0.016))

      // Sky above the waterline, sea below it.
      fillBand(0, water, c, (z) => colorAt(Math.max(0, z), night))
      fillBand(water, h, c, (z) => colorAt(Math.min(-0.0001, z), night))

      // Stars.
      const topZ = c + 0.5
      if (topZ > 1.85) {
        for (const s of STARS) {
          const vis = scenery(s.z).stars
          if (vis <= 0) continue
          const y = rowOf(s.z, c, s.depth)
          if (y < -4 || y > h + 4 || y > water) continue
          const twinkle = still ? 1 : 0.65 + 0.35 * Math.sin(t * 0.0012 * s.speed + s.phase)
          ctx.fillStyle = `rgba(244, 239, 228, ${0.85 * vis * twinkle})`
          ctx.beginPath()
          ctx.arc(s.x * w, y, s.r, 0, Math.PI * 2)
          ctx.fill()
        }
      }

      // Sun by day, moon by night, low over the water.
      const orbY = rowOf(0.42, c)
      if (orbY > -120 && orbY < h + 120 && orbY < water) {
        const ox = w * 0.78
        const glow = ctx.createRadialGradient(ox, orbY, 0, ox, orbY, night ? 90 : 150)
        glow.addColorStop(0, night ? 'rgba(233, 227, 214, 0.35)' : 'rgba(255, 236, 196, 0.85)')
        glow.addColorStop(1, 'rgba(255, 236, 196, 0)')
        ctx.fillStyle = glow
        ctx.fillRect(ox - 160, orbY - 160, 320, 320)
        ctx.fillStyle = night ? 'rgba(233, 227, 214, 0.9)' : 'rgba(255, 244, 222, 0.95)'
        ctx.beginPath()
        ctx.arc(ox, orbY, night ? 14 : 22, 0, Math.PI * 2)
        ctx.fill()
      }

      // Clouds drift sideways at their own pace.
      if (c + 0.5 > 0.7 && c - 0.5 < 2.0) {
        for (const cl of CLOUDS) {
          const vis = scenery(cl.z).clouds
          if (vis <= 0) continue
          const y = rowOf(cl.z, c, cl.depth)
          const cw = 320 * cl.r * Math.max(0.7, w / 1200)
          const ch = 140 * cl.r * Math.max(0.7, w / 1200)
          if (y < -ch || y > h + ch || y > water) continue
          const drift = still ? 0 : t * 0.0000045 * cl.speed
          const x = ((((cl.x + drift) % 1.3) + 1.3) % 1.3) * (w + cw) - cw
          ctx.globalAlpha = vis * (night ? 0.16 : 0.78)
          ctx.drawImage(cloud, x, y - ch / 2, cw, ch)
        }
        ctx.globalAlpha = 1
      }

      // Waves: three back rows tinted toward the horizon, then the front row
      // in the sea's own colour, with a foam line and one brass line.
      if (water > -amp * 6 && water < h + amp * 6) {
        const tt = still ? 0 : t
        const horizon = colorAt(0.02, night)
        const sea = colorAt(-0.02, night)
        for (let layer = 3; layer >= 0; layer--) {
          const base = water - layer * amp * 0.9
          const fill = mix(sea, horizon, layer * 0.18)
          ctx.fillStyle = css(fill)
          ctx.beginPath()
          ctx.moveTo(0, h + 2)
          for (let x = 0; x <= w + 8; x += 8) ctx.lineTo(x, base + waveY(x, tt, amp * (1 - layer * 0.18), layer))
          ctx.lineTo(w, h + 2)
          ctx.closePath()
          ctx.fill()
          if (layer === 0 || layer === 2) {
            ctx.strokeStyle = layer === 0 ? 'rgba(244, 239, 228, 0.55)' : night ? 'rgba(205, 163, 95, 0.3)' : 'rgba(161, 116, 47, 0.35)'
            ctx.lineWidth = layer === 0 ? 1.4 : 1
            ctx.beginPath()
            for (let x = 0; x <= w + 8; x += 8) {
              const y = base + waveY(x, tt, amp * (1 - layer * 0.18), layer)
              if (x === 0) ctx.moveTo(x, y)
              else ctx.lineTo(x, y)
            }
            ctx.stroke()
          }
        }
        // The waves fill to the bottom of the screen; repaint the deep under them.
        fillBand(water + amp * 1.4, h, c, (z) => colorAt(Math.min(-0.0001, z), night))
      }

      // Light from the surface, slanting and swaying, fading with depth.
      const rays = scenery(Math.min(-0.0001, c + 0.5)).rays
      if (water < h && rays > 0 && c < 0.6) {
        const top = Math.max(0, water)
        const len = h * 1.1
        for (let i = 0; i < 6; i++) {
          const sway = still ? 0 : Math.sin(t * 0.0003 + i * 1.7) * 30
          const x = w * (0.1 + i * 0.17) + sway
          const grad = ctx.createLinearGradient(0, top, 0, top + len)
          grad.addColorStop(0, `rgba(230, 244, 248, ${(night ? 0.05 : 0.12) * rays})`)
          grad.addColorStop(1, 'rgba(230, 244, 248, 0)')
          ctx.fillStyle = grad
          ctx.beginPath()
          ctx.moveTo(x, top)
          ctx.lineTo(x + 26 + i * 4, top)
          ctx.lineTo(x + 26 + i * 4 + len * 0.28, top + len)
          ctx.lineTo(x + len * 0.22, top + len)
          ctx.closePath()
          ctx.fill()
        }
      }

      // Marine snow: specks that sink past you slowly.
      if (c - 0.5 < -0.25) {
        for (const s of SNOW) {
          const vis = scenery(s.z).snow
          if (vis <= 0) continue
          const sink = still ? 0 : ((t * 0.000012 * s.speed) % 0.5)
          const y = rowOf(s.z - sink, c, s.depth)
          if (y < water || y < -4 || y > h + 4) continue
          const x = s.x * w + (still ? 0 : Math.sin(t * 0.0004 + s.phase) * 6)
          ctx.fillStyle = `rgba(233, 227, 214, ${0.35 * vis})`
          ctx.fillRect(x, y, s.r, s.r)
        }
      }

      // Bioluminescence in the dark: slow pulses of cyan and brass.
      if (c - 0.5 < -2.1) {
        GLOW.forEach((g, i) => {
          const vis = scenery(g.z).glow
          if (vis <= 0) return
          const y = rowOf(g.z, c, g.depth)
          if (y < -20 || y > h + 20) return
          const pulse = still ? 0.8 : 0.5 + 0.5 * Math.sin(t * 0.0011 * g.speed + g.phase)
          const x = g.x * w + (still ? 0 : Math.sin(t * 0.00025 * g.speed + g.phase) * 18)
          const rgb = i % 4 === 0 ? '224, 188, 124' : '127, 227, 212'
          ctx.fillStyle = `rgba(${rgb}, ${0.12 * vis * pulse})`
          ctx.beginPath()
          ctx.arc(x, y, g.r * 6, 0, Math.PI * 2)
          ctx.fill()
          ctx.fillStyle = `rgba(${rgb}, ${0.85 * vis * pulse})`
          ctx.beginPath()
          ctx.arc(x, y, g.r, 0, Math.PI * 2)
          ctx.fill()
        })
      }

      // The sea floor: the site's ridgeline, at the bottom of the world.
      const floor = rowOf(-4.45, c)
      if (floor < h + 40) {
        ctx.fillStyle = night ? '#010306' : '#02070C'
        ctx.beginPath()
        ctx.moveTo(0, h + 2)
        for (let x = 0; x <= w + 8; x += 8) {
          ctx.lineTo(x, floor + 22 * Math.sin(x * 0.004 + 1.3) + 10 * Math.sin(x * 0.011 + 0.4))
        }
        ctx.lineTo(w, h + 2)
        ctx.closePath()
        ctx.fill()
        ctx.strokeStyle = 'rgba(205, 163, 95, 0.28)'
        ctx.lineWidth = 1
        ctx.stroke()
      }
    }

    resize()
    let pending = 0
    const redraw = () => {
      if (pending) return
      pending = requestAnimationFrame(() => {
        pending = 0
        draw(0)
      })
    }
    const onResize = () => {
      resize()
      draw(still ? 0 : performance.now())
    }
    window.addEventListener('resize', onResize)
    if (still) {
      draw(0)
      window.addEventListener('scroll', redraw, { passive: true })
    } else {
      stop = startFrameClock((_dt, now) => draw(now), { minFrameMs: FRAME_MS })
    }

    return () => {
      stop()
      cancelAnimationFrame(pending)
      window.removeEventListener('resize', onResize)
      window.removeEventListener('scroll', redraw)
    }
  }, [night])

  return <canvas ref={ref} aria-hidden="true" className="pointer-events-none fixed inset-0 h-full w-full" />
}
