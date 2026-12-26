import { useSyncExternalStore } from 'react'
import type { RouteKey } from 'src/lib/routes'
import type { Pt } from 'src/lib/world/iso'

// What the world knows: which platform the character is on, how far down the
// page the visitor has scrolled, and which hidden platforms they have found.
// Listeners get every change; React components subscribe with useWorld and
// should select only what they draw. Progress changes on every scroll frame, so
// read it with getWorld() inside a draw, never through React state.

export type WorldState = {
  /** The current route's key, or null on a page with no platform (404, login). */
  at: RouteKey | null
  /** Where the character came from, while it is travelling. */
  from: RouteKey | null
  /** 0 at the top of the page, 1 at the bottom. */
  progress: number
  found: readonly RouteKey[]
  /** The visitor is walking the world with the arrow keys, and the page has stepped aside. */
  walking: boolean
  /** They have walked at least once this visit. */
  walked: boolean
  /** The arrows held, as a direction on screen. Zero when standing still. */
  heading: Pt
  /** Counts the hops asked for. */
  hops: number
  /** While walking: the platform underfoot, or null out on a path. */
  near: RouteKey | null
  /** Platforms whose lantern the visitor has lit. */
  lit: readonly RouteKey[]
}

const FOUND_KEY = 'br_world_found'
const LIT_KEY = 'br_world_lanterns'
const STILL: Pt = { x: 0, y: 0 }
const INITIAL: WorldState = {
  at: null, from: null, progress: 0, found: [], walking: false, walked: false, heading: STILL, hops: 0, near: null, lit: [],
}
let state: WorldState = INITIAL
const listeners = new Set<() => void>()

export const getWorld = (): WorldState => state

export function subscribe(fn: () => void): () => void {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

export function setWorld(patch: Partial<WorldState>): void {
  const keys = Object.keys(patch) as (keyof WorldState)[]
  if (keys.every((k) => Object.is(state[k], patch[k]))) return
  state = { ...state, ...patch }
  listeners.forEach((fn) => fn())
}

/** Move the character to a new platform. */
export function travelTo(key: RouteKey | null): void {
  if (key !== state.at) setWorld({ from: state.at, at: key, progress: 0 })
}

/** Keys remembered in this browser. Empty when storage is blocked or holds something else. */
function remembered(name: string): RouteKey[] {
  try {
    const raw: unknown = JSON.parse(window.localStorage.getItem(name) ?? '[]')
    return Array.isArray(raw) ? raw.filter((k): k is RouteKey => typeof k === 'string') : []
  } catch {
    return []
  }
}

function remember(name: string, keys: readonly RouteKey[]): void {
  try {
    // Joined with what is stored, so something new before the restore loses nothing.
    window.localStorage.setItem(name, JSON.stringify([...new Set([...remembered(name), ...keys])]))
  } catch {
    // Storage blocked: it lasts for this visit only.
  }
}

/** Uncover a hidden platform, and remember it in this browser. */
export function reveal(key: RouteKey): void {
  if (state.found.includes(key)) return
  setWorld({ found: [...state.found, key] })
  remember(FOUND_KEY, [key])
}

/** Load remembered finds. `isHidden` drops anything that is no longer a hidden platform. */
export function restoreFound(isHidden: (key: string) => boolean): void {
  const found = [...new Set([...state.found, ...remembered(FOUND_KEY).filter(isHidden)])]
  if (found.length > state.found.length) setWorld({ found })
}

/** Light a platform's lantern, and remember it in this browser. */
export function light(key: RouteKey): void {
  if (state.lit.includes(key)) return
  setWorld({ lit: [...state.lit, key] })
  remember(LIT_KEY, [key])
}

/** Load remembered lanterns, dropping any whose platform has gone. */
export function restoreLit(isPlatform: (key: string) => boolean): void {
  const lit = [...new Set([...state.lit, ...remembered(LIT_KEY).filter(isPlatform)])]
  if (lit.length > state.lit.length) setWorld({ lit })
}

/** Step out of the page and into the world. Needs a platform to start from. */
export function startWalking(heading: Pt = STILL): void {
  if (state.at && !state.walking) setWorld({ walking: true, walked: true, near: state.at, heading })
}

export function stopWalking(): void {
  if (state.walking) setWorld({ walking: false, near: null, heading: STILL })
}

export function useWorld<T>(select: (s: WorldState) => T): T {
  // The server, and the first client render, always see the untouched world.
  return useSyncExternalStore(subscribe, () => select(state), () => select(INITIAL))
}
