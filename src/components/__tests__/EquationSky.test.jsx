// @vitest-environment jsdom
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import fs from 'fs'
import path from 'path'
import EquationSky from 'src/components/EquationSky'
import { CURVES } from 'src/lib/mathCurves'

// jsdom has no 2D canvas. A context whose every method is a no-op lets the
// component run its real set-up and draw code without a browser. Each call is
// logged on the canvas, so a test can ask whether a tile was drawn after it
// was last cleared (fitCanvas resizes, which clears, then calls setTransform).
function fakeContext(canvas) {
  const log = (canvas.__calls ??= [])
  const target = {}
  return new Proxy(target, {
    get(t, prop) {
      if (prop === 'createImageData') return (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) })
      if (prop in t) return t[prop]
      return () => log.push(String(prop))
    },
  })
}

const DRAWS = new Set(['fillRect', 'stroke', 'drawImage'])
const drawnSinceCleared = (canvas) => {
  const calls = canvas.__calls ?? []
  return calls.slice(calls.lastIndexOf('setTransform') + 1).some((c) => DRAWS.has(c))
}

// An IntersectionObserver the test drives by hand.
class FakeObserver {
  static last = null
  constructor(callback) {
    this.callback = callback
    this.targets = []
    FakeObserver.last = this
  }
  observe(el) {
    this.targets.push(el)
  }
  disconnect() {}
  fire(entries) {
    this.callback(entries.map(([target, isIntersecting]) => ({ target, isIntersecting })))
  }
}

function setReducedMotion(reduce) {
  window.matchMedia = vi.fn().mockImplementation((query) => ({
    matches: reduce && query.includes('reduce'),
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }))
}

beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function () {
    return fakeContext(this)
  })
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  delete window.IntersectionObserver
})

// Tiles report their own width; give each a new one to force a real resize.
function setTileWidth(container, w) {
  container.querySelectorAll('canvas').forEach((c) => Object.defineProperty(c, 'clientWidth', { value: w, configurable: true }))
}

describe('EquationSky', () => {
  it('shows every equation with its name and formula as text, the drawing hidden from screen readers', () => {
    setReducedMotion(false)
    const { container } = render(<EquationSky />)
    for (const { name, formula } of CURVES) {
      expect(screen.getByText(name)).toBeTruthy()
      expect(screen.getByText(formula)).toBeTruthy()
    }
    const canvases = container.querySelectorAll('canvas')
    expect(canvases).toHaveLength(CURVES.length)
    canvases.forEach((c) => expect(c.getAttribute('aria-hidden')).toBe('true'))
  })

  it('plays by default and can be paused (WCAG 2.2.2)', () => {
    setReducedMotion(false)
    render(<EquationSky />)
    const button = screen.getByRole('button', { name: 'pause the equations' })
    fireEvent.click(button)
    expect(screen.getByRole('button', { name: 'play the equations' })).toBeTruthy()
  })

  it('starts still for visitors who ask for reduced motion, and they can still choose to play', () => {
    setReducedMotion(true)
    render(<EquationSky />)
    fireEvent.click(screen.getByRole('button', { name: 'play the equations' }))
    expect(screen.getByRole('button', { name: 'pause the equations' })).toBeTruthy()
  })

  it('offers no button where the browser cannot draw', () => {
    setReducedMotion(false)
    HTMLCanvasElement.prototype.getContext.mockImplementation(() => null)
    render(<EquationSky />)
    expect(screen.queryByRole('button')).toBeNull()
  })
})

describe('EquationSky while paused', () => {
  it('redraws every tile after a resize, on screen or not', () => {
    setReducedMotion(true) // starts paused
    window.IntersectionObserver = FakeObserver
    const { container } = render(<EquationSky />)
    const canvases = [...container.querySelectorAll('canvas')]
    const io = FakeObserver.last
    // The gallery is on screen; only the first two tiles are.
    io.fire([[container.querySelector('ul'), true], ...canvases.map((c, i) => [c, i < 2])])
    setTileWidth(container, 210)
    fireEvent(window, new Event('resize'))
    canvases.forEach((c) => expect(drawnSinceCleared(c), c.dataset.curve).toBe(true))
  })

  it('draws a tile that scrolls into view, instead of leaving it blank', () => {
    setReducedMotion(true)
    window.IntersectionObserver = FakeObserver
    const { container } = render(<EquationSky />)
    const canvases = [...container.querySelectorAll('canvas')]
    const io = FakeObserver.last
    io.fire(canvases.map((c) => [c, false]))
    canvases.forEach((c) => (c.__calls.length = 0))
    io.fire([[canvases[5], true]])
    expect(canvases[5].__calls.some((c) => DRAWS.has(c))).toBe(true)
    expect(canvases[4].__calls).toHaveLength(0)
  })
})

describe('the home page', () => {
  const home = fs.readFileSync(path.join(process.cwd(), 'src/pages/index.tsx'), 'utf8')

  it('runs the equations in Space, the last zone, so the pause button comes after the h1 in tab order', () => {
    const at = home.indexOf('<EquationSky />')
    expect(at).toBeGreaterThan(home.indexOf('<h1'))
    expect(at).toBeGreaterThan(home.indexOf('<Zone id="space"'))
    expect(home.indexOf('<Zone id="space"')).toBeGreaterThan(home.indexOf('<Zone id="clouds"'))
  })
})
