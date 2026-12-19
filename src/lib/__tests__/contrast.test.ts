import { describe, it, expect } from 'vitest'
import { contrast, luminance, worstContrast, type RGB } from 'src/lib/contrast'
import * as deepDive from 'src/lib/deepDive'

const BLACK: RGB = [0, 0, 0]
const WHITE: RGB = [255, 255, 255]

describe('contrast', () => {
  it('black on white is 21, identical colours are 1, and order does not matter', () => {
    expect(contrast(BLACK, WHITE)).toBeCloseTo(21, 10)
    expect(contrast(WHITE, BLACK)).toBeCloseTo(21, 10)
    expect(contrast([90, 120, 200], [90, 120, 200])).toBe(1)
  })

  it('luminance runs from 0 (black) to 1 (white)', () => {
    expect(luminance(BLACK)).toBe(0)
    expect(luminance(WHITE)).toBeCloseTo(1, 10)
  })

  it('deepDive still re-exports the same functions', () => {
    expect(deepDive.contrast).toBe(contrast)
    expect(deepDive.luminance).toBe(luminance)
    expect(deepDive.worstContrast).toBe(worstContrast)
  })
})

describe('worstContrast', () => {
  // Background fades from white (position 0) to black (position 1).
  const fade = (p: number): RGB => {
    const v = Math.round(255 * (1 - p))
    return [v, v, v]
  }

  it('reports the failing position for a deliberately bad pair', () => {
    // Mid-grey text on a white-to-black fade is worst where the background matches it.
    const grey: RGB = [128, 128, 128]
    const { ratio, at } = worstContrast(grey, fade, 0, 1, 0.01)
    expect(ratio).toBeLessThan(1.05)
    expect(at).toBeGreaterThan(0.48)
    expect(at).toBeLessThan(0.52)
  })

  it('takes the worst over a list of text colours', () => {
    const single = worstContrast(BLACK, () => WHITE, 0, 1, 0.5)
    expect(single.ratio).toBeCloseTo(21, 10)
    const both = worstContrast([BLACK, [250, 250, 250]], () => WHITE, 0, 1, 0.5)
    expect(both.ratio).toBeLessThan(1.1)
  })

  it('includes both ends of the range, even when the step does not divide it', () => {
    const seen: number[] = []
    worstContrast(BLACK, (p) => (seen.push(p), WHITE), 0, 1, 0.3)
    expect(seen[0]).toBe(0)
    expect(seen[seen.length - 1]).toBe(1)
    expect(seen).toHaveLength(5) // 0, 0.3, 0.6, 0.9, 1
  })

  it('samples a single position when from equals to, and does not repeat the last one', () => {
    const seen: number[] = []
    worstContrast(BLACK, (p) => (seen.push(p), WHITE), 2, 2, 0.5)
    expect(seen).toEqual([2])
    const exact: number[] = []
    worstContrast(BLACK, (p) => (exact.push(p), WHITE), 0, 1, 0.5)
    expect(exact).toEqual([0, 0.5, 1])
  })

  it('finds a failure that sits only at the very end of the range', () => {
    const bgAt = (p: number): RGB => (p >= 1 ? BLACK : WHITE)
    const { ratio, at } = worstContrast(BLACK, bgAt, 0, 1, 0.3)
    expect(ratio).toBe(1)
    expect(at).toBe(1)
  })

  it('rejects a step that cannot advance and a backwards range', () => {
    expect(() => worstContrast(BLACK, () => WHITE, 0, 1, 0)).toThrow(RangeError)
    expect(() => worstContrast(BLACK, () => WHITE, 0, 1, -0.1)).toThrow(RangeError)
    expect(() => worstContrast(BLACK, () => WHITE, 1, 0, 0.1)).toThrow(RangeError)
  })
})
