// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const router = { pathname: '/resume', push: vi.fn() }
vi.mock('next/router', () => ({ useRouter: () => router }))
const emit = vi.fn()
vi.mock('src/lib/analytics', async (load) => {
  const real = await load<typeof import('src/lib/analytics')>()
  return { ...real, createGameTracker: (game: string) => real.createGameTracker(game, emit) }
})

import WorldWalk from 'src/components/world/WorldWalk'
import { LANTERNS } from 'src/lib/world/roam'
import { getWorld, light, setWorld, startWalking, stopWalking, travelTo } from 'src/lib/world/store'

const key = (k: string, type: 'keyDown' | 'keyUp' = 'keyDown', target: Element = document.body) => fireEvent[type](target, { key: k })
const panel = () => screen.queryByRole('region', { name: 'Walking the map' })

let wide = true
beforeEach(() => {
  wide = true
  vi.stubGlobal('matchMedia', () => ({ matches: wide }))
  router.pathname = '/resume'
  router.push.mockClear()
  emit.mockClear()
  setWorld({ lit: [] })
  travelTo('resume')
})
afterEach(() => {
  act(() => stopWalking())
  cleanup()
  document.body.innerHTML = ''
})

describe('starting a walk', () => {
  it('Left or Right starts one, already moving; Up and Down stay with scrolling', () => {
    render(<WorldWalk />)
    expect(key('ArrowDown')).toBe(true)
    expect(panel()).toBeNull()
    expect(key('ArrowRight')).toBe(false)
    expect(panel()).not.toBeNull()
    expect(getWorld().heading).toEqual({ x: 1, y: 0 })
    expect(document.documentElement.dataset.walking).toBe('true')
  })

  it('leaves the arrows alone in a field or a slider, and with a modifier held', () => {
    render(<><WorldWalk /><input aria-label="n" /><div role="slider" tabIndex={0} aria-valuenow={1} /></>)
    key('ArrowRight', 'keyDown', screen.getByLabelText('n'))
    key('ArrowRight', 'keyDown', screen.getByRole('slider'))
    fireEvent.keyDown(document.body, { key: 'ArrowLeft', altKey: true })
    expect(panel()).toBeNull()
  })

  it('leaves the arrows to a zoomed-in page, and to a screen with no Walk button', () => {
    render(<WorldWalk />)
    vi.stubGlobal('visualViewport', { scale: 2 })
    expect(key('ArrowRight')).toBe(true)
    vi.stubGlobal('visualViewport', { scale: 1 })
    wide = false
    expect(key('ArrowRight')).toBe(true)
    expect(panel()).toBeNull()
  })

  it('never takes the arrows from a game; there it starts from the map', () => {
    router.pathname = '/posts/pente'
    travelTo('pente')
    render(<WorldWalk />)
    expect(key('ArrowRight')).toBe(true)
    expect(panel()).toBeNull()
    act(() => startWalking())
    expect(panel()).not.toBeNull()
  })
})

describe('on a walk', () => {
  it('two arrows make a diagonal, and letting go stops', () => {
    render(<WorldWalk />)
    key('ArrowRight')
    key('ArrowUp')
    expect(getWorld().heading).toEqual({ x: 1, y: -1 })
    key('ArrowRight', 'keyUp')
    expect(getWorld().heading).toEqual({ x: 0, y: -1 })
    fireEvent.blur(window)
    expect(getWorld().heading).toEqual({ x: 0, y: 0 })
  })

  it('Enter opens the platform underfoot, and nothing out on a path', () => {
    render(<WorldWalk />)
    key('ArrowRight')
    act(() => setWorld({ near: null }))
    key('Enter')
    expect(router.push).not.toHaveBeenCalled()
    act(() => setWorld({ near: 'basketball' }))
    key('Enter')
    expect(router.push).toHaveBeenCalledWith('/basketball')
  })

  it('Escape gives the page back, with focus where it was', () => {
    render(<><button type="button">before</button><WorldWalk /></>)
    screen.getByText('before').focus()
    act(() => startWalking())
    expect(document.activeElement).toBe(panel())
    key('Escape')
    expect(panel()).toBeNull()
    expect(document.documentElement.dataset.walking).toBeUndefined()
    expect(document.activeElement).toBe(screen.getByText('before'))
  })

  it('counts as a game only when a new lantern was lit', () => {
    render(<WorldWalk />)
    act(() => light('resume'))
    act(() => startWalking())
    key('Escape')
    expect(emit).not.toHaveBeenCalled()
    act(() => startWalking())
    act(() => light('intake'))
    expect(emit.mock.calls.map((c) => c[0])).toEqual(['game_start'])
    expect(screen.getByText(/2 of \d+ lanterns lit/)).toBeTruthy()
    key('Escape')
    expect(emit.mock.calls.map((c) => c.slice(0, 2))).toEqual([['game_start', 'lanterns'], ['game_end', 'lanterns']])
  })

  it('times the game from its first lantern to the end of the walk', () => {
    const clock = vi.spyOn(Date, 'now').mockReturnValue(1000)
    render(<WorldWalk />)
    act(() => startWalking())
    act(() => light('intake'))
    clock.mockReturnValue(6000)
    key('Escape')
    expect(emit.mock.calls[1][2]).toMatchObject({ moves: 1, duration_ms: 5000 })
    clock.mockRestore()
  })

  it('leaves the keys to the map while it is open', () => {
    render(<WorldWalk />)
    key('ArrowRight')
    const map = document.createElement('div')
    map.setAttribute('role', 'dialog')
    map.setAttribute('aria-modal', 'true')
    document.body.append(map)
    expect(key('ArrowRight')).toBe(true)
    expect(getWorld().heading).toEqual({ x: 0, y: 0 })
    key('Escape')
    expect(panel()).not.toBeNull()
  })

  it('stands still when the page is put away', () => {
    render(<WorldWalk />)
    key('ArrowRight')
    fireEvent(window, new Event('pagehide'))
    expect(getWorld().heading).toEqual({ x: 0, y: 0 })
  })

  it('a click with no pointer behind it walks to the next platform and stops', () => {
    render(<WorldWalk />)
    act(() => startWalking())
    fireEvent.click(screen.getByRole('button', { name: 'Walk right', hidden: true }), { detail: 0 })
    expect(getWorld().heading).toEqual({ x: 1, y: 0 })
    act(() => setWorld({ near: null }))
    expect(getWorld().heading).toEqual({ x: 1, y: 0 })
    act(() => setWorld({ near: 'intake' }))
    expect(getWorld().heading).toEqual({ x: 0, y: 0 })
  })

  it('keeps focus on Go in while out on a path', () => {
    render(<WorldWalk />)
    act(() => startWalking())
    const go = screen.getByRole('button', { name: 'Go in' })
    go.focus()
    act(() => setWorld({ near: null }))
    expect(document.activeElement).toBe(go)
    expect(go.getAttribute('aria-disabled')).toBe('true')
    fireEvent.click(go)
    expect(router.push).not.toHaveBeenCalled()
  })

  it('winning offers the way to what opened', () => {
    render(<WorldWalk />)
    act(() => startWalking())
    expect(screen.queryByRole('button', { name: 'See what opened' })).toBeNull()
    act(() => setWorld({ lit: LANTERNS }))
    fireEvent.click(screen.getByRole('button', { name: 'See what opened' }))
    expect(router.push).toHaveBeenCalledWith('/posts/luminous-flow')
  })
})
