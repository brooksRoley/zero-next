// The equations in the home page's space zone (2026-12-20). Each one is fed a
// clock t, in seconds, so the figure weaves, blooms or swirls without ever
// repeating a frame exactly. This file is the math only: pure, and tested in
// __tests__/mathCurves.test.ts. Drawing lives in src/components/EquationSky.tsx.

export type Point = [number, number]

const TAU = Math.PI * 2

// ── Lissajous curves ────────────────────────────────────────────────────────
// x = A sin(a s + δ), y = B sin(b s). Shifting δ with time turns a flat figure
// into what reads as a rotating ribbon.

export function lissajous(s: number, a: number, b: number, delta: number, A = 1, B = 1): Point {
  return [A * Math.sin(a * s + delta), B * Math.sin(b * s)]
}

// ── Polar rose ──────────────────────────────────────────────────────────────
// r(θ) = cos(kθ + t). Integer k gives k petals (odd) or 2k (even).

export function rose(theta: number, k: number, t: number): number {
  return Math.cos(k * theta + t)
}

// ── Gielis superformula ─────────────────────────────────────────────────────
// r(θ) = (|cos(mθ/4)/a|^n2 + |sin(mθ/4)/b|^n3)^(-1/n1). With m = 4 and every
// n = 2 it is the unit circle; small n1 sharpens petals into stars.

export function superformula(theta: number, m: number, n1: number, n2: number, n3: number, a = 1, b = 1): number {
  const c = Math.abs(Math.cos((m * theta) / 4) / a) ** n2
  const s = Math.abs(Math.sin((m * theta) / 4) / b) ** n3
  const sum = c + s
  return sum === 0 ? 0 : sum ** (-1 / n1)
}

// ── Spirographs ─────────────────────────────────────────────────────────────
// A pen at distance d from the centre of a circle of radius r rolling inside
// (hypotrochoid) or outside (epitrochoid) a fixed circle of radius R.

export function hypotrochoid(theta: number, R: number, r: number, d: number): Point {
  const k = (R - r) / r
  return [(R - r) * Math.cos(theta) + d * Math.cos(k * theta), (R - r) * Math.sin(theta) - d * Math.sin(k * theta)]
}

export function epitrochoid(theta: number, R: number, r: number, d: number): Point {
  const k = (R + r) / r
  return [(R + r) * Math.cos(theta) - d * Math.cos(k * theta), (R + r) * Math.sin(theta) - d * Math.sin(k * theta)]
}

function gcd(a: number, b: number): number {
  return b === 0 ? a : gcd(b, a % b)
}

/** The angle a trochoid with whole-number radii needs to close: 2π · r / gcd(R, r). */
export function trochoidPeriod(R: number, r: number): number {
  return (TAU * r) / gcd(Math.round(R), Math.round(r))
}

// ── Plasma ──────────────────────────────────────────────────────────────────
// v(x, y, t) = sin(x + t) + sin(y + t) + sin(√(x² + y²) − t), in [-3, 3].
// Mapped onto a turning hue it gives the breathing colour field.

export function plasma(x: number, y: number, t: number): number {
  return Math.sin(x + t) + Math.sin(y + t) + Math.sin(Math.sqrt(x * x + y * y) - t)
}

// ── Julia sets ──────────────────────────────────────────────────────────────
// Iterate z → z² + c. The count before |z| passes 2 colours the point; points
// that never escape are in the set. A smooth count avoids hard colour bands.

/** Smooth escape count for z₀ = (zx, zy) under z → z² + c, or `maxIter` if it never escapes. */
export function juliaEscape(zx: number, zy: number, cx: number, cy: number, maxIter: number): number {
  let x = zx
  let y = zy
  for (let i = 0; i < maxIter; i++) {
    const x2 = x * x
    const y2 = y * y
    if (x2 + y2 > 4) {
      // Fractional part from how far past the bailout radius the point landed.
      const nu = Math.log2(Math.log2(x2 + y2) / 2)
      return Math.max(0, i + 1 - nu)
    }
    y = 2 * x * y + cy
    x = x2 - y2 + cx
  }
  return maxIter
}

/** c = r · e^{it}: walking c around a circle makes the Julia set swirl and morph. */
export function juliaC(t: number, r = 0.7885): Point {
  return [r * Math.cos(t), r * Math.sin(t)]
}

// ── Clifford attractor ──────────────────────────────────────────────────────
// x' = sin(a y) + c cos(a x), y' = sin(b x) + d cos(b y). Chaotic, bounded by
// |x| ≤ 1 + |c| and |y| ≤ 1 + |d|, and it never repeats.

export function clifford([x, y]: Point, a: number, b: number, c: number, d: number): Point {
  return [Math.sin(a * y) + c * Math.cos(a * x), Math.sin(b * x) + d * Math.cos(b * y)]
}

