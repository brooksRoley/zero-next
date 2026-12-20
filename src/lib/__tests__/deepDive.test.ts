import { describe, it, expect } from 'vitest'
import {
  altitudeAt,
  BOTTOM,
  colorAt,
  contrast,
  hexToRgb,
  metresAt,
  readout,
  scenery,
  SKY_ZONES,
  TEXT_REACH,
  TONES,
  toneFor,
  TOP,
  zoneAt,
  ZONES,
  worstContrast,
} from 'src/lib/deepDive'
import { railFraction } from 'src/components/DepthGauge'

// The home page's dive (2026-12-01). The copy sits straight on the drawn world,
// with no card behind it, so the colours are the accessibility: every line of
// copy must meet WCAG AA against the sky or sea at every altitude it can reach.
describe('copy stays readable over the world', () => {
  for (const night of [false, true]) {
    for (const zone of ZONES) {
      it(`${zone.name} by ${night ? 'night' : 'day'} meets 4.5:1 across its reach`, () => {
        const tone = toneFor(zone, night)
        const { ratio, at } = worstContrast(
          [tone.fg, tone.body, tone.muted].map(hexToRgb),
          (z) => colorAt(z, night),
          zone.altitude - TEXT_REACH,
          zone.altitude + TEXT_REACH,
          0.01,
        )
        expect(ratio, `worst at altitude ${at.toFixed(2)}`).toBeGreaterThanOrEqual(4.5)
      })
    }
  }

  it('the accent (link underline on hover) is at least 3:1 where it is used', () => {
    for (const night of [false, true]) {
      for (const zone of ZONES) {
        const tone = toneFor(zone, night)
        expect(contrast(hexToRgb(tone.accent), colorAt(zone.altitude, night)), zone.id).toBeGreaterThanOrEqual(3)
      }
    }
  })

  it('night copy is always light', () => {
    for (const zone of ZONES) expect(toneFor(zone, true)).toBe(TONES.light)
  })
})

describe('the world', () => {
  it('gets darker the deeper you go, and the higher you climb past the clouds', () => {
    const lum = (z: number) => contrast(colorAt(z, false), [0, 0, 0])
    for (let z = -0.1; z > -5; z -= 0.1) expect(lum(z)).toBeLessThanOrEqual(lum(z + 0.1) + 1e-9)
    for (let z = 1.6; z < 3.6; z += 0.1) expect(lum(z + 0.1)).toBeLessThanOrEqual(lum(z) + 1e-9)
  })

  it('zones run top to bottom with the surface in the middle', () => {
    const alts = ZONES.map((z) => z.altitude)
    expect([...alts].sort((a, b) => b - a)).toEqual(alts)
    expect(zoneAt(0).id).toBe('surface')
    expect(TOP).toBeGreaterThan(0)
    expect(BOTTOM).toBeLessThan(0)
  })

  it('stars only in space, light rays only near the surface, glow only in the dark', () => {
    expect(scenery(0.2).stars).toBe(0)
    expect(scenery(2.6).stars).toBe(1)
    expect(scenery(-0.05).rays).toBeGreaterThan(0.9)
    expect(scenery(-2).rays).toBe(0)
    expect(scenery(-1).glow).toBe(0)
    expect(scenery(-3.5).glow).toBe(1)
    expect(scenery(1.2).clouds).toBe(1)
    expect(scenery(-1).clouds).toBe(0)
  })
})

describe('scroll to altitude', () => {
  const h = 800
  const centers = ZONES.map((_, i) => h / 2 + i * h) // one screen per zone

  it('reads each zone’s altitude when it is centred', () => {
    ZONES.forEach((z, i) => expect(altitudeAt(centers[i], centers, h)).toBeCloseTo(z.altitude))
  })

  it('interpolates between zones and keeps going past either end', () => {
    const mid = altitudeAt((centers[3] + centers[4]) / 2, centers, h)
    expect(mid).toBeCloseTo((ZONES[3].altitude + ZONES[4].altitude) / 2)
    expect(altitudeAt(centers[0] - h, centers, h)).toBeCloseTo(TOP + 1)
    expect(altitudeAt(centers[centers.length - 1] + h, centers, h)).toBeCloseTo(BOTTOM - 1)
  })

  it('before the sky mounts, the first section measured is the surface', () => {
    const sky = SKY_ZONES.length
    const surfaceDown = centers.slice(sky).map((c) => c - sky * h)
    expect(ZONES[sky].id).toBe('surface')
    expect(altitudeAt(surfaceDown[0], surfaceDown, h)).toBeCloseTo(ZONES[sky].altitude)
  })
})

describe('the depth gauge', () => {
  it('reads metres the way the labels on the page do', () => {
    expect(readout(0.22)).toBe('at the surface')
    expect(metresAt(-1)).toBe(-100)
    expect(metresAt(-2)).toBe(-600)
    expect(readout(-3)).toBe('2.5 km deep')
    expect(readout(-4)).toBe('5.0 km deep')
    expect(readout(1.3)).toBe('2.0 km up')
    expect(readout(2.6)).toBe('100 km up')
    expect(readout(3.6)).toBe('400 km up')
  })

  it('moves monotonically with altitude', () => {
    for (let z = -5; z < 3.8; z += 0.05) expect(metresAt(z + 0.05)).toBeGreaterThanOrEqual(metresAt(z))
  })

  it('puts the top zone at the top of the rail and the floor at the bottom', () => {
    expect(railFraction(TOP)).toBe(0)
    expect(railFraction(BOTTOM)).toBe(1)
    expect(railFraction(99)).toBe(0)
  })
})
