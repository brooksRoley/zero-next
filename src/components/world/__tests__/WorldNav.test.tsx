// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import type { AnchorHTMLAttributes } from 'react'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const router = vi.hoisted(() => {
  const handlers = new Map<string, Set<(...a: unknown[]) => void>>()
  return {
    pathname: '/resume',
    events: {
      on: (e: string, fn: (...a: unknown[]) => void) => void (handlers.get(e) ?? handlers.set(e, new Set()).get(e)!).add(fn),
      off: (e: string, fn: (...a: unknown[]) => void) => void handlers.get(e)?.delete(fn),
      emit: (e: string, ...a: unknown[]) => handlers.get(e)?.forEach((fn) => fn(...a)),
    },
  }
})
// The hidden set is the level's to choose; these tests are about what the nav does with one.
vi.mock('src/lib/world/level', async (original) => {
  const level = await original<typeof import('src/lib/world/level')>()
  return {
    ...level,
    PLATFORMS: level.PLATFORMS.map((p) => ({ ...p, hidden: p.key === 'luminousFlow' ? true : undefined })),
    isHidden: (key: string) => key === 'luminousFlow',
  }
})
vi.mock('next/router', () => ({ useRouter: () => router }))
vi.mock('next/link', () => ({
  default: ({ href, prefetch: _prefetch, children, ...rest }: AnchorHTMLAttributes<HTMLAnchorElement> & { prefetch?: boolean }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}))
// eslint-config-next forbids <img>; a span carries the alt text just as well here.
vi.mock('next/image', () => ({ default: ({ alt }: { alt: string }) => <span role="img" aria-label={alt} /> }))
// The two dynamic imports are pictures; LevelPicture is rendered directly below.
vi.mock('next/dynamic', () => ({ default: () => () => null }))

import LevelPicture from 'src/components/world/LevelPicture'
import WorldNav from 'src/components/world/WorldNav'
import { INTERNAL_ROUTE_KEYS, route } from 'src/lib/routes'
import { CHAPTERS } from 'src/lib/world/chapters'
import { reveal, setWorld } from 'src/lib/world/store'

// Node's own localStorage shadows jsdom's, so tests bring one (as in playerId.test.ts).
function memoryStorage() {
  const data = new Map<string, string>()
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) }
}

const HIDDEN = route('luminousFlow')
const hrefs = (el: Element) => [...el.querySelectorAll('a')].map((a) => a.getAttribute('href'))
const mapButton = () => screen.getByRole('button', { name: 'Map' })
const openMap = () => {
  render(<WorldNav />)
  fireEvent.click(mapButton())
  return screen.getByRole('dialog', { name: 'Map' })
}
const press = (key: string, shiftKey = false) => fireEvent.keyDown(document.activeElement ?? document.body, { key, shiftKey })