// ── Helpers for drawing ─────────────────────────────────────────────────────

/** Sample a parametric curve at `n + 1` evenly spaced points over [0, span]. */
export function sampleCurve(fn: (s: number) => Point, span: number, n: number): Point[] {
  const pts: Point[] = []
  for (let i = 0; i <= n; i++) pts.push(fn((span * i) / n))
  return pts
}

/** Largest |x| or |y| among points, so a figure can be scaled to fit its tile. */
export function extent(points: Point[]): number {
  let m = 0
  for (const [x, y] of points) m = Math.max(m, Math.abs(x), Math.abs(y))
  return m
}

/** Smooth 0→1→0 blend used to morph between whole-number parameters. */
export function smoothstep(x: number): number {
  const t = Math.max(0, Math.min(1, x))
  return t * t * (3 - 2 * t)
}

/** HSL (h in degrees, s and l in 0–1) to 0–255 RGB. */
export function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const k = (n: number) => (n + h / 30) % 12
  const a = s * Math.min(l, 1 - l)
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1))
  return [Math.round(f(0) * 255), Math.round(f(8) * 255), Math.round(f(4) * 255)]
}

// ── The gallery ─────────────────────────────────────────────────────────────

export type CurveId =
  | 'lissajous'
  | 'rose'
  | 'superformula'
  | 'hypotrochoid'
  | 'epitrochoid'
  | 'plasma'
  | 'julia'
  | 'clifford'

// The constants each tile runs with. The printed formulas below are built from
// these, so a figure and the equation under it can't drift apart (a draft once
// printed "+ t" over a figure that ran at half that speed).
export const PARAMS = {
  lissajous: { a: 3, b: 4, rate: 0.5 },
  rose: { rate: 0.7, kMin: 1, kMax: 4 },
  superformula: { n2: 1.7, n3: 1.7, mMin: 3, mMax: 8 },
  hypotrochoid: { R: 5, r: 3, dMin: 1, dMax: 5 },
  epitrochoid: { R: 7, r: 3, dMin: 0.6, dMax: 3.2 },
  plasma: { rate: 1 },
  julia: { radius: 0.7885, rate: 0.15 },
  clifford: { c: 1, d: 0.7 },
} as const

/** A coefficient as printed: "t" for 1, "0.5t" for 0.5. */
const coef = (k: number, v: string) => (k === 1 ? v : `${k}${v}`)

const trochoidFormula = (outer: number, r: number, sign: '+' | '−') =>
  `x = ${outer}cos θ ${sign} d cos(${outer}θ/${r}), y = ${outer}sin θ − d sin(${outer}θ/${r})`

const P = PARAMS

/** What each tile is called and the equation printed under it (plain text, read by screen readers). */
export const CURVES: readonly { id: CurveId; name: string; formula: string }[] = [
  {
    id: 'lissajous',
    name: 'Lissajous',
    formula: `x = sin(${P.lissajous.a}s + ${coef(P.lissajous.rate, 't')}), y = sin(${P.lissajous.b}s)`,
  },
  {
    id: 'rose',
    name: 'Polar rose',
    formula: `r = cos(kθ + ${coef(P.rose.rate, 't')}), k drifting ${P.rose.kMin} to ${P.rose.kMax}`,
  },
  {
    id: 'superformula',
    name: 'Superformula',
    formula: `r = (|cos(mθ/4)|^${P.superformula.n2} + |sin(mθ/4)|^${P.superformula.n3})^(−1/n₁), m ${P.superformula.mMin} to ${P.superformula.mMax}`,
  },
  {
    id: 'hypotrochoid',
    name: 'Hypotrochoid',
    formula: trochoidFormula(P.hypotrochoid.R - P.hypotrochoid.r, P.hypotrochoid.r, '+'),
  },
  {
    id: 'epitrochoid',
    name: 'Epitrochoid',
    formula: trochoidFormula(P.epitrochoid.R + P.epitrochoid.r, P.epitrochoid.r, '−'),
  },
  {
    id: 'plasma',
    name: 'Plasma',
    formula: `sin(x + ${coef(P.plasma.rate, 't')}) + sin(y + ${coef(P.plasma.rate, 't')}) + sin(√(x² + y²) − ${coef(P.plasma.rate, 't')})`,
  },
  {
    id: 'julia',
    name: 'Julia set',
    formula: `z → z² + c, c = ${P.julia.radius.toFixed(2)}·e^(${coef(P.julia.rate, 'it')})`,
  },
  {
    id: 'clifford',
    name: 'Clifford attractor',
    formula: `x′ = sin(ay) + ${P.clifford.c === 1 ? '' : P.clifford.c + ' '}cos(ax), y′ = sin(bx) + ${P.clifford.d} cos(by)`,
  },
]
