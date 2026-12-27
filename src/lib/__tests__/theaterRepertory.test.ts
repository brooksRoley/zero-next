import { describe, it, expect } from 'vitest'
import fs from 'fs'
import path from 'path'
import { ROUTES, INTERNAL_ROUTE_KEYS, type RouteKey } from 'src/lib/routes'

/**
 * routes.ts says it is the single source of truth, but the Theater keeps its own
 * REPERTORY list of productions (CLAUDE.md: "one of three route lists that must
 * stay in sync"). Nothing tied them together, so a new game could ship in the
 * registry and never be staged. This test reads theater.tsx as text (REPERTORY is
 * not exported) and fails when a game route is neither staged nor excused.
 */

const THEATER = fs.readFileSync(path.join(process.cwd(), 'src/pages/theater.tsx'), 'utf8')

const isGame = (key: RouteKey): boolean => {
  const { href } = ROUTES[key]
  return (
    href.startsWith('/games/') ||
    /^\/posts\/(pente|pente-puzzles|go|nanu-pika-td|luminous-flow)(\/|$)/.test(href)
  )
}

/** Game routes the Theater deliberately does not stage as their own production. */
const NOT_STAGED: Partial<Record<RouteKey, string>> = {
  goLearn: 'the tutorial track, reached from the Go production note',
  tendWatershed: 'a sub-page of the Tend production',
  tendJournal: 'a sub-page of the Tend production',
}

const staged = new Set([...THEATER.matchAll(/route\('([A-Za-z]+)'\)/g)].map((m) => m[1]))

describe('Theater REPERTORY', () => {
  const games = INTERNAL_ROUTE_KEYS.filter(isGame)

  it('finds the game routes it is meant to check', () => {
    expect(games.length).toBeGreaterThan(10)
  })

  it('stages every game route or names why not', () => {
    const missing = games.filter((key) => !staged.has(key) && !(key in NOT_STAGED))
    expect(missing.map((key) => `${key} → ${ROUTES[key].href}`)).toEqual([])
  })

  it('keeps the exemption list honest', () => {
    for (const key of Object.keys(NOT_STAGED)) {
      expect(ROUTES[key as RouteKey], `${key} is not a route`).toBeDefined()
      expect(staged.has(key), `${key} is staged; drop it from NOT_STAGED`).toBe(false)
    }
  })

  it('stages only routes that exist', () => {
    const unknown = [...staged].filter((key) => !(key in ROUTES))
    expect(unknown).toEqual([])
  })
})
