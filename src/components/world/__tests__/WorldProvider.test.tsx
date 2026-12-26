// @vitest-environment jsdom
import { act, cleanup, render } from '@testing-library/react'
import { useRef } from 'react'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const router = vi.hoisted(() => {
  const handlers = new Map<string, Set<(...a: unknown[]) => void>>()
  return {
    pathname: '/',
    events: {
      on: (e: string, fn: (...a: unknown[]) => void) => void (handlers.get(e) ?? handlers.set(e, new Set()).get(e)!).add(fn),
      off: (e: string, fn: (...a: unknown[]) => void) => void handlers.get(e)?.delete(fn),
      emit: (e: string, ...a: unknown[]) => handlers.get(e)?.forEach((fn) => fn(...a)),
    },
  }
})
vi.mock('next/router', () => ({ useRouter: () => ({ pathname: router.pathname, events: router.events }) }))
vi.mock('src/lib/world/level', async (original) => ({
  ...(await original<typeof import('src/lib/world/level')>()),
  isHidden: (key: string) => key === 'luminousFlow',
}))

import WorldProvider, { travelOffset, usePageTransition } from 'src/components/world/WorldProvider'
import { DURATION, EASING } from 'src/lib/ui/tactile'
import { getWorld, setWorld } from 'src/lib/world/store'

// Node's own localStorage shadows jsdom's, so tests bring one (as in playerId.test.ts).
function memoryStorage() {
  const data = new Map<string, string>()
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) }
}

const html = document.documentElement
let frames: FrameRequestCallback[]
const runFrames = () => act(() => frames.splice(0).forEach((fn) => fn(0)))

