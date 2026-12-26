// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const KEY = 'br_world_found'
const isHidden = (k: string) => k === 'luminousFlow' || k === 'guestbook'

// Node's own localStorage shadows jsdom's, so tests bring one (as in playerId.test.ts).
function memoryStorage() {
  const data = new Map<string, string>()
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) }
}

// The store is a module-level singleton, so each test gets its own copy.
let store: typeof import('src/lib/world/store')
beforeEach(async () => {
  vi.resetModules()
  vi.stubGlobal('localStorage', memoryStorage())
  store = await import('src/lib/world/store')
})
afterEach(() => vi.unstubAllGlobals())

describe('world store', () => {
  it('travels: remembers where it came from and starts at the top', () => {
    store.travelTo('home')
    store.setWorld({ progress: 0.7 })
    store.travelTo('resume')
    expect(store.getWorld()).toMatchObject({ from: 'home', at: 'resume', progress: 0 })
  })

  it('tells nobody when nothing changed', () => {
    store.travelTo('home')
    const heard = vi.fn()
    const stop = store.subscribe(heard)
    store.travelTo('home')
    store.setWorld({ progress: 0 })
    store.restoreFound(isHidden)
    expect(heard).not.toHaveBeenCalled()
    store.setWorld({ progress: 0.5 })
    expect(heard).toHaveBeenCalledTimes(1)
    stop()
    store.setWorld({ progress: 0.6 })
    expect(heard).toHaveBeenCalledTimes(1)
  })

  it('reveals once, however often it is asked', () => {
    const heard = vi.fn()
    store.subscribe(heard)
    store.reveal('luminousFlow')
    store.reveal('luminousFlow')
    expect(store.getWorld().found).toEqual(['luminousFlow'])
    expect(JSON.parse(window.localStorage.getItem(KEY)!)).toEqual(['luminousFlow'])
    expect(heard).toHaveBeenCalledTimes(1)
  })

  it('a find before the restore loses nothing remembered', () => {
    window.localStorage.setItem(KEY, '["guestbook"]')
    store.reveal('luminousFlow')
    store.restoreFound(isHidden)
    expect([...store.getWorld().found].sort()).toEqual(['guestbook', 'luminousFlow'])
    expect(JSON.parse(window.localStorage.getItem(KEY)!).sort()).toEqual(['guestbook', 'luminousFlow'])
  })

  it('drops remembered keys that are no longer hidden platforms', () => {
    window.localStorage.setItem(KEY, '["resume", 7, null, "gone", "luminousFlow", "luminousFlow"]')
    store.restoreFound(isHidden)
    expect(store.getWorld().found).toEqual(['luminousFlow'])
  })

  it.each(['{not json', '{"a":1}', 'null', '"luminousFlow"'])('survives %s in storage', (raw) => {
    window.localStorage.setItem(KEY, raw)
    expect(() => store.restoreFound(isHidden)).not.toThrow()
    expect(store.getWorld().found).toEqual([])
    store.reveal('luminousFlow')
    expect(JSON.parse(window.localStorage.getItem(KEY)!)).toEqual(['luminousFlow'])
  })

  it('works for the visit when storage is blocked', () => {
    const blocked = () => {
      throw new DOMException('blocked', 'SecurityError')
    }
    vi.stubGlobal('localStorage', { getItem: blocked, setItem: blocked })
    expect(() => store.restoreFound(isHidden)).not.toThrow()
    expect(() => store.reveal('luminousFlow')).not.toThrow()
    expect(store.getWorld().found).toEqual(['luminousFlow'])
  })

  it('keeps lanterns lit between visits, and apart from finds', () => {
    window.localStorage.setItem('br_world_lanterns', '["home", "gone"]')
    store.light('resume')
    store.light('resume')
    store.restoreLit((k) => k === 'home' || k === 'resume')
    expect([...store.getWorld().lit].sort()).toEqual(['home', 'resume'])
    expect(store.getWorld().found).toEqual([])
  })

  it('walks only from a platform, and stands still afterwards', () => {
    store.startWalking({ x: 1, y: 0 })
    expect(store.getWorld().walking).toBe(false)
    store.travelTo('home')
    store.startWalking({ x: 1, y: 0 })
    expect(store.getWorld()).toMatchObject({ walking: true, near: 'home', heading: { x: 1, y: 0 } })
    store.stopWalking()
    expect(store.getWorld()).toMatchObject({ walking: false, near: null, heading: { x: 0, y: 0 } })
  })
})
