import fs from 'fs'
import path from 'path'
import postcss from 'postcss'
import tailwindcss from 'tailwindcss'
import { describe, expect, it } from 'vitest'
import { contrast, luminance, type RGB } from 'src/lib/contrast'
import { INTERNAL_ROUTE_KEYS, ROUTES } from 'src/lib/routes'
import { CHAPTERS, CHAPTER_OF, SHADE, chapterFor, surfaceFor, type Chapter } from 'src/lib/world/chapters'

const css = fs.readFileSync(path.join(process.cwd(), 'src/styles/globals.css'), 'utf8')
const root = postcss.parse(css)
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as RGB
const triplet = (hex: string) => rgb(hex).join(' ')
const chapters = Object.values(CHAPTERS)
const TEXT = ['ink', 'body', 'muted', 'accent'] as const

/** The custom properties set by the top-level rules that list this selector. */
function vars(selector: string): Record<string, string> {
  const out: Record<string, string> = {}
  root.each((node) => {
    if (node.type !== 'rule' || !node.selectors.includes(selector)) return
    node.walkDecls(/^--/, (d) => {
      out[d.prop] = d.value
    })
  })
  return out
}

const surfaces = (c: Chapter) => ({ skyTop: c.sky[0], skyBottom: c.sky[1], top: c.top, left: c.left, right: c.right })

/** A surface at its darkest: under the overlay's corner and the vignette together. */
function shaded(hex: string, ink: string): RGB {
  const keep = (1 - SHADE.overlay) * (1 - SHADE.vignette)
  const i = rgb(ink)
  return rgb(hex).map((v, n) => v * keep + i[n] * (1 - keep)) as RGB
}

describe('chapter palettes', () => {
  it('every text colour clears AA on every surface, lit or at its darkest', () => {
    const short: string[] = []
    for (const c of chapters) {
      for (const [where, hex] of Object.entries(surfaces(c))) {
        for (const t of TEXT) {
          const ratio = Math.min(contrast(rgb(c[t]), rgb(hex)), contrast(rgb(c[t]), shaded(hex, c.ink)))
          if (ratio < 4.5) short.push(`${c.id} ${t} on ${where}: ${ratio.toFixed(2)}`)
        }
      }
    }
    expect(short).toEqual([])
  })

  it('surfaces are never dark and never fully saturated', () => {
    const saturation = (hex: string) => 1 - Math.min(...rgb(hex)) / Math.max(...rgb(hex))
    for (const c of chapters) {
      for (const [where, hex] of Object.entries(surfaces(c))) {
        expect(luminance(rgb(hex)), `${c.id} ${where} lightness`).toBeGreaterThan(0.4)
        expect(saturation(hex), `${c.id} ${where} saturation`).toBeLessThan(0.35)
      }
      expect(saturation(c.accent), `${c.id} accent`).toBeLessThan(0.8)
    }
  })

  it('light falls the same way in every chapter: top, then left, then right', () => {
    for (const c of chapters) {
      expect(luminance(rgb(c.top))).toBeGreaterThan(luminance(rgb(c.left)))
      expect(luminance(rgb(c.left))).toBeGreaterThan(luminance(rgb(c.right)))
    }
  })
})

