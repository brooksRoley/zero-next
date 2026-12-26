import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { BUNDLE, LAYERS, SOURCE } from 'src/lib/hardwoodCase'

const DIR = path.join(process.cwd(), 'public/hardwood')

describe('Hardwood case study', () => {
  it('quotes sizes that match the bundle actually shipped', () => {
    for (const m of BUNDLE) {
      const bytes = fs.readFileSync(path.join(DIR, m.file))
      expect(bytes.length, `${m.file} raw`).toBe(m.raw)
      const gz = zlib.gzipSync(bytes, { level: 9 }).length
      // The quoted sizes come from the gzip CLI. Node's bundled zlib differs by
      // version (1.3% on engine.wasm between Node 22 and 25); a rebuild moves
      // far more than 3%.
      expect(Math.abs(gz - m.gzip) / m.gzip, `${m.file} gzip`).toBeLessThan(0.03)
    }
  })

  it('links every layer to public source', () => {
    for (const layer of LAYERS) expect(layer.source).toMatch(/^https:\/\/github\.com\/brooksRoley\//)
    expect(Object.values(SOURCE).every((u) => u.startsWith('https://github.com/brooksRoley/'))).toBe(true)
  })
})

describe('Hardwood page order', () => {
  // Brooks, 2026-12-25: the page should explain how and why to play before how
  // it's built. The build notes stay (the homepage links to them), but last.
  it('puts how to play ahead of the build notes', () => {
    const page = fs.readFileSync(path.join(process.cwd(), 'src/pages/games/hardwood.tsx'), 'utf8')
    const play = page.indexOf('id="hw-first-run"')
    const built = page.indexOf('id="hw-architecture"')
    expect(play).toBeGreaterThan(-1)
    expect(built).toBeGreaterThan(play)
  })
})
