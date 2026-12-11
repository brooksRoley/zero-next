import fs from 'fs'
import path from 'path'
import { describe, expect, it } from 'vitest'
import { EDUCATION, EXPERIENCE, KNOWS_ABOUT, SKILLS, SUMMARY } from 'src/lib/resume'

// Does the resume work for the reader it is for? A recruiter skims it in
// seconds and an applicant-tracking system parses it first. resume.test.ts
// guards facts and wording; this file guards how the resume reads. Limits are
// set just above today's resume (2026-12-10) so they catch drift, not taste.

const words = (s: string) => s.trim().split(/\s+/).length
const printed = [SUMMARY, ...EXPERIENCE.flatMap((r) => [r.org, r.role, ...r.bullets]),
  ...SKILLS.flatMap((g) => g.items), EDUCATION.degree].join('\n')

describe('resume effectiveness', () => {
  it('reads newest first, the current role marked Present', () => {
    expect(EXPERIENCE[0].dates).toMatch(/Present$/)
    const end = (d: string) => (/Present$/.test(d) ? 9999 : Number(d.match(/(\d{4})\D*$/)?.[1]))
    const ends = EXPERIENCE.map((r) => end(r.dates))
    expect(ends.every(Number.isFinite), EXPERIENCE.map((r) => r.dates).join(' | ')).toBe(true)
    expect(ends).toEqual([...ends].sort((a, b) => b - a))
  })

  // Today: summary 46 words; longest bullet 44.
  it('keeps the summary skimmable (60 words or fewer)', () => {
    expect(words(SUMMARY)).toBeLessThanOrEqual(60)
  })

  it('keeps every bullet to about two printed lines (50 words or fewer)', () => {
    const long = EXPERIENCE.flatMap((r) => r.bullets.filter((b) => words(b) > 50).map((b) => `${r.org}: ${b.slice(0, 60)}…`))
    expect(long).toEqual([])
  })

  // The positive side of resume.test.ts's misspelling list: any spelling of
  // these names, in any case, must be the official one.
  it.each([
    'TypeScript', 'JavaScript', 'Node.js', 'Next.js', 'D3.js', 'PostgreSQL', 'MySQL', 'SQLite',
    'GitHub', 'FastAPI', 'SageMaker', 'WebAssembly', 'PixiJS', 'Vuetify', 'HashiCorp', 'OpsGenie', 'WCAG',
  ])('spells %s officially wherever it appears', (name) => {
    const loose = new RegExp(`\\b${name.replace(/\./g, '\\.?')}\\b`, 'gi')
    const found = printed.match(loose) ?? []
    expect(found.filter((f) => f !== name)).toEqual([])
  })

  it('backs every technology the summary names with a skills entry', () => {
    const items = SKILLS.flatMap((g) => g.items).join(' | ')
    for (const tech of ['React', 'Vue', 'TypeScript', 'Python', 'Node']) {
      if (SUMMARY.includes(tech)) expect(items, tech).toContain(tech)
    }
  })

  // Search engines read KNOWS_ABOUT from the home page's JSON-LD. Each entry
  // must be something the resume itself states (2026-12-10: "Distributed
  // Systems" was listed there and nowhere on the resume).
  it('claims no skill in structured data that the resume does not state', () => {
    expect(KNOWS_ABOUT.filter((k) => !printed.includes(k))).toEqual([])
  })

  it('ships a PDF with real text, so applicant-tracking systems can parse it', () => {
    const pdf = fs.readFileSync(path.join(process.cwd(), 'public', 'Brooks_Roley.pdf')).toString('latin1')
    expect(pdf).toMatch(/\/Font\b/)
    expect(pdf).not.toMatch(/\/Subtype\s*\/Image[\s\S]{0,200}\/Width\s+(?:[2-9]\d{3})/) // no page-sized scan
  })
})
