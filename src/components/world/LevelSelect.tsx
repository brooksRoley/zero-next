import dynamic from 'next/dynamic'
import Link from 'next/link'
import { useRouter } from 'next/router'
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { INTERNAL_ROUTE_KEYS, ROUTE_KEYS, ROUTES, route, type RouteKey } from 'src/lib/routes'
import { CHAPTER_OF, CHAPTERS, keyForPath, type ChapterId } from 'src/lib/world/chapters'
import { isHidden } from 'src/lib/world/level'
import { LANTERNS } from 'src/lib/world/roam'
import { startWalking, useWorld } from 'src/lib/world/store'

// The whole site as a list of real links, grouped by chapter. The picture above
// it is decoration, and its platforms are only a second place to click the same
// links. A hidden page stays out of the document until it has been found.

const LevelPicture = dynamic(() => import('src/components/world/LevelPicture'), { ssr: false })

const FOCUS_RING = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass-400'
const FOCUSABLE = 'a[href]:not([tabindex="-1"]), button:not([disabled]):not([tabindex="-1"])'

type Props = {
  onClose: () => void
  /** The button that opened the map. Named, not read from the document: Safari doesn't focus a clicked button. */
  opener: RefObject<HTMLElement>
}

export default function LevelSelect({ onClose, opener }: Props) {
  const { events, pathname } = useRouter()
  const overlay = useRef<HTMLDivElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const closeButton = useRef<HTMLButtonElement>(null)
  const found = useWorld((s) => s.found)
  const lit = useWorld((s) => s.lit)
  const [hovered, setHovered] = useState<RouteKey | null>(null)

  const keys = useMemo(() => INTERNAL_ROUTE_KEYS.filter((k) => !isHidden(k) || found.includes(k)), [found])
  const unfound = INTERNAL_ROUTE_KEYS.length - keys.length
  const here = keyForPath(pathname)

  // Everything outside the dialog goes inert while it is open, and focus goes
  // back to the button that opened it. `inert` is set on the DOM because React 18
  // doesn't know the attribute.
  useEffect(() => {
    const button = opener.current
    const others = [...document.body.children].filter(
      // Next's route announcer is a live region: inert would silence it.
      (el) => el !== overlay.current && el.tagName !== 'NEXT-ROUTE-ANNOUNCER' && !el.hasAttribute('inert'),
    )
    others.forEach((el) => el.setAttribute('inert', ''))
    closeButton.current?.focus()
    return () => {
      others.forEach((el) => el.removeAttribute('inert'))
      if (button?.isConnected) button.focus({ preventScroll: true })
    }
  }, [opener])

  useEffect(() => {
    // Capture, and no further: a game listening on the window must not play
    // the visitor's Tab and Space as moves while the map is up.
    const onKeyDown = (e: KeyboardEvent) => {
      e.stopPropagation()
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
      } else if (e.key === 'Tab' && panel.current) {
        const stops = [...panel.current.querySelectorAll<HTMLElement>(FOCUSABLE)]
        const first = stops[0]
        const last = stops[stops.length - 1]
        const active = document.activeElement
        const inside = stops.includes(active as HTMLElement)
        if (e.shiftKey ? !inside || active === first : !inside || active === last) {
          e.preventDefault()
          ;(e.shiftKey ? last : first)?.focus()
        }
      }
    }
    document.addEventListener('keydown', onKeyDown, true)
    events.on('routeChangeStart', onClose)
    events.on('hashChangeStart', onClose)
    return () => {
      document.removeEventListener('keydown', onKeyDown, true)
      events.off('routeChangeStart', onClose)
      events.off('hashChangeStart', onClose)
    }
  }, [events, onClose])

  const chapters = (Object.keys(CHAPTERS) as ChapterId[]).map((id) => ({
    id,
    name: CHAPTERS[id].name,
    keys: keys.filter((k) => (CHAPTER_OF[k] ?? 'home') === id),
  }))

  const linkClass = (k: RouteKey) =>
    `flex min-h-[2.75rem] items-center border-l-2 px-3 py-1 text-sm transition-colors duration-tap hover:bg-ink-700 md:min-h-[2rem] ${FOCUS_RING} ${
      k === here ? 'border-brass-400 font-semibold text-ink-50' : 'border-transparent text-ink-100'
    } ${k === hovered ? 'bg-ink-700' : ''}`

  return createPortal(
    <div
      ref={overlay}
      className="world-chrome fixed inset-0 z-[60] flex bg-[rgb(var(--world-ink)/0.3)] sm:p-6"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby="level-select-title"
        tabIndex={-1}
        className="relative m-auto h-full w-full max-w-5xl overflow-y-auto overscroll-contain border border-ink-600 bg-ink-900 text-ink-100 shadow-2xl focus:outline-none sm:h-auto sm:max-h-full motion-safe:animate-fadeIn"
      >
        <div className="sticky top-0 z-10 flex h-14 items-center justify-between border-b border-ink-700 bg-ink-900 pl-4 pr-2">
          <h2 id="level-select-title" className="text-base font-semibold text-ink-50">
            Map
          </h2>
          <button
            type="button"
            disabled={!here}
            onClick={() => {
              onClose()
              // After the dialog has handed focus back, so the walk can take it.
              setTimeout(startWalking)
            }}
            className={`ml-auto h-11 px-3 text-sm font-medium text-brass-400 transition-colors duration-tap hover:bg-ink-700 disabled:hidden ${FOCUS_RING}`}
          >
            Walk it
          </button>
          <button
            ref={closeButton}
            type="button"
            onClick={onClose}
            className={`h-11 px-3 text-sm text-ink-100 transition-colors duration-tap hover:bg-ink-700 ${FOCUS_RING}`}
          >
            Close
          </button>
        </div>

        <LevelPicture onHover={setHovered} />

        <div className="grid gap-x-6 gap-y-5 p-4 sm:grid-cols-2 lg:grid-cols-6">
          {chapters.map(({ id, name, keys: inChapter }) => (
            <section key={id} aria-labelledby={`level-select-${id}`} className={id === 'games' ? 'lg:col-span-2' : ''}>
              <h3 id={`level-select-${id}`} className="mb-1 px-3 text-xs font-semibold uppercase tracking-wider text-ink-300">
                {name}
                {lit.length > 0 && (
                  <span className="ml-2 font-normal normal-case tracking-normal">
                    {inChapter.filter((k) => lit.includes(k)).length} of {inChapter.length} lit
                  </span>
                )}
              </h3>
              <ul className={id === 'games' ? 'lg:columns-2 lg:gap-x-2' : ''}>
                {inChapter.map((k) => (
                  <li key={k} className="break-inside-avoid">
                    {/* No prefetch: opening the map would otherwise download every page on the site. */}
                    <Link
                      href={route(k).href}
                      prefetch={false}
                      aria-current={k === here ? (route(k).href === pathname ? 'page' : 'true') : undefined}
                      className={linkClass(k)}
                    >
                      {route(k).label}
                      {lit.includes(k) && (
                        <>
                          <span aria-hidden="true" className="ml-2 h-2 w-2 shrink-0 bg-brass-400" />
                          <span className="sr-only">, lantern lit</span>
                        </>
                      )}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-x-2 border-t border-ink-700 px-4 py-2 text-sm text-ink-300">
          {ROUTE_KEYS.filter((k) => ROUTES[k].external).map((k) => (
            <a
              key={k}
              href={route(k).href}
              target="_blank"
              rel="noopener noreferrer"
              className={`flex h-11 items-center px-3 text-ink-100 transition-colors duration-tap hover:bg-ink-700 ${FOCUS_RING}`}
            >
              {route(k).label}
            </a>
          ))}
          <p className="ml-auto px-3">
            {LANTERNS.filter((k) => lit.includes(k)).length} of {LANTERNS.length} lanterns lit
          </p>
          <p className="px-3">
            {unfound === 0 ? 'Every path found' : `${unfound} ${unfound === 1 ? 'path' : 'paths'} still hidden`}
          </p>
        </div>
      </div>
    </div>,
    document.body,
  )
}
