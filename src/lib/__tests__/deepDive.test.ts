// @vitest-environment jsdom
import { describe, it, expect } from 'vitest'
import { createElement } from 'react'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { renderToStaticMarkup } from 'react-dom/server'
import {
  altitudeAt,
  BOTTOM,
  contrast,
  hexToRgb,
  metresAt,
  mix,
  PAGE_ORDER,
  readout,
  TOP,
  worstContrast,
  ZONE_BY_ID,
  zoneAt,
  ZONES,
} from 'src/lib/deepDive'
import { railFraction } from 'src/components/DepthGauge'
import { CHAPTERS } from 'src/lib/world/chapters'
import { getWorld } from 'src/lib/world/store'
import { AVAILABILITY, HEADLINE } from 'src/lib/resume'
import Home from 'src/pages/index'

// 2026-12-25: the drawn sea and night mode are gone (docs/isometric-world.md),
// so the per-altitude contrast sweeps became checks on the light home palette.
describe('copy stays readable on the light home palette', () => {
  const { sky, top, ink, body, muted, accent } = CHAPTERS.home
  const [high, low] = sky.map(hexToRgb)

  it.each(Object.entries({ ink, body, muted, accent }))('%s meets 4.5:1 on the card face and across the sky', (_name, colour) => {
    const fg = hexToRgb(colour)
    expect(contrast(fg, hexToRgb(top))).toBeGreaterThanOrEqual(4.5)
    expect(worstContrast(fg, (t) => mix(high, low, t), 0, 1, 0.02).ratio).toBeGreaterThanOrEqual(4.5)
  })
})

// The server-rendered page is what a visitor without JavaScript gets, and what
// everyone sees first. The sky used to be added above the hero after load,
// which shifted the layout and put two sections ahead of the h1.
describe('the page as served', () => {
  const html = renderToStaticMarkup(createElement(Home))

  it('has every zone, in page order, before any script runs', () => {
    const ids = [...html.matchAll(/<section id="(\w+)"/g)].map((m) => m[1])
    expect(ids).toEqual(PAGE_ORDER)
    expect([...PAGE_ORDER].sort()).toEqual(ZONES.map((z) => z.id).sort())
  })

  it('puts the h1, the pitch and the resume link ahead of everything else', () => {
    const h1 = html.indexOf('<h1')
    expect(h1).toBeGreaterThan(-1)
    expect(h1).toBeLessThan(html.indexOf('<h2'))
    expect(html.indexOf(HEADLINE)).toBeGreaterThan(h1)
    expect(html.indexOf(AVAILABILITY)).toBeLessThan(html.indexOf('<a '))
    expect(html.slice(html.indexOf('<a ')).match(/href="([^"]+)"/)?.[1]).toBe('/resume')
    expect(html.search(/<a |<button/)).toBeGreaterThan(h1)
  })

  it('has a target for every jump link', () => {
    const targets = [...html.matchAll(/href="#(\w+)"/g)].map((m) => m[1])
    expect(new Set(targets)).toEqual(new Set(PAGE_ORDER))
    for (const id of targets) expect(html).toContain(`id="${id}"`)
  })
})

describe('the loose tile', () => {
  it('uncovers the path, says so once, and links to no art piece', () => {
    render(createElement(Home))
    const status = screen.getByRole('status')
    expect(status.textContent).toBe('')
    const tile = screen.getByRole('button', { name: 'lift the loose tile' })
    fireEvent.click(tile)
    expect(getWorld().found).toEqual(['luminousFlow'])
    expect(status.textContent).toMatch(/on the map/)
    expect(tile.getAttribute('aria-disabled')).toBe('true')
    expect(document.querySelector('a[href*="luminous"]')).toBeNull()

    // A returning visitor sees the line but does not hear it announced again.
    cleanup()
    render(createElement(Home))
    expect(screen.getByRole('status').textContent).toBe('')
    expect(screen.getByText(/on the map/)).toBeTruthy()
    cleanup()
  })
})

describe('scroll to altitude', () => {
  const centers = PAGE_ORDER.map((_, i) => 400 + i * 800) // one 800px screen per zone

  it('reads each zone’s altitude when it is centred', () => {
    PAGE_ORDER.forEach((id, i) => expect(altitudeAt(centers[i], centers), id).toBeCloseTo(ZONE_BY_ID[id].altitude))
  })

  it('interpolates between floors and holds past either end', () => {
    expect(altitudeAt((centers[2] + centers[3]) / 2, centers)).toBeCloseTo(-2.5)
    expect(altitudeAt(centers[0] - 800, centers)).toBe(0)
    expect(altitudeAt(centers[6] + 800, centers)).toBe(TOP)
  })

  it('cuts from the floor to the clouds without passing the zones between', () => {
    const floor = PAGE_ORDER.indexOf('abyss')
    for (let y = centers[floor]; y <= centers[floor + 1]; y += 20) {
      expect(['abyss', 'clouds']).toContain(zoneAt(altitudeAt(y, centers)).id)
    }
  })
})

describe('the depth gauge', () => {
  it('reads metres the way the labels on the page do', () => {
    expect(readout(0)).toBe('at the surface')
    expect(metresAt(-1)).toBe(-100)
    expect(metresAt(-2)).toBe(-600)
    expect(readout(-3)).toBe('2.5 km deep')
    expect(readout(-4)).toBe('5.0 km deep')
    expect(readout(1.3)).toBe('2.0 km up')
    expect(readout(2.6)).toBe('100 km up')
  })

  it('moves monotonically with altitude', () => {
    for (let z = -5; z < 3; z += 0.05) expect(metresAt(z + 0.05)).toBeGreaterThanOrEqual(metresAt(z))
  })

  it('puts the top zone at the top of the rail and the floor at the bottom', () => {
    expect(railFraction(TOP)).toBe(0)
    expect(railFraction(BOTTOM)).toBe(1)
    expect(railFraction(99)).toBe(0)
  })
})