beforeEach(() => {
  router.pathname = '/'
  frames = []
  vi.stubGlobal('localStorage', memoryStorage())
  setWorld({ at: null, from: null, progress: 0, found: [] })
  vi.stubGlobal('requestAnimationFrame', (fn: FrameRequestCallback) => frames.push(fn))
  vi.stubGlobal('cancelAnimationFrame', () => {})
  vi.stubGlobal('scrollTo', vi.fn())
  window.history.replaceState(null, '', '/')
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('WorldProvider', () => {
  it.each([
    ['/', 'page', 'home'],
    ['/resume', 'page', 'resume'],
    ['/games/cloudfall', 'stage', 'games'],
    ['/404', 'page', 'home'],
    ['/login', 'plain', 'home'],
  ])('puts the palette of %s in the server HTML', (pathname, surface, chapter) => {
    router.pathname = pathname
    const out = renderToString(<WorldProvider>page</WorldProvider>)
    expect(out).toContain(`class="world-root" data-surface="${surface}" data-chapter="${chapter}"`)
  })

  it('follows the route: attributes on <html>, and the character on its platform', () => {
    const view = render(<WorldProvider>page</WorldProvider>)
    expect([html.dataset.surface, html.dataset.chapter, getWorld().at]).toEqual(['page', 'home', 'home'])
    router.pathname = '/games/cloudfall'
    view.rerender(<WorldProvider>page</WorldProvider>)
    expect([html.dataset.surface, html.dataset.chapter]).toEqual(['stage', 'games'])
    expect(getWorld()).toMatchObject({ at: 'cloudfall', from: 'home' })
    router.pathname = '/'
    view.rerender(<WorldProvider>page</WorldProvider>)
    expect(getWorld()).toMatchObject({ at: 'home', from: 'cloudfall' })
  })

  it('stays put when only the hash or query changes', () => {
    router.pathname = '/resume'
    const view = render(<WorldProvider>page</WorldProvider>)
    const before = getWorld()
    act(() => router.events.emit('hashChangeComplete', '/resume#skills', { shallow: false }))
    act(() => router.events.emit('routeChangeComplete', '/resume?a=1', { shallow: true }))
    view.rerender(<WorldProvider>page</WorldProvider>)
    expect(getWorld()).toBe(before)
  })

  it('restores finds after mounting, and finds a hidden platform by arriving there', () => {
    window.localStorage.setItem('br_world_found', '["resume","luminousFlow"]')
    render(<WorldProvider>page</WorldProvider>)
    expect(getWorld().found).toEqual(['luminousFlow'])
    cleanup()
    vi.stubGlobal('localStorage', memoryStorage())
    setWorld({ found: [] })
    router.pathname = '/posts/luminous-flow'
    render(<WorldProvider>page</WorldProvider>)
    expect(getWorld()).toMatchObject({ at: 'luminousFlow', found: ['luminousFlow'] })
  })

  it('tracks scroll at most once a frame, without rendering', () => {
    const drawn = vi.fn()
    const Page = () => {
      drawn()
      return <p>page</p>
    }
    vi.spyOn(html, 'scrollHeight', 'get').mockReturnValue(window.innerHeight + 1000)
    render(
      <WorldProvider>
        <Page />
      </WorldProvider>,
    )
    runFrames()
    const renders = drawn.mock.calls.length
    vi.stubGlobal('scrollY', 250)
    for (let i = 0; i < 5; i++) window.dispatchEvent(new Event('scroll'))
    expect(frames).toHaveLength(1)
    runFrames()
    expect(getWorld().progress).toBe(0.25)
    expect(drawn).toHaveBeenCalledTimes(renders)
    expect(frames).toHaveLength(0)
    vi.restoreAllMocks()
  })
})

describe('page transition', () => {
  type Play = { frames: Keyframe[]; options: KeyframeAnimationOptions; cancel: ReturnType<typeof vi.fn> }
  let plays: Play[]
  const start = (url: string, shallow = false) => act(() => router.events.emit('routeChangeStart', url, { shallow }))
  const complete = (url: string, shallow = false) => act(() => router.events.emit('routeChangeComplete', url, { shallow }))
  /** Fill-forwards animations still holding the page at opacity 0. */
  const hiding = () => plays.filter((p) => p.options.fill === 'forwards' && !p.cancel.mock.calls.length)

  function Page() {
    const ref = useRef<HTMLDivElement>(null)
    usePageTransition(ref)
    return <div ref={ref} data-testid="content" />
  }
  beforeEach(() => {
    plays = []
    HTMLElement.prototype.animate = vi.fn((frames, options) => {
      const play = { frames, options, cancel: vi.fn() } as Play
      plays.push(play)
      return play as unknown as Animation
    })
    render(<Page />)
  })
  afterEach(() => {
    delete (HTMLElement.prototype as Partial<HTMLElement>).animate
  })

  it('slides out against the camera and in from ahead, on the house tokens', () => {
    const { x, y } = travelOffset('/', '/resume')
    expect(Math.hypot(x, y)).toBeCloseTo(32, 0)
    expect(travelOffset('/resume', '/')).toEqual({ x: -x || 0, y: -y || 0 })
    start('/resume')
    complete('/resume')
    expect(plays).toHaveLength(2)
    expect(plays[0].frames[1].transform).toBe(`translate(${-x}px, ${-y}px)`)
    expect(plays[1].frames[0].transform).toBe(`translate(${x}px, ${y}px)`)
    expect(plays.map((p) => [p.options.duration, p.options.easing])).toEqual([
      [DURATION.ui, EASING.exit],
      [DURATION.enter, EASING.settle],
    ])
    expect(hiding()).toEqual([])
    // Next puts a new page at its top, and Back where the visitor was. This must not undo that.
    expect(window.scrollTo).not.toHaveBeenCalled()
  })

  it('leaves the page visible after an error, a second click, or a load that never ends', () => {
    vi.useFakeTimers()
    start('/resume')
    expect(hiding()).toHaveLength(1)
    act(() => router.events.emit('routeChangeError', new Error('x'), '/resume', { shallow: false }))
    expect(hiding()).toHaveLength(0)

    // Next's order for a fast second click: the first load errors as cancelled, then the second starts.
    start('/resume')
    act(() => router.events.emit('routeChangeError', new Error('cancelled'), '/resume', { shallow: false }))
    start('/theater')
    expect(hiding()).toHaveLength(1)
    complete('/theater')
    expect(hiding()).toHaveLength(0)

    start('/resume')
    act(() => void vi.advanceTimersByTime(2000))
    expect(hiding()).toHaveLength(0)
  })

  it('leaves a hash target to Next: no scroll to the top, and nothing moving under it', () => {
    start('/resume#resume-experience')
    complete('/resume#resume-experience')
    expect(window.scrollTo).not.toHaveBeenCalled()
    expect(plays[1].frames[0].transform).toBe('none')
  })

  it('does not animate a shallow change, the same page, or for reduced motion', () => {
    start('/resume', true)
    complete('/resume', true)
    start('/resume?tab=2')
    complete('/resume?tab=2')
    expect(plays).toEqual([])
    vi.stubGlobal('matchMedia', () => ({ matches: true }))
    start('/theater')
    complete('/theater')
    expect(plays).toEqual([])
  })
})
