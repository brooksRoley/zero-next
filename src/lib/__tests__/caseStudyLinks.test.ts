import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { SOURCE } from 'src/lib/hardwoodCase'

// Outbound GitHub links on the case-study pages once pointed at a repo name
// and a directory that do not exist (404 for every visitor). Repo names and
// the engine's location are facts about the checkouts, so they are pinned here.
const root = join(__dirname, '..', '..', '..')
const read = (p: string) => readFileSync(join(root, p), 'utf8')

describe('case-study GitHub links', () => {
  it('the iOS app links to its real repo, NBASwiftTactics', () => {
    for (const f of ['src/pages/posts/basketball-tactics.jsx', 'src/components/basketball-platform/SystemLayers.jsx']) {
      const src = read(f)
      expect(src).not.toMatch(/github\.com\/brooksroley\/BasketballTactics/i)
      expect(src).toContain('github.com/brooksRoley/NBASwiftTactics')
    }
  })

  it('Hardwood engine link points at the shared-core repo, not a missing include/ dir', () => {
    expect(SOURCE.engine).toBe('https://github.com/brooksRoley/shared-core')
    expect(Object.values(SOURCE).some((u) => u.endsWith('/tree/main/include'))).toBe(false)
  })
})
