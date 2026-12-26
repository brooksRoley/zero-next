import { useRouter } from 'next/router'
import { useEffect, useLayoutEffect, type ReactNode, type RefObject } from 'react'
import { prefersReducedMotion } from 'src/lib/motion'
import { DURATION, EASING } from 'src/lib/ui/tactile'
import { chapterFor, keyForPath, surfaceFor } from 'src/lib/world/chapters'
import { project, type Pt } from 'src/lib/world/iso'
import { isHidden, platform, PLATFORMS, standingPoint } from 'src/lib/world/level'
import { restoreFound, restoreLit, reveal, setWorld, travelTo } from 'src/lib/world/store'

// Route and scroll → worldStore, and the palette attributes the CSS reads.
// Everything follows `router.pathname`, which hash links, query changes and
// shallow navigations leave alone, so none of them move the character.

// useLayoutEffect warns during server rendering; on the server there is nothing to lay out.
const useBrowserLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect

/** How far down the page the visitor is, 0 to 1. A page that doesn't scroll is at 0. */
function pageProgress(): number {
  const room = document.documentElement.scrollHeight - window.innerHeight
  return room > 0 ? Math.min(1, Math.max(0, window.scrollY / room)) : 0
}

export default function WorldProvider({ children }: { children: ReactNode }) {
  const { pathname } = useRouter()
  const surface = surfaceFor(pathname)
  const chapter = chapterFor(pathname).id
  const key = keyForPath(pathname)

  // On <html> too, so the page ground and anything portalled to <body> (the
  // level select) take the same palette as the wrapper below.
  useBrowserLayoutEffect(() => {
    const root = document.documentElement
    root.dataset.surface = surface
    root.dataset.chapter = chapter
    // Hash targets land below the sticky bar, not under it.
    root.style.scrollPaddingTop = surface === 'page' ? '4rem' : ''
  }, [surface, chapter])

  // Before the travel effect, so a find made by arriving is added to the remembered ones.
  useEffect(() => {
    restoreFound(isHidden)
    restoreLit((k) => PLATFORMS.some((p) => p.key === k))
  }, [])

  useBrowserLayoutEffect(() => {
    travelTo(key)
    // Arriving at a hidden platform, by link or by URL, is finding it.
    if (key && isHidden(key)) reveal(key)
  }, [key])

  useEffect(() => {
    if (!key) return
    let raf = 0
    const measure = () => {
      raf = 0
      setWorld({ progress: pageProgress() })
    }
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(measure)
    }
    // The browser may have restored a scroll position before this mounted.
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll, { passive: true })
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
    }
  }, [key])

  // In the server HTML the wrapper carries the palette, so no page flashes the wrong one.
  return (
    <div className="world-root" data-surface={surface} data-chapter={chapter}>
      {children}
    </div>
  )
}

const SLIDE_PX = 32
/** A page that takes longer than this to load brings the old one back, rather than leaving a blank. */
const GIVE_UP_MS = 2000

/** The camera's direction of travel on screen between two pages, SLIDE_PX long. */
export function travelOffset(fromPath: string, toPath: string): Pt {
  const from = keyForPath(fromPath)
  const to = keyForPath(toPath)
  if (!from || !to || from === to) return { x: 0, y: 0 }
  const a = project(standingPoint(platform(from)))
  const b = project(standingPoint(platform(to)))
  const length = Math.hypot(b.x - a.x, b.y - a.y) || 1
  return { x: Math.round(((b.x - a.x) / length) * SLIDE_PX), y: Math.round(((b.y - a.y) / length) * SLIDE_PX) }
}

/**
 * Slides the old page out against the camera and the new one in behind it, and
 * leaves the scroll to Next: the top for a link, the hash if there is one, and
 * where they were for Back (`scrollRestoration` in next.config.js).
 *
 * The page's own style is never touched: both moves are Web Animations, so when
 * one ends or is cancelled the page is simply visible. That is what keeps an
 * error, a cancelled load or a fast second click from leaving a blank page.
 */
export function usePageTransition(content: RefObject<HTMLElement>): void {
  const { events } = useRouter()

  useEffect(() => {
    const at = { path: window.location.pathname }
    let running: Animation | null = null
    let entering: Pt | null = null
    let timer: ReturnType<typeof setTimeout> | undefined

    const stop = () => {
      clearTimeout(timer)
      running?.cancel()
      running = null
    }
    const play = (frames: Keyframe[], options: KeyframeAnimationOptions) => {
      running = content.current?.animate?.(frames, options) ?? null
    }
    const pathOf = (url: string) => url.split('?')[0].split('#')[0]

    const onStart = (url: string, { shallow = false } = {}) => {
      stop()
      entering = null
      if (shallow || pathOf(url) === at.path || prefersReducedMotion()) return
      entering = travelOffset(at.path, url)
      play(
        [
          { opacity: 1, transform: 'none' },
          { opacity: 0, transform: `translate(${-entering.x}px, ${-entering.y}px)` },
        ],
        { duration: DURATION.ui, easing: EASING.exit, fill: 'forwards' },
      )
      timer = setTimeout(stop, GIVE_UP_MS)
    }

    const onComplete = (url: string) => {
      stop()
      at.path = pathOf(url)
      const hash = url.includes('#')
      if (!entering) return
      // Next scrolls to a hash target right after this; a moving page would put it off the mark.
      const { x, y } = hash ? { x: 0, y: 0 } : entering
      entering = null
      play(
        [
          { opacity: 0, transform: x || y ? `translate(${x}px, ${y}px)` : 'none' },
          { opacity: 1, transform: 'none' },
        ],
        { duration: DURATION.enter, easing: EASING.settle },
      )
    }

    const onError = () => {
      stop()
      entering = null
    }

    events.on('routeChangeStart', onStart)
    events.on('routeChangeComplete', onComplete)
    events.on('routeChangeError', onError)
    return () => {
      stop()
      events.off('routeChangeStart', onStart)
      events.off('routeChangeComplete', onComplete)
      events.off('routeChangeError', onError)
    }
  }, [events, content])
}
