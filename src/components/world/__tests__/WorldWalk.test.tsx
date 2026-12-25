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
import { getWorld, light, setWorld, startWalking, stopWalking, travelTo } from 'src/lib/world/store'

const key = (k: string, type: 'keyDown' | 'keyUp' = 'keyDown', target: Element = document.body) => fireEvent[type](target, { key: k })
const panel = () => screen.queryByRole('region', { name: 'Walking the map' })

beforeEach(() => {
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
    expect(screen.getByText(/2 of \d+ lanterns lit/)).toBeTruthy()
    key('Escape')
    expect(emit.mock.calls.map((c) => c.slice(0, 2))).toEqual([['game_start', 'lanterns'], ['game_end', 'lanterns']])
  })
})