describe('globals.css', () => {
  it('carries the same values as CHAPTERS', () => {
    for (const c of chapters) {
      expect(vars(`[data-chapter='${c.id}']`), c.id).toEqual({
        '--sky-top': c.sky[0],
        '--sky-bottom': c.sky[1],
        '--world-ground': triplet(c.sky[0]),
        '--world-top': triplet(c.top),
        '--world-left': triplet(c.left),
        '--world-right': triplet(c.right),
        '--world-ink': triplet(c.ink),
        '--world-body': triplet(c.body),
        '--world-muted': triplet(c.muted),
        '--world-accent': triplet(c.accent),
      })
    }
  })

  // The dark ramp as it was written in tailwind.config.js before it became variables.
  const HOUSE = {
    '--ink-50': '#FFFFFF', '--ink-100': '#F5F2ED', '--ink-200': '#DED9CE', '--ink-300': '#BCB8B3', '--ink-400': '#848D96', '--ink-500': '#5A687C',
    '--ink-600': '#2F3C50', '--ink-700': '#243145', '--ink-800': '#192739', '--ink-900': '#1A2638', '--ink-950': '#101B2B',
    '--brass-50': '#FAF3E9', '--brass-100': '#F4E6D1', '--brass-200': '#E9D6B9', '--brass-300': '#D8B783', '--brass-400': '#CDA35F', '--brass-500': '#C18E3D',
    '--brass-600': '#966F2F', '--brass-700': '#7C5B27', '--brass-800': '#684D21', '--brass-900': '#57411C', '--brass-950': '#312410',
    '--charcoal': '#262A30', '--white-text': '#FFFFFF',
  }

  it('leaves a stage and a plain page exactly the ramp they had', () => {
    const was = Object.fromEntries(Object.entries(HOUSE).map(([k, hex]) => [k, triplet(hex)]))
    for (const s of ["[data-surface='stage']", "[data-surface='plain']", "[data-tone='dark']"]) expect(vars(s), s).toEqual(was)
    expect(vars(':root')).toMatchObject(was)
  })

  // The site bar and the map dialog are light on every surface, a stage included.
  it.each(["[data-surface='page']", '.world-chrome'])('%s reads as text on ground whichever house classes it pairs', (selector) => {
    const flipped = vars(selector)
    // A step left behind would be dark on dark or light on light.
    expect(Object.keys(flipped).sort()).toEqual(Object.keys(HOUSE).sort())
    for (const c of chapters) {
      const world = vars(`[data-chapter='${c.id}']`)
      const at = (step: string) => world[flipped[step].slice(4, -1)].split(' ').map(Number) as RGB
      for (const t of ['--ink-50', '--ink-100', '--ink-200', '--ink-300', '--ink-400', '--ink-500', '--brass-300', '--brass-400', '--white-text']) {
        // ink-700 is an edge, and the hover ground of a row in the map.
        for (const g of ['--ink-700', '--ink-800', '--ink-900', '--ink-950', '--charcoal']) {
          expect(contrast(at(t), at(g)), `${c.id} ${t} on ${g}`).toBeGreaterThanOrEqual(4.5)
        }
      }
      // Solid brass buttons: text-ink-950 on bg-brass-*.
      for (const b of ['--brass-400', '--brass-500', '--brass-600']) {
        expect(contrast(at('--ink-950'), at(b)), `${c.id} button ${b}`).toBeGreaterThanOrEqual(4.5)
      }
    }
  })

  it('draws the light at the strength the contrast tests assume', () => {
    let light = ''
    root.walkRules((r) => {
      if (r.selector.startsWith('.world-root:is') && r.selector.endsWith('::after')) r.walkDecls('background', (d) => { light = d.value })
    })
    const alphas = [...light.matchAll(/var\(--world-ink\) \/ ([\d.]+)/g)].map((m) => Number(m[1])).filter(Boolean)
    expect(alphas.sort()).toEqual([SHADE.overlay, SHADE.vignette].sort())
  })

  it('compiles, with the ramps as variables that still take an alpha', async () => {
    const config = (await import('../../../../tailwind.config.js')).default
    const raw = 'bg-ink-900/40 text-ink-100 text-white border-white/10 bg-white/5 bg-charcoal ring-offset-ink-950'
    const out = (await postcss([tailwindcss({ ...config, content: [{ raw }] })]).process(css, { from: undefined })).css
    expect(out).toContain('background-color: rgb(var(--ink-900) / 0.4)')
    expect(out).toContain('color: rgb(var(--ink-100) / var(--tw-text-opacity')
    expect(out).toContain('color: rgb(var(--white-text) / var(--tw-text-opacity')
    expect(out).toContain('border-color: rgb(var(--white-text) / 0.1)')
    expect(out).toContain('background-color: rgb(255 255 255 / 0.05)')
    expect(out).toContain('--tw-ring-offset-color: rgb(var(--ink-950) / 1)')
    expect(out).toContain('@property --sky-top')
    expect(out).not.toContain('<alpha-value>')
  })
})

describe('chapters and surfaces', () => {
  it('gives every route in the world a chapter', () => {
    for (const key of INTERNAL_ROUTE_KEYS) {
      if (surfaceFor(ROUTES[key].href) !== 'plain') expect(CHAPTER_OF[key], key).toBeTruthy()
    }
  })

  it('puts nested pages in their parent’s chapter and strangers outside the world', () => {
    expect(chapterFor('/posts/go/puzzles/12').id).toBe('games')
    expect(surfaceFor('/posts/go/puzzles/12')).toBe('stage')
    expect(surfaceFor('/resume?utm=x')).toBe('page')
    expect(surfaceFor('/404')).toBe('page')
    expect(surfaceFor('/login')).toBe('plain')
    expect(surfaceFor('/admin/leads')).toBe('plain')
  })
})
