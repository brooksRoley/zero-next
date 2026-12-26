import { describe, it, expect } from 'vitest'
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
  type Point,
} from 'src/lib/mathCurves'

const TAU = Math.PI * 2
const close = (a: Point, b: Point, digits = 9) => {
  expect(a[0]).toBeCloseTo(b[0], digits)
  expect(a[1]).toBeCloseTo(b[1], digits)
}

// The home page's low-orbit gallery draws these with a clock fed in. Each test
// pins the textbook property the figure depends on, so a typo in a formula
// shows up here rather than as a figure that quietly looks wrong.
describe('parametric curves', () => {
  it('a Lissajous figure with whole-number frequencies closes after one turn', () => {
    for (const delta of [0, 0.7, 2]) close(lissajous(0, 3, 4, delta), lissajous(TAU, 3, 4, delta))
  })

  it('a Lissajous figure stays inside its A × B box', () => {
    const pts = sampleCurve((s) => lissajous(s, 13, 17, 0.4, 2, 3), TAU, 2000)
    for (const [x, y] of pts) {
      expect(Math.abs(x)).toBeLessThanOrEqual(2)
      expect(Math.abs(y)).toBeLessThanOrEqual(3)
    }
  })

  it('a rose has unit radius at most, and k = 3 gives three petals', () => {
    for (let th = 0; th < TAU; th += 0.01) expect(Math.abs(rose(th, 2.7, 1.3))).toBeLessThanOrEqual(1)
    // Petal tips are where |r| = 1: for cos(3θ) that is every π/3 over [0, π), three distinct tips.
    const tips = [0, Math.PI / 3, (2 * Math.PI) / 3].map((th) => Math.abs(rose(th, 3, 0)))
    tips.forEach((r) => expect(r).toBeCloseTo(1))
  })

  it('the superformula with m = 4 and every n = 2 is the unit circle', () => {
    for (let th = 0; th < TAU; th += 0.1) expect(superformula(th, 4, 2, 2, 2)).toBeCloseTo(1, 12)
  })

  it('the superformula has m-fold symmetry', () => {
    const m = 6
    for (let th = 0; th < TAU; th += 0.13) {
      expect(superformula(th + TAU / m, m, 0.5, 1.7, 1.7)).toBeCloseTo(superformula(th, m, 0.5, 1.7, 1.7), 9)
    }
  })

  it('a hypotrochoid starts at R − r + d and closes after its period', () => {
    close(hypotrochoid(0, 5, 3, 2), [4, 0])
    close(hypotrochoid(trochoidPeriod(5, 3), 5, 3, 2), hypotrochoid(0, 5, 3, 2), 6)
  })

  it('an epitrochoid starts at R + r − d and closes after its period', () => {
    close(epitrochoid(0, 7, 3, 1.5), [8.5, 0])
    close(epitrochoid(trochoidPeriod(7, 3), 7, 3, 1.5), epitrochoid(0, 7, 3, 1.5), 6)
  })

  it('a trochoid needs 2π · r / gcd(R, r) to close', () => {
    expect(trochoidPeriod(5, 3)).toBeCloseTo(6 * Math.PI)
    expect(trochoidPeriod(6, 2)).toBeCloseTo(TAU)
  })
})

describe('fields and fractals', () => {
  it('plasma stays within [−3, 3]', () => {
    for (let x = -6; x <= 6; x += 0.7) {
      for (let y = -6; y <= 6; y += 0.7) {
        const v = plasma(x, y, 2.3)
        expect(v).toBeGreaterThanOrEqual(-3)
        expect(v).toBeLessThanOrEqual(3)
      }
    }
  })

  it('a Julia orbit that never leaves the disc counts as inside; one far outside escapes at once', () => {
    expect(juliaEscape(0, 0, 0, 0, 50)).toBe(50) // c = 0: 0 stays 0
    expect(juliaEscape(0.5, 0, 0, 0, 50)).toBe(50) // |z| < 1 shrinks toward 0
    expect(juliaEscape(3, 0, 0, 0, 50)).toBeLessThan(1)
  })

  it('escape counts rise toward the edge of the set', () => {
    // For c = 0 the set is the unit disc: points just outside take longer than points far away.
    expect(juliaEscape(1.01, 0, 0, 0, 200)).toBeGreaterThan(juliaEscape(1.5, 0, 0, 0, 200))
  })

  it('c walks a circle of radius r', () => {
    for (const t of [0, 1, 4]) expect(Math.hypot(...juliaC(t, 0.7885))).toBeCloseTo(0.7885)
  })

  it('the Clifford attractor stays inside |x| ≤ 1 + |c|, |y| ≤ 1 + |d|', () => {
    let p: Point = [0.1, 0.1]
    for (let i = 0; i < 20000; i++) {
      p = clifford(p, -1.4, 1.6, 1.0, 0.7)
      expect(Math.abs(p[0])).toBeLessThanOrEqual(2)
      expect(Math.abs(p[1])).toBeLessThanOrEqual(1.7)
    }
  })
})

