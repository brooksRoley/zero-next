// The home page as floors of one structure (2026-12-25; the drawn sea of
// 2026-12-01 is gone, see docs/isometric-world.md). This file is the model,
// pure and tested: the zones, their order on the page, the altitude for a
// scroll position, what the depth gauge reads, and the zone copy.
//
// Altitude is measured in floors: 0 is the surface, positive is up.
import type { RGB } from 'src/lib/contrast'

export type ZoneId = 'space' | 'clouds' | 'surface' | 'sunlit' | 'twilight' | 'midnight' | 'abyss'

export type Zone = {
  id: ZoneId
  /** Short name for the depth gauge. */
  name: string
  altitude: number
}

// Top to bottom, as the gauge draws them.
export const ZONES: readonly Zone[] = [
  { id: 'space', name: 'Space', altitude: 2.6 },
  { id: 'clouds', name: 'Cloud layer', altitude: 1.3 },
  { id: 'surface', name: 'Surface', altitude: 0 },
  { id: 'sunlit', name: 'Sunlit zone', altitude: -1 },
  { id: 'twilight', name: 'Twilight zone', altitude: -2 },
  { id: 'midnight', name: 'Midnight zone', altitude: -3 },
  { id: 'abyss', name: 'The floor', altitude: -4 },
]

export const TOP = ZONES[0].altitude
export const BOTTOM = ZONES[ZONES.length - 1].altitude

export const ZONE_BY_ID = Object.fromEntries(ZONES.map((z) => [z.id, z])) as Record<ZoneId, Zone>

/**
 * The order the zones come in the page: the surface first, down to the floor,
 * then the climb. Why the sky is last: src/pages/index.tsx.
 */
export const PAGE_ORDER: readonly ZoneId[] = ['surface', 'sunlit', 'twilight', 'midnight', 'abyss', 'clouds', 'space']

/** The zones above the surface. Going between these and the dive is a cut, not a scroll. */
export const isSky = (id: ZoneId): boolean => ZONE_BY_ID[id].altitude > 0

// ── Colour helpers ──────────────────────────────────────────────────────────
// Shared with the games' HUD contrast tests.

export type { RGB }

export function hexToRgb(hex: string): RGB {
  const n = parseInt(hex.replace('#', ''), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

export function mix(a: RGB, b: RGB, t: number): RGB {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
}

// The WCAG helpers live in contrast.ts so game HUDs share them; re-exported here.
export { luminance, contrast, worstContrast } from 'src/lib/contrast'

// ── Scroll → altitude ───────────────────────────────────────────────────────

/**
 * The altitude for a scroll position. `centers` are the y-coordinates of each
 * zone's middle, in PAGE_ORDER; `viewCenter` is the viewport's middle in the
 * same frame. Between two neighbouring floors the altitude moves linearly.
 * Between the floor and the clouds it cuts over halfway, so the gauge never
 * sweeps past zones that are not there. Past either end it holds.
 */
export function altitudeAt(viewCenter: number, centers: readonly number[]): number {
  const zones = PAGE_ORDER.map((id) => ZONE_BY_ID[id])
  const n = Math.min(centers.length, zones.length)
  if (n === 0 || viewCenter <= centers[0]) return zones[0].altitude
  for (let i = 1; i < n; i++) {
    if (viewCenter > centers[i]) continue
    const [a, b] = [zones[i - 1], zones[i]]
    const t = (viewCenter - centers[i - 1]) / (centers[i] - centers[i - 1] || 1)
    if (isSky(a.id) !== isSky(b.id)) return t < 0.5 ? a.altitude : b.altitude
    return a.altitude + (b.altitude - a.altitude) * t
  }
  return zones[n - 1].altitude
}

/** The zone nearest an altitude. */
export function zoneAt(altitude: number): Zone {
  return ZONES.reduce((best, z) => (Math.abs(z.altitude - altitude) < Math.abs(best.altitude - altitude) ? z : best))
}

// ── The gauge ───────────────────────────────────────────────────────────────

// Altitude (floors) → metres. Zone centres sit in the middle of the real
// ocean zones (sunlit 0–200 m, twilight 200–1,000 m, midnight 1,000–4,000 m,
// abyss 4,000–6,000 m); cloud near 2 km; space at the Kármán line, 100 km.
const GAUGE: [number, number][] = [
  [2.6, 100_000],
  [1.9, 12_000],
  [1.3, 2_000],
  [0, 0],
  [-1, -100],
  [-2, -600],
  [-3, -2_500],
  [-4, -5_000],
]

/** Metres above (positive) or below (negative) the sea at an altitude. */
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

// ── Copy ────────────────────────────────────────────────────────────────────
// Keep it true: every claim maps to src/lib/resume.ts or something on the site.

export const SURFACE_LINE = 'Still finding out how deep this goes, and how high.'

export const COPY = {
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
    gallery: 'And eight equations for company, each fed a clock, so they weave, bloom and swirl on their own.',
  },
  sunlit: { heading: 'Near the surface: selected work' },
  twilight: { heading: 'Ten years, in the half-light' },
  midnight: { heading: 'Deeper: what I am building lately' },
  abyss: { heading: 'You reached the floor', body: 'Thanks for coming all the way down. Say hello.' },
} as const
