/**
 * Fingerprint of everything public/Brooks_Roley.pdf is built from: the resume
 * fields the PDF prints and the build script itself (layout, header, links).
 *
 * `yarn resume:pdf` stamps this into src/lib/resumePdfStamp.json, and
 * resumePdfStamp.test.ts fails when they differ, so a change to the resume
 * that skips the rebuild is caught in CI instead of by a recruiter (PR 115
 * shipped a new title on the page while the PDF kept the old one).
 *
 * Only the fields the PDF prints are hashed: a page-only change such as
 * HERO_SUMMARY or FOCUS_NOTE does not ask for a rebuild.
 *
 * Node only (uses crypto and fs); imported by the build script and tests.
 */
import crypto from 'crypto'
import fs from 'fs'
import path from 'path'
import { EDUCATION, EXPERIENCE, INTERLUDES, LOCATION, SKILLS, SUMMARY } from './resume'

export const RESUME_PDF_SCRIPT = path.join('scripts', 'build-resume-pdf.ts')

export function resumePdfHash(root: string = process.cwd()): string {
  const script = fs.readFileSync(path.join(root, RESUME_PDF_SCRIPT), 'utf8').replace(/\r\n/g, '\n')
  const data = JSON.stringify({ SUMMARY, LOCATION, EXPERIENCE, INTERLUDES, SKILLS, EDUCATION })
  return crypto.createHash('sha256').update(data).update('\0').update(script).digest('hex')
}
