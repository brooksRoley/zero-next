import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const API = join(process.cwd(), 'src/pages/api')
const routes = (readdirSync(API, { recursive: true }) as string[]).filter((f) => /\.(ts|js)$/.test(f) && !f.includes('__tests__'))
const calling = routes.filter((f) => /\b(streamText|generateText)\(/.test(readFileSync(join(API, f), 'utf8')))

describe('routes that wait on a model', () => {
  it('finds them', () => expect(calling.length).toBeGreaterThan(1))

  // The host's default cut the arena off at ten seconds, before its own timeout could speak.
  it.each(calling)('%s asks for longer than its own timeout', (file) => {
    const src = readFileSync(join(API, file), 'utf8')
    const allowed = Number(src.match(/export const config = \{ maxDuration: (\d+) \}/)?.[1] ?? 0) * 1000
    const waits = Number((src.match(/FIRST_TOKEN_MS = ([\d_]+)/)?.[1] ?? '0').replace(/_/g, ''))
    expect(allowed).toBeGreaterThanOrEqual(Math.max(30_000, waits * 2))
  })
})
