// @vitest-environment jsdom
import { act, cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import WorldCanvas from 'src/components/world/WorldCanvas'
import { DURATION } from 'src/lib/ui/tactile'
import { drawWorld, type Frame } from 'src/lib/world/draw'
import { platform, standingPoint } from 'src/lib/world/level'
import { LANTERNS } from 'src/lib/world/roam'
import { getWorld, setWorld, startWalking, stopWalking, travelTo } from 'src/lib/world/store'

vi.mock('src/lib/world/draw', async (original) => ({ ...(await original<object>()), drawWorld: vi.fn() }))

const draw = vi.mocked(drawWorld)
const context = { setTransform: vi.fn(), clearRect: vi.fn() }
let now = 0
let queue: Map<number, FrameRequestCallback>
let ids = 0
let reduced = false
let hidden = false

const frames = () => draw.mock.calls.map((c) => c[1] as Frame)
const lastFrame = () => frames()[frames().length - 1]
/** Let one frame pass. */
const tick = (ms = 16) => {
  now += ms
  const due = [...queue.values()]
  queue.clear()
  due.forEach((fn) => fn(now))
}
const settle = () => {
  let n = 0
  while (queue.size && n++ < 200) tick()
  return n
}
const size = (w: number, h: number) => {
  vi.stubGlobal('innerWidth', w)
  vi.stubGlobal('innerHeight', h)
}

beforeEach(() => {
  now = 1000
  queue = new Map()
  reduced = false
  hidden = false
  draw.mockClear()
  context.setTransform.mockClear()
  stopWalking()
  setWorld({ at: null, from: null, progress: 0, found: [], lit: [] })
  size(1440, 900)
  vi.stubGlobal('devicePixelRatio', 3)
  vi.stubGlobal('requestAnimationFrame', (fn: FrameRequestCallback) => {
    queue.set(++ids, fn)
    return ids
  })
  vi.stubGlobal('cancelAnimationFrame', (id: number) => queue.delete(id))
  vi.stubGlobal('matchMedia', () => ({ matches: reduced }))
  vi.spyOn(performance, 'now').mockImplementation(() => now)
  vi.spyOn(document, 'hidden', 'get').mockImplementation(() => hidden)
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => context) as never)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('WorldCanvas', () => {
  it('is hidden from assistive technology and capped at two pixels per point', () => {
    setWorld({ at: 'home' })
    const canvas = render(<WorldCanvas />).container.querySelector('canvas') as HTMLCanvasElement
    expect(canvas.getAttribute('aria-hidden')).toBe('true')
    expect([canvas.width, canvas.height]).toEqual([2880, 1800])
    expect(context.setTransform).toHaveBeenCalledWith(2, 0, 0, 2, 0, 0)
  })

  it('draws once when still and asks for no frame while idle', () => {
    setWorld({ at: 'home' })
    render(<WorldCanvas />)
    expect(draw).toHaveBeenCalledTimes(1)
    expect(queue.size).toBe(0)
  })

  it('does nothing on a page with no platform, and stops when the visitor goes to one', () => {
    render(<WorldCanvas />)
    expect(draw).not.toHaveBeenCalled()
    expect(queue.size).toBe(0)
    act(() => travelTo('home'))
    settle()
    expect(draw).toHaveBeenCalledTimes(1) // arriving from nowhere is not a journey
    act(() => travelTo('resume'))
    act(() => travelTo(null))
    expect(queue.size).toBe(0)
  })

  it('walks and pans on a route change, then rests', () => {
    setWorld({ at: 'home' })
    render(<WorldCanvas />)
    const start = lastFrame()
    act(() => travelTo('resume'))
    tick(0)
    expect(lastFrame().camera.x).toBeCloseTo(start.camera.x)
    expect(lastFrame().character?.x).toBeCloseTo(start.character?.x as number)
    tick(DURATION.ui + 1)
    expect(lastFrame().character).toEqual(standingPoint(platform('resume')))
    expect(lastFrame().weights?.home).toBeGreaterThan(0)
    settle()
    expect(now - 1000).toBeLessThan(DURATION.enter + 50)
    expect(lastFrame().weights).toMatchObject({ home: 0, resume: 1 })
    expect(lastFrame().arrived).toBe(1)
    expect(queue.size).toBe(0)
  })

  it('retargets an interrupted pan from where it is', () => {
    setWorld({ at: 'home' })
    render(<WorldCanvas />)
    act(() => travelTo('resume'))
    tick(100)
    tick(100)
    const before = lastFrame()
    act(() => travelTo('theater'))
    tick(0)
    const after = lastFrame()
    for (const axis of ['x', 'y', 'z'] as const) {
      expect(after.camera[axis]).toBeCloseTo(before.camera[axis])
      expect(Math.abs((after.character?.[axis] ?? 0) - (before.character?.[axis] ?? 0))).toBeLessThan(0.01)
    }
    settle()
    expect(lastFrame().character).toEqual(standingPoint(platform('theater')))
    expect(queue.size).toBe(0)
  })

  it('follows scroll with at most one draw per frame, and none when nothing changed', () => {
    setWorld({ at: 'resume' })
    render(<WorldCanvas />)
    act(() => {
      setWorld({ progress: 0.3 })
      setWorld({ progress: 0.6 })
      setWorld({ progress: 1 })
    })
    expect(queue.size).toBe(1)
    settle()
    expect(draw).toHaveBeenCalledTimes(2)
    expect(lastFrame().character?.z).toBeLessThan(frames()[0].character?.z as number)
    act(() => setWorld({ from: 'home' }))
    expect(queue.size).toBe(0)
  })

  it('goes straight to the end with reduced motion', () => {
    reduced = true
    setWorld({ at: 'home' })
    render(<WorldCanvas />)
    act(() => travelTo('chat'))
    tick()
    expect(draw).toHaveBeenCalledTimes(2)
    expect(lastFrame().character).toEqual(standingPoint(platform('chat')))
    expect(lastFrame().weights).toMatchObject({ home: 0, tools: 1 })
    expect(queue.size).toBe(0)
  })

  it('pauses while the tab is hidden and catches up after', () => {
    setWorld({ at: 'home' })
    render(<WorldCanvas />)
    act(() => travelTo('resume'))
    hidden = true
    document.dispatchEvent(new Event('visibilitychange'))
    expect(queue.size).toBe(0)
    act(() => setWorld({ progress: 0.5 }))
    expect(queue.size).toBe(0)
    now += 5000
    hidden = false
    document.dispatchEvent(new Event('visibilitychange'))
    settle()
    expect(draw).toHaveBeenCalledTimes(2)
    expect(lastFrame().arrived).toBe(1)
  })

  it('switches to the strip under 768px', () => {
    setWorld({ at: 'home' })
    render(<WorldCanvas />)
    expect(lastFrame().mode).toBe('iso')
    size(390, 800)
    act(() => {
      window.dispatchEvent(new Event('resize'))
    })
    expect(lastFrame()).toMatchObject({ mode: 'strip', width: 390, quiet: true })
    expect(queue.size).toBe(0)
  })

  it('fails quietly without canvas support', () => {
    vi.mocked(HTMLCanvasElement.prototype.getContext).mockImplementation(() => null)
    setWorld({ at: 'home' })
    expect(() => render(<WorldCanvas />)).not.toThrow()
    expect(draw).not.toHaveBeenCalled()
  })

  it('cleans up when it unmounts', () => {
    setWorld({ at: 'home' })
    const { unmount } = render(<WorldCanvas />)
    act(() => travelTo('resume'))
    unmount()
    expect(queue.size).toBe(0)
    setWorld({ progress: 0.4 })
    expect(queue.size).toBe(0)
  })

  describe('walking', () => {
    const RIGHT = { x: 1, y: 0 }
    const begin = () => {
      setWorld({ at: 'home' })
      render(<WorldCanvas />)
      act(() => startWalking())
      settle()
    }

    // A frame's timestamp is when the frame began, often before the key press it answers.
    it('moves with reduced motion, one platform to a press, though the frame clock runs early', () => {
      reduced = true
      begin()
      act(() => setWorld({ heading: RIGHT }))
      act(() => tick(-10))
      expect(getWorld().near).toBe('resume')
      act(() => void settle())
      expect(getWorld().near).toBe('resume')
      expect(queue.size).toBe(0)
    })

    it('keeps walking through a resize with the arrow held', () => {
      begin()
      act(() => setWorld({ heading: RIGHT }))
      act(() => tick())
      size(1300, 900)
      act(() => void window.dispatchEvent(new Event('resize')))
      const before = lastFrame().character?.x as number
      act(() => tick(-5))
      for (let i = 0; i < 5; i++) act(() => tick())
      expect(queue.size).toBe(1)
      expect(lastFrame().character?.x).not.toBeCloseTo(before, 1)
    })

    it('opens the hidden path when the last lantern is the one underfoot', () => {
      setWorld({ lit: LANTERNS.filter((k) => k !== 'home') })
      begin()
      expect(getWorld().found).toContain('luminousFlow')
      expect(lastFrame().won).toBe(true)
    })

    it('stays on the platform that lit the last lantern', () => {
      setWorld({ lit: LANTERNS.filter((k) => k !== 'resume') })
      begin()
      act(() => setWorld({ heading: RIGHT }))
      for (let i = 0; i < 400 && getWorld().near !== 'resume'; i++) act(() => tick())
      const there = lastFrame().character as { x: number; y: number }
      act(() => setWorld({ heading: { x: 0, y: 0 } }))
      act(() => void settle())
      expect(getWorld().found).toContain('luminousFlow')
      const now = lastFrame().character as { x: number; y: number }
      expect(Math.hypot(now.x - there.x, now.y - there.y)).toBeLessThan(1)
    })
  })
})
