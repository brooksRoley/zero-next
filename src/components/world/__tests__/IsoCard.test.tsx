import fs from 'fs'
import path from 'path'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import IsoCard from 'src/components/world/IsoCard'

const css = fs.readFileSync(path.join(process.cwd(), 'src/styles/globals.css'), 'utf8')
const rule = (selector: string) => css.split(`\n${selector} {`)[1]?.split('\n}')[0] ?? ''

describe('IsoCard', () => {
  it('renders the element it is asked for, with its props and nothing extra', () => {
    expect(renderToStaticMarkup(<IsoCard as="section" aria-label="Work" className="p-5">Text</IsoCard>)).toBe(
      '<section class="iso-card p-5" aria-label="Work">Text</section>',
    )
    expect(renderToStaticMarkup(<IsoCard>Text</IsoCard>)).toBe('<div class="iso-card">Text</div>')
  })

  it('runs its depth at exactly 30°', () => {
    const factor = (axis: string) => Number(css.match(new RegExp(`--iso-${axis}: calc\\(var\\(--iso-depth\\) \\* ([\\d.]+)\\)`))?.[1])
    expect((Math.atan2(factor('y'), factor('x')) * 180) / Math.PI).toBeCloseTo(30, 5)
    // Both faces are cut on those two offsets and no others.
    expect(css).toContain('clip-path: polygon(0 100%, var(--iso-x) 0, 100% 0, calc(100% - var(--iso-x)) 100%)')
    expect(css).toContain('clip-path: polygon(0 var(--iso-y), 100% 0, 100% calc(100% - var(--iso-y)), 0 100%)')
  })

  it('takes no layout, and its depth fits a 16px gutter', () => {
    expect(rule('.iso-card::before,\n.iso-card::after')).toContain('position: absolute')
    const depths = [...css.matchAll(/--iso-depth: (\d+)px/g)].map((m) => Number(m[1]))
    expect(depths).toHaveLength(2)
    for (const d of depths) expect(d * Math.cos(Math.PI / 6) + 1).toBeLessThan(16)
  })

  it('leaves box-shadow to the focus ring', () => {
    const block = css.slice(css.indexOf('── IsoCard ──'), css.indexOf('── Print ──'))
    expect(block.length).toBeGreaterThan(500)
    expect(block).not.toMatch(/box-shadow|cubic-bezier/)
    expect(rule('.iso-card')).toContain('border-radius: 0')
  })
})
