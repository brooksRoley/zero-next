import { describe, it, expect } from 'vitest'
import fs from 'fs'
import path from 'path'
import { contrast, type RGB } from 'src/lib/contrast'
import { CHAPTERS } from 'src/lib/world/chapters'

// The reading pages sit in the light (docs/isometric-world.md). The ink and brass
// tokens flip there on their own; these are the things a flip can't reach.
const PAGES = [
  'src/pages/resume.js',
  'src/pages/consulting.tsx',
  'src/pages/intake.jsx',
  'src/pages/basketball.tsx',
  'src/pages/theater.tsx',
  'src/pages/basketball-platform.jsx',
  'src/pages/404.tsx',
  'src/pages/posts/basketball-tactics.jsx',
]
const PARTS = [
  'src/components/BallButton.jsx',
  'src/components/basketball-platform/ArchitectureDiagram.jsx',
  'src/components/basketball-platform/AutobattlerBacktestSection.jsx',
  'src/components/basketball-platform/JumpshotSimulator.jsx',
  'src/components/basketball-platform/ShootingDrill.jsx',
  'src/components/basketball-platform/SystemLayers.jsx',
]
const read = (f: string) => fs.readFileSync(path.join(process.cwd(), f), 'utf8')
const hits = (files: string[], re: RegExp) => files.flatMap((f) => [...read(f).matchAll(re)].map((m) => `${f}: ${m[0]}`))
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as RGB

describe('reading pages in the isometric world', () => {
  it('leave the page ground to the world', () => {
    for (const f of PAGES) {
      const root = read(f).match(/className="([^"]*\bmin-h-[^"]*)"/)?.[1]
      expect(root, `${f} has a root element`).toBeTruthy()
      expect(root, f).not.toMatch(/\bbg-|terrain-/)
    }
  })

  it('are flat: square corners, no drop shadows, no blur', () => {
    expect(hits([...PAGES, ...PARTS], /(?<![\w-])(?:rounded(?:-[\w[\]]+)?|(?:drop-)?shadow(?:-[\w[\]]+)?|backdrop-blur(?:-\w+)?)(?=[\s"'`])/g)).toEqual([])
  })

  it('never fade words, or use white and black utilities the flip misses', () => {
    expect(hits([...PAGES, ...PARTS], /(?<![\w-])text-(?:ink|brass)-\d+\/\d+|(?<![\w-])(?:text|bg|border)-(?:white|black|slate|gray)\b[\w/-]*/g)).toEqual([])
  })

  it('keep supporting copy on the text end of the ramp', () => {
    // ink-500 to ink-800 are edges and panels in the light, not text.
    expect(hits([...PAGES, ...PARTS], /(?<![\w-])text-ink-[5-8]00\b/g)).toEqual([])
  })

  it('fixed colours used for words clear AA on every chapter ground', () => {
    const words = ['#552583', '#166534', '#92400E', '#991B1B', '#1D4ED8']
    const grounds = [CHAPTERS.posts.top, CHAPTERS.games.top]
    for (const w of words) for (const g of grounds) expect(contrast(rgb(w), rgb(g)), `${w} on ${g}`).toBeGreaterThanOrEqual(4.5)
    expect(contrast(rgb('#FDB927'), rgb('#552583'))).toBeGreaterThanOrEqual(4.5)
  })

  it('the resume preloads no decoration', () => {
    expect(read('src/pages/resume.js')).not.toMatch(/\bpriority\b/)
  })

  it('the mascot uncovers the hidden path and says so politely', () => {
    const ball = read('src/components/BallButton.jsx')
    expect(ball).toContain("reveal('luminousFlow')")
    expect(ball).toContain('role="status"')
  })
})

// Until 2026-12-25 the nav bar was `sticky` but scrolled away: overflow-x: hidden
// on both html and body turned body into its own scroll box.
describe('the bar can stick', () => {
  it('body clips its overflow instead of hiding it', () => {
    const css = fs.readFileSync(path.join(process.cwd(), 'src/styles/globals.css'), 'utf8')
    expect(css).toMatch(/\n  body \{\s*overflow-x: clip;/)
  })
})