describe('drawing helpers', () => {
  it('samples n + 1 points from start to end and measures their extent', () => {
    const pts = sampleCurve((s) => [s, -2 * s], 3, 6)
    expect(pts).toHaveLength(7)
    close(pts[6], [3, -6])
    expect(extent(pts)).toBe(6)
  })

  it('smoothstep runs 0 to 1 and clamps', () => {
    expect(smoothstep(-1)).toBe(0)
    expect(smoothstep(0.5)).toBe(0.5)
    expect(smoothstep(2)).toBe(1)
  })

  it('converts HSL to RGB', () => {
    expect(hslToRgb(0, 1, 0.5)).toEqual([255, 0, 0])
    expect(hslToRgb(120, 1, 0.5)).toEqual([0, 255, 0])
    expect(hslToRgb(240, 1, 0.5)).toEqual([0, 0, 255])
    expect(hslToRgb(0, 0, 1)).toEqual([255, 255, 255])
  })
})

describe('the gallery', () => {
  const formula = (id: string) => CURVES.find((c) => c.id === id)!.formula

  it('shows each family Brooks asked for, once, with a formula', () => {
    expect(CURVES.map((c) => c.id)).toEqual([
      'lissajous',
      'rose',
      'superformula',
      'hypotrochoid',
      'epitrochoid',
      'plasma',
      'julia',
      'clifford',
    ])
    for (const c of CURVES) expect(c.formula.length).toBeGreaterThan(5)
  })

  // The printed formulas once said "+ t" over figures that ran at other speeds.
  // These hold each one to the constants the drawing uses.
  it('prints the rates the figures run at', () => {
    expect(PARAMS.lissajous.rate).toBe(0.5)
    expect(formula('lissajous')).toBe('x = sin(3s + 0.5t), y = sin(4s)')
    expect(formula('rose')).toContain('cos(kθ + 0.7t)')
    expect(formula('plasma')).toBe('sin(x + t) + sin(y + t) + sin(√(x² + y²) − t)')
    expect(formula('julia')).toBe('z → z² + c, c = 0.79·e^(0.15it)')
  })

  it('prints exponents as exponents, not as squared subscripts', () => {
    expect(formula('superformula')).toContain('|cos(mθ/4)|^1.7 + |sin(mθ/4)|^1.7')
    expect(formula('superformula')).not.toMatch(/ⁿ/)
  })

  it('prints spirograph equations that match the functions drawn', () => {
    expect(formula('hypotrochoid')).toBe('x = 2cos θ + d cos(2θ/3), y = 2sin θ − d sin(2θ/3)')
    expect(formula('epitrochoid')).toBe('x = 10cos θ − d cos(10θ/3), y = 10sin θ − d sin(10θ/3)')
    for (const th of [0.3, 1.7, 4]) {
      const d = 2.2
      close(hypotrochoid(th, PARAMS.hypotrochoid.R, PARAMS.hypotrochoid.r, d), [
        2 * Math.cos(th) + d * Math.cos((2 * th) / 3),
        2 * Math.sin(th) - d * Math.sin((2 * th) / 3),
      ])
      close(epitrochoid(th, PARAMS.epitrochoid.R, PARAMS.epitrochoid.r, d), [
        10 * Math.cos(th) - d * Math.cos((10 * th) / 3),
        10 * Math.sin(th) - d * Math.sin((10 * th) / 3),
      ])
    }
  })

  it('prints the attractor with the constants it runs on', () => {
    expect(formula('clifford')).toBe('x′ = sin(ay) + cos(ax), y′ = sin(bx) + 0.7 cos(by)')
    const p: Point = [0.2, -0.1]
    const [a, b] = [-1.4, 1.6]
    const next = clifford(p, a, b, PARAMS.clifford.c, PARAMS.clifford.d)
    close(next, [Math.sin(a * p[1]) + Math.cos(a * p[0]), Math.sin(b * p[0]) + 0.7 * Math.cos(b * p[1])])
  })
})
