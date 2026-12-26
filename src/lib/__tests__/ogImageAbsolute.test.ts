import { describe, it, expect } from 'vitest'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

// Scrapers (Slack, LinkedIn, X) do not resolve a relative og:image against the page, so the
// preview image silently disappears. Every og:image under src/pages must be built from
// SITE_ORIGIN (or already be an https URL).
function pageFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name)
    return statSync(p).isDirectory() ? pageFiles(p) : /\.(jsx?|tsx?)$/.test(name) ? [p] : []
  })
}

describe('og:image is absolute on every page', () => {
  const root = join(process.cwd(), 'src', 'pages')
  const tags: { file: string; content: string }[] = []
  for (const file of pageFiles(root)) {
    const src = readFileSync(file, 'utf8')
    for (const m of src.matchAll(/<meta\s+property="og:image"\s+content=(\{`[^`]*`\}|"[^"]*"|\{[^}]*\})/g)) {
      tags.push({ file: file.slice(root.length + 1), content: m[1] })
    }
  }

  it('finds the og:image tags (guards the scan itself)', () => {
    expect(tags.length).toBeGreaterThanOrEqual(7)
  })

  it.each(tags.map((t) => [t.file, t.content]))('%s: %s', (file, content) => {
    const absolute = /^"https:\/\//.test(content) || content.includes('${SITE_ORIGIN}')
    expect(absolute, `${file} has a relative og:image: ${content}`).toBe(true)
  })

  it('does not accept a relative path (negative control)', () => {
    const relative = '"/cover.png"'
    expect(/^"https:\/\//.test(relative) || relative.includes('${SITE_ORIGIN}')).toBe(false)
  })
})
