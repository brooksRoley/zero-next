// The home page as a dive (2026-12-01). The visitor lands at the surface, on
// the waterline. Scrolling down sinks through the ocean's light zones to the
// floor; scrolling up rises through cloud to space. Each zone holds one part of
// the page. This file is the model, pure and tested: where each zone sits, what
// colour the world is at any altitude, and what the depth gauge reads.
//
// Altitude is measured in screens. 0 is the waterline; +1 is one screen up,
// -1 one screen down. A zone's altitude is the world height at the middle of
// the viewport when that zone is centred on screen.
import type { RGB } from 'src/lib/contrast'

export type ZoneId = 'orbit' | 'space' | 'clouds' | 'surface' | 'sunlit' | 'twilight' | 'midnight' | 'abyss'

export type Zone = {
  id: ZoneId
  /** Short name for the depth gauge. */
  name: string
  altitude: number
  /** Text colour family the zone's copy uses by day. At night all copy is light. */
  dayText: 'ink' | 'light'
}

// Top to bottom, in page order. The surface sits a little above 0 so the
// hero reads in the sky with the waves beneath it.
export const ZONES: readonly Zone[] = [
  { id: 'orbit', name: 'Low orbit', altitude: 3.6, dayText: 'light' },
  { id: 'space', name: 'Space', altitude: 2.6, dayText: 'light' },
  { id: 'clouds', name: 'Cloud layer', altitude: 1.3, dayText: 'ink' },
  { id: 'surface', name: 'Surface', altitude: 0.22, dayText: 'ink' },
  { id: 'sunlit', name: 'Sunlit zone', altitude: -1, dayText: 'light' },
  { id: 'twilight', name: 'Twilight zone', altitude: -2, dayText: 'light' },
  { id: 'midnight', name: 'Midnight zone', altitude: -3, dayText: 'light' },
  { id: 'abyss', name: 'The floor', altitude: -4, dayText: 'light' },
]

export const SKY_ZONES = ZONES.filter((z) => z.altitude > 0.5)
export const TOP = ZONES[0].altitude
export const BOTTOM = ZONES[ZONES.length - 1].altitude

/** How far above and below the zone's centre its copy can reach, in screens. */
export const TEXT_REACH = 0.32

// ── Colour ──────────────────────────────────────────────────────────────────

export type { RGB }

type Stop = { z: number; day: string; night: string }

// Sky, from the horizon up. It stays light through the cloud layer so ink copy
// reads there, then falls quickly to the dark of space.
const SKY: Stop[] = [
  { z: 0, day: '#F1E4CC', night: '#22354F' },
  { z: 0.45, day: '#D6E4EA', night: '#1A2A42' },
  { z: 1.0, day: '#AECCDF', night: '#142238' },
  { z: 1.6, day: '#8DB5D2', night: '#0E192C' },
  { z: 1.95, day: '#3D6189', night: '#0A1222' },
  { z: 2.25, day: '#142340', night: '#060B17' },
  { z: 2.8, day: '#070B18', night: '#04060E' },
  { z: 3.6, day: '#03050B', night: '#020308' },
]

// Water, from the waterline down: the ocean's sunlit, twilight, midnight and
// abyssal zones, each darker than the last.
const SEA: Stop[] = [
  { z: 0, day: '#7DBCD2', night: '#16384F' },
  { z: -0.5, day: '#1F6385', night: '#102A40' },
  { z: -1.0, day: '#1B5878', night: '#0C2234' },
  { z: -1.6, day: '#144863', night: '#091A29' },
  { z: -2.2, day: '#0D3049', night: '#06121E' },
  { z: -3.0, day: '#071A2B', night: '#040C15' },
  { z: -4.0, day: '#030A12', night: '#02060B' },
  { z: -5.0, day: '#020509', night: '#010306' },
]

