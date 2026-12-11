// The committed resume PDF must be built from the committed resume data.
// A resume change without `yarn resume:pdf` fails here (PR 115 did exactly
// that: the page lost its old title while the PDF kept it for eight days).
import fs from 'fs'
import path from 'path'
import { describe, expect, it } from 'vitest'
import { resumePdfHash } from 'src/lib/resumePdfHash'
import { SKILLS } from 'src/lib/resume'

const stamp = () =>
  JSON.parse(fs.readFileSync(path.join(process.cwd(), 'src/lib/resumePdfStamp.json'), 'utf8'))

describe('resume PDF stamp', () => {
  it('public/Brooks_Roley.pdf was built from the current resume.ts and build script', () => {
    expect(stamp().sourceHash, 'Resume data changed: run `yarn resume:pdf` and commit the PDF').toBe(
      resumePdfHash()
    )
  })

  it('changes when a printed field changes, and only then', () => {
    const before = resumePdfHash()
    SKILLS[0].items.push('__probe__')
    try {
      expect(resumePdfHash()).not.toBe(before)
    } finally {
      SKILLS[0].items.pop()
    }
    expect(resumePdfHash()).toBe(before)
  })
})
