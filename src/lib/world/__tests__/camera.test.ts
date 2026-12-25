import { describe, expect, it } from 'vitest'
import { EASING } from 'src/lib/ui/tactile'
import { anchorFor, cameraFor, curve, isCrowded, remaining, unitFor } from 'src/lib/world/camera'
import { project } from 'src/lib/world/iso'

const ease = curve(EASING.weighted)

describe('the camera', () => {
  it('reads the house easing token', () => {
    expect([ease(-1), ease(0), ease(1), ease(2)]).toEqual([0, 0, 1, 1])
    expect(ease(0.5)).toBeCloseTo(0.5, 5) // this curve is symmetric
    expect(ease(0.2)).toBeLessThan(0.1) // and starts slowly
    expect(curve('cubic-bezier(0, 0, 1, 1)')(0.3)).toBeCloseTo(0.3, 5)
  })

  it('puts the character exactly where it aims', () => {
    const [w, h, unit] = [1440, 900, 42]
    const point = { x: 3, y: -8, z: 5 }
    const at = { x: 120, y: 480 }
    const [p, c] = [project(point, unit), project(cameraFor(point, at, w, h, unit), unit)]
    expect(w / 2 + p.x - c.x).toBeCloseTo(at.x)
    expect(h / 2 + p.y - c.y).toBeCloseTo(at.y)
  })

  it.each([1024, 1152, 1280, 1440, 1920, 2560])('keeps the character on screen, in the margin, at %ipx', (w) => {
    const h = 800
    const unit = unitFor(w, h)
    for (const progress of [0, 1]) {
      const page = anchorFor(w, h, 'page', progress)
      expect(page.x).toBeGreaterThan(unit * 0.4)
      expect(page.y - unit * 1.4).toBeGreaterThan(64)
      expect(page.y).toBeLessThan(h - unit)
      if (w >= 1280) {
        // Right of the widest column (5vw + 1024px) and left of the home gauge's label (125px in).
        expect(page.x - unit * 0.65).toBeGreaterThanOrEqual(w * 0.05 + 1015)
        expect(page.x + unit * 0.65).toBeLessThanOrEqual(w - 125)
        expect(isCrowded(w, unit, page, 'page')).toBe(false)
        const inset = Math.max(32, Math.min(96, w * 0.04))
        expect(anchorFor(w, h, 'stage', progress).x + unit * 0.35).toBeLessThan(inset)
      } else if (!isCrowded(w, unit, page, 'page')) {
        // Clear of the centred column, or else drawn so that text can cross it.
        expect(page.x + unit * 0.65).toBeLessThanOrEqual((w - 1024) / 2 + 24)
      }
    }
  })

  it('bends an interrupted pan with no jump in place or pace', () => {
    // From 0 to 10 at t=0, then on to -5 at t=250.
    const at = (t: number, second: boolean) => {
      const shifts = [{ delta: [-10], start: 0 }, ...(second ? [{ delta: [15], start: 250 }] : [])]
      return (second ? -5 : 10) + remaining(shifts, t, 500, ease, 1)[0]
    }
    expect(at(250, true)).toBeCloseTo(at(250, false))
    expect(at(251, true) - at(250, true)).toBeCloseTo(at(250, false) - at(249, false), 1)
    expect(at(750, true)).toBe(-5)
  })
})