export function hexToRgb(hex: string): RGB {
  const n = parseInt(hex.replace('#', ''), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

export function mix(a: RGB, b: RGB, t: number): RGB {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
}

function sample(stops: Stop[], z: number, night: boolean, ascending: boolean): RGB {
  const key = night ? 'night' : 'day'
  const before = (s: Stop) => (ascending ? z <= s.z : z >= s.z)
  const i = stops.findIndex(before)
  if (i === 0) return hexToRgb(stops[0][key])
  if (i === -1) return hexToRgb(stops[stops.length - 1][key])
  const a = stops[i - 1]
  const b = stops[i]
  const t = (z - a.z) / (b.z - a.z)
  return mix(hexToRgb(a[key]), hexToRgb(b[key]), t)
}

/** The world's colour at altitude z (sky above 0, water below). */
export function colorAt(z: number, night: boolean): RGB {
  return z >= 0 ? sample(SKY, z, night, true) : sample(SEA, z, night, false)
}

export function css([r, g, b]: RGB, alpha = 1): string {
  return `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${alpha})`
}

// The WCAG helpers live in contrast.ts so game HUDs share them; re-exported here.
export { luminance, contrast, worstContrast } from 'src/lib/contrast'

// ── Scroll → altitude ───────────────────────────────────────────────────────

/**
 * The camera's altitude for a scroll position. `centers` are the page
 * y-coordinates of each zone's middle, in ZONES order; `viewCenter` is the
 * page y of the viewport's middle. Between two zones the altitude moves
 * linearly; past either end it carries on at one screen per screen.
 */
export function altitudeAt(viewCenter: number, centers: number[], viewHeight: number): number {
  const n = Math.min(centers.length, ZONES.length)
  if (n === 0 || viewHeight <= 0) return ZONES.find((z) => z.id === 'surface')!.altitude
  const zones = ZONES.slice(ZONES.length - n) // sky zones may not be mounted yet
  if (viewCenter <= centers[0]) return zones[0].altitude + (centers[0] - viewCenter) / viewHeight
  for (let i = 1; i < n; i++) {
    if (viewCenter <= centers[i]) {
      const t = (viewCenter - centers[i - 1]) / (centers[i] - centers[i - 1] || 1)
      return zones[i - 1].altitude + (zones[i].altitude - zones[i - 1].altitude) * t
    }
  }
  return zones[n - 1].altitude - (viewCenter - centers[n - 1]) / viewHeight
}

/** The zone nearest an altitude. */
export function zoneAt(altitude: number): Zone {
  return ZONES.reduce((best, z) => (Math.abs(z.altitude - altitude) < Math.abs(best.altitude - altitude) ? z : best))
}

// ── The gauge ───────────────────────────────────────────────────────────────

// Altitude (screens) → metres. Zone centres sit in the middle of the real
// ocean zones (sunlit 0–200 m, twilight 200–1,000 m, midnight 1,000–4,000 m,
// abyss 4,000–6,000 m); cloud near 2 km; space at the Kármán line, 100 km;
// low orbit, where the equations are, at the space station's 400 km.
const GAUGE: [number, number][] = [
  [3.4, 400_000],
  [2.6, 100_000],
  [1.9, 12_000],
  [1.3, 2_000],
  [0.22, 0], // the surface zone reads as the surface
  [-1, -100],
  [-2, -600],
  [-3, -2_500],
  [-4, -5_000],
  [-5, -6_000],
]

/** Metres above (positive) or below (negative) the sea at a camera altitude. */
export function metresAt(altitude: number): number {
  if (altitude >= GAUGE[0][0]) return GAUGE[0][1]
  for (let i = 1; i < GAUGE.length; i++) {
    const [z1, m1] = GAUGE[i]
    if (altitude >= z1) {
      const [z0, m0] = GAUGE[i - 1]
      return m1 + ((m0 - m1) * (altitude - z1)) / (z0 - z1)
    }
  }
  return GAUGE[GAUGE.length - 1][1]
}

/** The gauge's readout: "120 m deep", "3.4 km up", "at the surface". */
export function readout(altitude: number): string {
  const m = metresAt(altitude)
  if (Math.abs(m) < 1) return 'at the surface'
  const abs = Math.abs(m)
  const text = abs >= 1000 ? `${(abs / 1000).toFixed(abs >= 10_000 ? 0 : 1)} km` : `${Math.round(abs)} m`
  return `${text} ${m > 0 ? 'up' : 'deep'}`
}

// ── Scenery ─────────────────────────────────────────────────────────────────

/** 0..1 ramp: 0 at or below `a`, 1 at or above `b`. */
export function ramp(x: number, a: number, b: number): number {
  return Math.max(0, Math.min(1, (x - a) / (b - a)))
}

/** How visible each layer of scenery is at world altitude z (0..1). */
export function scenery(z: number) {
  return {
    stars: ramp(z, 1.9, 2.6),
    clouds: ramp(z, 0.5, 0.9) * (1 - ramp(z, 1.75, 2.15)),
    rays: z < 0 ? 1 - ramp(-z, 0.1, 1.4) : 0,
    snow: z < 0 ? ramp(-z, 0.3, 1.2) : 0,
    glow: z < 0 ? ramp(-z, 2.2, 3.0) : 0,
  }
}

/** A small seeded generator, so the scenery is the same on every visit. */
export function seeded(seed: number): () => number {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// ── Copy ────────────────────────────────────────────────────────────────────
// Keep it true: every claim maps to src/lib/resume.ts or something on the site.

export const SURFACE_LINE = 'Still finding out how deep this goes, and how high.'

export const COPY = {
  orbit: {
    heading: 'In orbit, the math keeps moving',
    body:
      'Eight equations, each fed a clock: lines weave, petals bloom and fractals swirl. ' +
      'The names and formulas sit under each one.',
  },
  clouds: {
    heading: 'Up here, I make games',
    body:
      'Puzzles that teach a min cut or a mixed strategy, a falling-block game over a ridge-and-sky backdrop, ' +
      'a surfing game in C++ and WebAssembly, and an NBA auto-battler. The Theater stages all of them.',
  },
  space: {
    heading: 'Out where it gets quiet',
    body:
      'The questions I keep coming back to: how a game teaches without saying so, ' +
      'and how to measure whether a change made anything better.',
  },
  sunlit: { heading: 'Near the surface: selected work' },
  twilight: { heading: 'Ten years, in the half-light' },
  midnight: { heading: 'Deeper: what I am building lately' },
  abyss: { heading: 'You reached the floor', body: 'Thanks for coming all the way down. Say hello.' },
} as const

// ── Copy colours ────────────────────────────────────────────────────────────

export type Tone = { fg: string; body: string; muted: string; accent: string; rule: string }

// Ink for the light sky by day; cream for the deep, for space and for night.
export const TONES: Record<'ink' | 'light', Tone> = {
  ink: { fg: '#101B2B', body: '#1F2A38', muted: '#2C3644', accent: '#6E4C17', rule: 'rgba(16, 27, 43, 0.35)' },
  light: { fg: '#F4EFE4', body: '#E9E3D6', muted: '#DAD4C8', accent: '#E0BC7C', rule: 'rgba(233, 227, 214, 0.45)' },
}

export function toneFor(zone: Zone, night: boolean): Tone {
  return TONES[night || zone.dayText === 'light' ? 'light' : 'ink']
}
