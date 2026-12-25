import type { Surface } from 'src/lib/world/chapters'
import type { Pt, Vec3 } from 'src/lib/world/iso'

// Where the camera points, and how it gets there. Pure: time comes in as a number.

/** Turns an easing token from tactile.js into a function of 0 to 1. */
export function curve(token: string): (t: number) => number {
  const [x1, y1, x2, y2] = (token.match(/-?\d*\.?\d+/g) ?? []).map(Number)
  const bez = (a: number, b: number, s: number) => 3 * a * s * (1 - s) ** 2 + 3 * b * s * s * (1 - s) + s ** 3
  return (t) => {
    if (t <= 0) return 0
    if (t >= 1) return 1
    let [lo, hi] = [0, 1]
    for (let i = 0; i < 24; i++) {
      const mid = (lo + hi) / 2
      if (bez(x1, x2, mid) < t) lo = mid
      else hi = mid
    }
    return bez(y1, y2, (lo + hi) / 2)
  }
}

/** A move still playing out: how far the old target was from the new one, and when it changed. */
export type Shift = { delta: number[]; start: number }

/**
 * What the unfinished moves still add to the target. Each fades to nothing on its
 * own clock, so a pan interrupted halfway bends towards the new place without a
 * jump in position or in speed.
 */
export function remaining(shifts: readonly Shift[], now: number, duration: number, ease: (t: number) => number, size: number): number[] {
  const sum = new Array<number>(size).fill(0)
  for (const { delta, start } of shifts) {
    const left = 1 - ease((now - start) / duration)
    for (let i = 0; i < size; i++) sum[i] += delta[i] * left
  }
  return sum
}

/** Under this width the world is the flat strip. */
export const STRIP_BELOW = 768
/** From this width a stage sits inside the world, with a margin showing (globals.css). */
export const STAGE_FRAMED_FROM = 1280

const clamp = (lo: number, n: number, hi: number) => Math.max(lo, Math.min(hi, n))

/** Pixels per grid step. */
export function unitFor(width: number, height: number): number {
  return width < STRIP_BELOW ? 22 : Math.round(clamp(30, Math.min(width / 34, height / 19), 54))
}

/** From this width (Tailwind xl) pages keep their column left and leave the right side open. */
export const PAGE_OPENS_FROM = 1280

/** The right edge of the widest page column: 5vw in, 1024px wide, 24px of padding, a 15px card side. */
const columnEnd = (width: number) => width * 0.05 + 1024 - 24 + 15

/**
 * Where the character stands on screen, easing down the window as the page
 * scrolls. On a page it is the open space right of the text, clear of the home
 * gauge and its label (170px); a framed stage has only its narrow left margin.
 */
export function anchorFor(width: number, height: number, surface: Surface, progress = 0): Pt {
  if (width < STRIP_BELOW) return { x: width * 0.3, y: height - 64 }
  const y = height * (0.5 + 0.16 * clamp(0, progress, 1))
  if (surface === 'stage') return { x: clamp(32, width * 0.04, 96) / 2 - 7, y }
  if (width >= PAGE_OPENS_FROM) return { x: Math.min((columnEnd(width) + width) / 2, width - 170), y }
  return { x: Math.max(22, (width - 1024) * 0.3), y }
}

/** Is there no margin for the character, so that page text can cross it? */
export function isCrowded(width: number, unit: number, anchor: Pt, surface: Surface): boolean {
  if (width < STRIP_BELOW) return true
  // A stage covers what it crosses.
  if (surface !== 'page') return false
  if (width >= PAGE_OPENS_FROM) return anchor.x - unit * 0.65 < columnEnd(width)
  return anchor.x + unit * 0.65 > (width - 1024) / 2 + 24
}

/** The camera that puts a grid point at a place on screen. */
export function cameraFor(point: Vec3, at: Pt, width: number, height: number, unit: number): Vec3 {
  const across = (width / 2 - at.x) / unit / Math.sqrt(3)
  const down = (height / 2 - at.y) / unit
  return { x: point.x + down + across, y: point.y + down - across, z: point.z }
}
