import { describe, it, expect } from 'vitest'
import { SKY_STOPS } from 'src/components/games/cloudfall/paint'
import { hexToRgb, mix } from 'src/lib/deepDive'
import { worstContrast, type RGB } from 'src/lib/contrast'
import tailwind from '../../../../../tailwind.config'

// Cloudfall's page text sits either straight on the sky backdrop (the eyebrow
// line) or on a white/90 card that lets the sky show through (stats, labels,
// the note, the game-over card). The sky is a vertical gradient, so the
// background under a given line depends on where on the page it lands: sweep
// the whole gradient with the same helper the home page uses.
const ink = (tailwind.theme!.extend!.colors as { ink: Record<string, string> }).ink

function skyAt(y: number): RGB {
  const stops = SKY_STOPS
  for (let i = 1; i < stops.length; i++) {
    if (y <= stops[i][0]) {
      const [a, ca] = stops[i - 1]
      const [b, cb] = stops[i]
      return mix(hexToRgb(ca), hexToRgb(cb), (y - a) / (b - a))
    }
  }
  return hexToRgb(stops[stops.length - 1][1])
}

// `bg-white/90` over the sky.
const cardAt = (y: number): RGB => mix(skyAt(y), [255, 255, 255], 0.9)

describe('Cloudfall text stays readable over the moving backdrop', () => {
  it('the eyebrow line (ink-700, directly on the sky) meets 4.5:1 at every height', () => {
    const { ratio, at } = worstContrast(hexToRgb(ink[700]), skyAt, 0, 1, 0.01)
    expect(ratio, `worst at ${at}`).toBeGreaterThanOrEqual(4.5)
  })

  it('card text (ink-600 labels, ink-800 body, ink-950 headings) meets 4.5:1 over any sky', () => {
    const text = [ink[600], ink[800], ink[950]].map(hexToRgb)
    const { ratio, at } = worstContrast(text, cardAt, 0, 1, 0.01)
    expect(ratio, `worst at ${at}`).toBeGreaterThanOrEqual(4.5)
  })
})
