import { describe, it, expect } from 'vitest'
import fs from 'fs'
import path from 'path'

// The agents' learning loop (docs/agents/learning-loop.md). Its rule: a
// failure class seen twice is guarded by a test or a CI step, or says why it
// cannot be. This file holds the loop to that, so the registry cannot quietly
// drift into a list of lessons nobody enforces.

const root = process.cwd()
const read = (rel: string) => fs.readFileSync(path.join(root, rel), 'utf8')
const exists = (rel: string) => fs.existsSync(path.join(root, rel))

type Guard = { kind: 'test' | 'ci' | 'rule' | 'pending'; ref: string }
type FailureClass = { id: string; summary: string; seen: string[]; guard: Guard; source: string; whyNoTest?: string }

const registry = JSON.parse(read('docs/agents/classes.json')) as { classes: FailureClass[] }
const classes = registry.classes
const ids = new Set(classes.map((c) => c.id))

const SKILLS = ['site-audit', 'verify-claims', 'learn-loop'].map((s) => `.claude/skills/${s}/SKILL.md`)
const AGENTS = ['auditor', 'fixer'].map((a) => `.claude/agents/${a}.md`)

const frontmatter = (src: string): Record<string, string> => {
  const m = src.match(/^---\n([\s\S]*?)\n---\n/)
  if (!m) return {}
  return Object.fromEntries(
    m[1].split('\n').map((line) => {
      const i = line.indexOf(':')
      return [line.slice(0, i).trim(), line.slice(i + 1).trim()]
    }),
  )
}

describe('failure-class registry', () => {
  it('has unique kebab-case ids and every field filled', () => {
    expect(ids.size).toBe(classes.length)
    for (const c of classes) {
      expect(c.id, c.id).toMatch(/^[a-z]+(-[a-z]+)*$/)
      expect(c.summary.length, c.id).toBeGreaterThan(20)
      expect(c.source.length, c.id).toBeGreaterThan(10)
      expect(c.seen.length, c.id).toBeGreaterThan(0)
    }
  })

  it('records sightings as ordered dates, never in the future', () => {
    const today = new Date().toISOString().slice(0, 10)
    for (const c of classes) {
      for (const d of c.seen) {
        expect(d, c.id).toMatch(/^\d{4}-\d{2}-\d{2}$/)
        expect(d <= today, `${c.id} ${d}`).toBe(true)
      }
      expect([...c.seen].sort(), c.id).toEqual(c.seen)
    }
  })

  it('points every guard at something real', () => {
    const ci = read('.github/workflows/ci.yml')
    for (const { id, guard } of classes) {
      if (guard.kind === 'test') expect(exists(guard.ref), `${id}: ${guard.ref}`).toBe(true)
      if (guard.kind === 'ci') expect(ci, `${id}: CI step "${guard.ref}"`).toContain(`name: ${guard.ref}`)
      if (guard.kind === 'rule') expect(exists(guard.ref), `${id}: ${guard.ref}`).toBe(true)
      if (guard.kind === 'pending') expect(guard.ref, id).toMatch(/^[a-z]+\/[a-z0-9-]+$/) // the branch that adds it
    }
  })

  // The loop's one rule. A class that has recurred and is still only prose
  // either gets a test or a CI step, or carries the reason it cannot.
  it('guards every class seen twice with a test or CI step, or says why not', () => {
    const unguarded = classes
      .filter((c) => c.seen.length >= 2 && (c.guard.kind === 'rule' || c.guard.kind === 'pending') && !c.whyNoTest)
      .map((c) => `${c.id} (seen ${c.seen.length}×, guard: ${c.guard.kind})`)
    expect(unguarded).toEqual([])
  })
})

describe('skills and agents', () => {
  it('every skill and agent file exists with a name and a description', () => {
    for (const f of [...SKILLS, ...AGENTS]) {
      const fm = frontmatter(read(f))
      const expected = f.endsWith('/SKILL.md') ? path.basename(path.dirname(f)) : path.basename(f, '.md')
      expect(fm.name, f).toBe(expected)
      expect(fm.description?.length ?? 0, f).toBeGreaterThan(40)
    }
  })

  it('every class id a skill or agent cites is in the registry', () => {
    for (const f of [...SKILLS, ...AGENTS, 'docs/agents/learning-loop.md']) {
      for (const [, id] of read(f).matchAll(/`?\[([a-z]+(?:-[a-z]+)*)\]`?/g)) {
        if (id === 'class-id') continue // the placeholder in the report format
        expect(ids.has(id), `${f} cites [${id}]`).toBe(true)
      }
    }
  })

  it('the audit covers every class in the registry', () => {
    const audit = read('.claude/skills/site-audit/SKILL.md')
    const missing = classes.filter((c) => !audit.includes(`[${c.id}]`)).map((c) => c.id)
    expect(missing).toEqual([])
  })

  // Finding and fixing stay separate: the auditor reports, the fixer changes code in its own worktree.
  it('the auditor cannot edit files, and the fixer works in a worktree', () => {
    const auditor = frontmatter(read('.claude/agents/auditor.md'))
    expect(auditor.tools.split(/,\s*/)).not.toEqual(expect.arrayContaining(['Edit']))
    expect(auditor.tools).not.toMatch(/\b(Edit|Write|NotebookEdit)\b/)
    expect(frontmatter(read('.claude/agents/fixer.md')).isolation).toBe('worktree')
  })

  // Brooks merges (Sustainable Cadence). No skill or agent may carry the merge command.
  it('no skill or agent runs a merge', () => {
    for (const f of [...SKILLS, ...AGENTS]) expect(read(f), f).not.toMatch(/gh pr merge|--auto\b/)
  })
})
