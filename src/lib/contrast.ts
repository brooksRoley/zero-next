// WCAG 2.x contrast, shared by the home page's dive and the games' HUDs.
// Pure and dependency-free so a test can sweep any moving background.

export type RGB = [number, number, number]

/** WCAG relative luminance. */
export function luminance([r, g, b]: RGB): number {
  const lin = (c: number) => {
    const s = c / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
}

/** WCAG contrast ratio between two colours, 1 to 21. */
export function contrast(a: RGB, b: RGB): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

/**
 * The lowest contrast of `fg` against a background that changes with position,
 * and where it happens. Samples `from`, `from + step`, ... and always `to`
 * itself, so a short final step cannot hide the end of the range. `fg` may be a
 * single colour or a list (the worst of all of them is reported).
 */
export function worstContrast(
  fg: RGB | RGB[],
  bgAt: (position: number) => RGB,
  from: number,
  to: number,
  step: number,
): { ratio: number; at: number } {
  if (!(step > 0)) throw new RangeError('step must be positive')
  if (to < from) throw new RangeError('to must not be less than from')
  const colours = Array.isArray(fg[0]) ? (fg as RGB[]) : [fg as RGB]
  let ratio = Infinity
  let at = from
  const n = Math.floor((to - from) / step + 1e-9)
  for (let i = 0; i <= n + 1; i++) {
    const pos = i <= n ? from + i * step : to
    if (i === n + 1 && pos <= from + n * step + 1e-9) break
    const bg = bgAt(pos)
    for (const c of colours) {
      const r = contrast(c, bg)
      if (r < ratio) {
        ratio = r
        at = pos
      }
    }
  }
  return { ratio, at }
}
