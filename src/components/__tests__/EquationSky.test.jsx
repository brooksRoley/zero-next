// @vitest-environment jsdom
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import fs from 'fs'
import path from 'path'
import EquationSky from 'src/components/EquationSky'
import { CURVES } from 'src/lib/mathCurves'

// jsdom has no 2D canvas. A context whose every method is a no-op lets the
// component run its real set-up and draw code without a browser.
function fakeContext() {
  const target = {}
  return new Proxy(target, {
    get(t, prop) {
      if (prop === 'createImageData') return (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) })
      if (prop in t) return t[prop]
      return () => {}
    },
  })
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
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => fakeContext())
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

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

describe('the home page', () => {
  it('runs the equations in the low-orbit zone, above space', () => {
    const home = fs.readFileSync(path.join(process.cwd(), 'src/pages/index.tsx'), 'utf8')
    const orbit = home.indexOf('id="orbit"')
    expect(orbit).toBeGreaterThan(-1)
    expect(home.indexOf('<EquationSky />')).toBeGreaterThan(orbit)
    expect(home.indexOf('<EquationSky />')).toBeLessThan(home.indexOf('id="space"'))
  })
})