beforeEach(() => {
  router.pathname = '/resume'
  vi.stubGlobal('localStorage', memoryStorage())
  setWorld({ found: [], at: null, from: null })
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('quick links', () => {
  it('are real links in the order the nav has always had', () => {
    render(<WorldNav />)
    const list = within(screen.getByRole('navigation', { name: 'Site' })).getByRole('list')
    expect([...list.querySelectorAll('a')].map((a) => a.textContent)).toEqual(['Resume', 'Basketball', 'Games', 'GitHub', 'Contact'])
    expect(hrefs(list)).toEqual((['resume', 'basketball', 'theater', 'github', 'intake'] as const).map((k) => route(k).href))
  })

  it.each([
    ['/resume', 'Resume', 'page'],
    ['/theater', 'Games', 'page'],
    ['/games/hardwood', 'Basketball', 'true'],
    ['/posts/go/puzzles/[id]', 'Games', 'true'],
  ])('on %s only %s is current', (pathname, label, value) => {
    router.pathname = pathname
    render(<WorldNav />)
    const current = [...document.querySelectorAll('[aria-current]')]
    expect(current.map((a) => [a.textContent, a.getAttribute('aria-current')])).toEqual([[label, value]])
  })

  it('without JavaScript, the server HTML links every section and drops the dead Map button', () => {
    const html = renderToString(<WorldNav />)
    const noscript = html.match(/<noscript>.*<\/noscript>/)![0]
    for (const key of ['basketball', 'theater', 'github', 'intake'] as const) expect(noscript).toContain(`href="${route(key).href}"`)
    expect(html.replace(noscript, '')).toContain(`href="${route('resume').href}"`)
    expect(noscript).toContain('.world-map-button{display:none')
  })

  it('keeps the bar at 4rem on stages, which size their boards around it', () => {
    router.pathname = '/games/cloudfall'
    render(<WorldNav />)
    expect(screen.getByRole('navigation', { name: 'Site' }).className).toMatch(/\bsticky\b.*\bh-16\b/)
  })
})

describe('level select', () => {
  it('lists every internal page that is not hidden, once, under its chapter', () => {
    const dialog = openMap()
    const internal = hrefs(dialog).filter((h) => h?.startsWith('/'))
    const expected = INTERNAL_ROUTE_KEYS.filter((k) => k !== 'luminousFlow').map((k) => route(k).href)
    expect([...internal].sort()).toEqual([...expected].sort())
    expect(within(dialog).getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(
      Object.values(CHAPTERS).map((c) => c.name),
    )
    const work = within(within(dialog).getByRole('region', { name: CHAPTERS.resume.name })).getByRole('link', { name: 'Work' })
    expect(work.getAttribute('href')).toBe(route('consulting').href)
  })

  it('marks the page the visitor is on', () => {
    const dialog = openMap()
    expect([...dialog.querySelectorAll('[aria-current="page"]')].map((a) => a.textContent)).toEqual(['Resume'])
  })

  it('says how many paths are hidden, and nothing that gives one away', () => {
    openMap()
    expect(screen.getByText('1 path still hidden')).toBeTruthy()
    expect(document.documentElement.outerHTML).not.toContain(HIDDEN.href)
    expect(document.documentElement.outerHTML).not.toContain(HIDDEN.label)
  })

  it('lists a hidden page as soon as it is found', () => {
    const dialog = openMap()
    act(() => reveal('luminousFlow'))
    expect(within(dialog).getByRole('link', { name: HIDDEN.label }).getAttribute('href')).toBe(HIDDEN.href)
    expect(screen.getByText('Every path found')).toBeTruthy()
  })

  it('shows which lanterns are lit, and how many', () => {
    act(() => setWorld({ lit: ['home', 'resume'] }))
    const dialog = openMap()
    const marked = within(dialog).getAllByRole('link').filter((a) => /lantern lit/.test(a.textContent ?? ''))
    expect(marked.map((a) => a.getAttribute('href')).sort()).toEqual(['/', '/resume'])
    expect(within(dialog).getByText(/2 of \d+ lanterns lit/)).toBeTruthy()
    act(() => setWorld({ lit: [] }))
  })

  it('keeps Tab inside, in both directions', () => {
    const dialog = openMap()
    const close = within(dialog).getByRole('button', { name: 'Close' })
    // The first stop is the walk; the dialog still opens on Close.
    const walk = within(dialog).getByRole('button', { name: 'Walk it' })
    const links = within(dialog).getAllByRole('link')
    expect(document.activeElement).toBe(close)
    walk.focus()
    press('Tab', true)
    expect(document.activeElement).toBe(links[links.length - 1])
    press('Tab')
    expect(document.activeElement).toBe(walk)
    act(() => (document.activeElement as HTMLElement).blur())
    press('Tab')
    expect(document.activeElement).toBe(walk)
  })

  it('makes the page behind it inert, and undoes that on Escape with focus back on Map', () => {
    openMap()
    const page = screen.getByRole('navigation', { name: 'Site', hidden: true }).parentElement!
    expect(page.hasAttribute('inert')).toBe(true)
    press('Escape')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(page.hasAttribute('inert')).toBe(false)
    expect(document.activeElement).toBe(mapButton())
  })

  it('keeps its key presses from a game listening on the window', () => {
    openMap()
    const game = vi.fn()
    window.addEventListener('keydown', game)
    press(' ')
    press('Tab')
    window.removeEventListener('keydown', game)
    expect(game).not.toHaveBeenCalled()
  })

  it.each(['routeChangeStart', 'hashChangeStart'])('closes on %s', (event) => {
    openMap()
    act(() => void router.events.emit(event, '/theater', { shallow: false }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(mapButton())
  })
})

describe('level select picture', () => {
  it('is hidden from assistive tech and Tab, and only repeats links from the list', () => {
    const { container } = render(<LevelPicture onHover={() => {}} />)
    expect(container.firstElementChild!.getAttribute('aria-hidden')).toBe('true')
    const spots = [...container.querySelectorAll('a')]
    expect(spots).toHaveLength(INTERNAL_ROUTE_KEYS.length - 1)
    expect(spots.every((a) => a.tabIndex === -1)).toBe(true)
    expect(container.innerHTML).not.toContain(HIDDEN.href)
    act(() => reveal('luminousFlow'))
    expect(container.innerHTML).toContain(HIDDEN.href)
  })

  it('places every platform inside the picture', () => {
    const { container } = render(<LevelPicture onHover={() => {}} />)
    for (const a of container.querySelectorAll('a')) {
      const [left, top, width, height] = [a.style.left, a.style.top, a.style.width, a.style.height].map(parseFloat)
      expect(left, a.title).toBeGreaterThanOrEqual(0)
      expect(top, a.title).toBeGreaterThanOrEqual(0)
      expect(left + width, a.title).toBeLessThanOrEqual(100)
      expect(top + height, a.title).toBeLessThanOrEqual(100)
    }
  })
})
