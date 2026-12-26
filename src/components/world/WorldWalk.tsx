import { useRouter } from 'next/router'
import { useEffect, useRef, type MouseEvent, type PointerEvent } from 'react'
import { createGameTracker } from 'src/lib/analytics'
import { route } from 'src/lib/routes'
import { keyForPath, surfaceFor } from 'src/lib/world/chapters'
import type { Pt } from 'src/lib/world/iso'
import { LANTERNS } from 'src/lib/world/roam'
import { getWorld, setWorld, startWalking, stopWalking, subscribe, useWorld } from 'src/lib/world/store'

// Walking the world. Left or Right on a page (or "Walk" in the map) sets the page
// aside; the arrows then steer the character along the paths. Reaching a platform
// lights its lantern, and Enter opens the page it stands for. This file is the
// controls and the words; the canvas does the walking.
//
// Up and Down keep scrolling until a walk begins, and pages that are games keep
// every key: there, a walk starts from the map.

const ARROWS: Record<string, Pt> = {
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
}
const PAD: [key: string, label: string, sign: string, place: string][] = [
  ['ArrowUp', 'Walk up', '↑', 'col-start-2'],
  ['ArrowLeft', 'Walk left', '←', 'col-start-1 row-start-2'],
  ['ArrowDown', 'Walk down', '↓', 'col-start-2 row-start-2'],
  ['ArrowRight', 'Walk right', '→', 'col-start-3 row-start-2'],
]
const FOCUS_RING = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass-400'
const BUTTON = `flex h-11 items-center justify-center border border-ink-600 px-4 text-sm font-medium transition-colors duration-tap hover:bg-ink-800 ${FOCUS_RING}`

/** Is something under the focus already using the arrow keys? */
function arrowsTaken(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  if (target.isContentEditable || target.closest('input, textarea, select, video, audio, iframe, [role=dialog], [role=tablist], [role=slider], [role=radiogroup], [role=menu], [role=listbox], [role=grid], [role=application]')) return true
  for (let el: HTMLElement | null = target; el && el !== document.body; el = el.parentElement) {
    if (el.scrollWidth > el.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(el).overflowX)) return true
  }
  return false
}

/** The arrows held, added up: two make a diagonal, opposites cancel. */
function aim(held: Set<string>): void {
  let [x, y] = [0, 0]
  for (const k of held) {
    x += ARROWS[k].x
    y += ARROWS[k].y
  }
  const { heading } = getWorld()
  if (heading.x !== x || heading.y !== y) setWorld({ heading: { x, y } })
}
function press(held: Set<string>, key: string): void {
  held.add(key)
  aim(held)
}
function release(held: Set<string>, key: string): void {
  if (held.delete(key)) aim(held)
}

/** One press from a screen reader, a switch or the keyboard: walk on to the next platform, then stop. */
function nudge(held: Set<string>, key: string): void {
  const from = getWorld().near
  const stop = () => {
    clearTimeout(timer)
    unsubscribe()
    release(held, key)
  }
  const unsubscribe = subscribe(() => {
    const { near, walking } = getWorld()
    if (!walking || (near && near !== from)) stop()
  })
  // A dead end never arrives.
  const timer = setTimeout(stop, 6000)
  press(held, key)
}

/** From this width the page leaves room for the Walk button, so the arrows can start a walk. */
const ARROWS_FROM = '(min-width: 1024px)'
const mapIsOpen = () => !!document.querySelector('[role=dialog][aria-modal=true]')

export default function WorldWalk() {
  const router = useRouter()
  const { pathname } = router
  const walking = useWorld((s) => s.walking)
  const near = useWorld((s) => s.near)
  const lit = useWorld((s) => s.lit)
  const panel = useRef<HTMLDivElement>(null)
  const held = useRef(new Set<string>())
  const page = surfaceFor(pathname) === 'page' && !!keyForPath(pathname)
  const count = LANTERNS.filter((k) => lit.includes(k)).length
  const done = count === LANTERNS.length

  const enter = useRef(() => {})
  useEffect(() => {
    enter.current = () => {
      const { near: here, at } = getWorld()
      if (!here) return
      if (here === at) stopWalking()
      else router.push(route(here).href)
    }
  })

  // Arriving anywhere ends the walk.
  useEffect(() => stopWalking, [pathname])

  // Left or Right on a reading page starts one.
  useEffect(() => {
    if (!page || walking) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
      if (e.defaultPrevented || e.repeat || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || arrowsTaken(e.target)) return
      // Zoomed in, or with no Walk button to say what happened, the arrows pan the page.
      if ((window.visualViewport?.scale ?? 1) > 1 || !window.matchMedia(ARROWS_FROM).matches) return
      e.preventDefault()
      held.current.add(e.key)
      startWalking(ARROWS[e.key])
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [page, walking])

  useEffect(() => {
    if (!walking) return
    const keys = held.current
    const root = document.documentElement
    const back = document.activeElement
    root.dataset.walking = 'true'
    panel.current?.focus({ preventScroll: true })
    const game = createGameTracker('lanterns')
    const before = getWorld().lit.length
    // The game starts at the first new lantern: a walk that reaches nothing new isn't one.
    const unsubscribe = subscribe(() => game.update({ moveCount: getWorld().lit.length - before, finished: false }))

    // Capture, and no further: a game left running underneath must not hear these.
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return
      if (mapIsOpen()) return letGo()
      const onControl = e.target instanceof HTMLElement && !!e.target.closest('a, button')
      if (ARROWS[e.key]) press(keys, e.key)
      else if (e.key === 'Escape') stopWalking()
      else if (e.key === 'Enter' && !onControl) enter.current()
      else if (e.key === ' ' && !onControl) setWorld({ hops: getWorld().hops + 1 })
      else return
      e.preventDefault()
      e.stopPropagation()
    }
    const onKeyUp = (e: KeyboardEvent) => release(keys, e.key)
    const letGo = () => {
      keys.clear()
      aim(keys)
    }
    window.addEventListener('keydown', onKeyDown, true)
    window.addEventListener('keyup', onKeyUp, true)
    window.addEventListener('blur', letGo)
    window.addEventListener('pagehide', letGo)
    return () => {
      window.removeEventListener('keydown', onKeyDown, true)
      window.removeEventListener('keyup', onKeyUp, true)
      window.removeEventListener('blur', letGo)
      window.removeEventListener('pagehide', letGo)
      unsubscribe()
      keys.clear()
      delete root.dataset.walking
      const found = getWorld().lit.length - before
      game.update({ moveCount: found, finished: true }, { end: () => ({ lanterns: getWorld().lit.length }) })
      if (back instanceof HTMLElement && back.isConnected) back.focus({ preventScroll: true })
    }
  }, [walking])

  if (!walking) {
    return page ? (
      <button
        type="button"
        onClick={() => startWalking()}
        className={`world-chrome fixed bottom-4 right-4 z-30 hidden h-11 items-center gap-2 border border-ink-600 bg-ink-900 px-3 text-sm font-medium text-ink-100 transition-colors duration-tap hover:bg-ink-800 lg:flex print:hidden ${FOCUS_RING}`}
      >
        Walk <span aria-hidden="true">← →</span>
        <span className="text-ink-300">
          {count} of {LANTERNS.length} lanterns
        </span>
      </button>
    ) : null
  }

  const pad = (key: string) => ({
    onPointerDown: (e: PointerEvent<HTMLButtonElement>) => {
      e.currentTarget.setPointerCapture?.(e.pointerId)
      press(held.current, key)
    },
    onPointerUp: () => release(held.current, key),
    onPointerCancel: () => release(held.current, key),
    onLostPointerCapture: () => release(held.current, key),
    // A real press has already walked; this is a click with no pointer behind it.
    onClick: (e: MouseEvent) => {
      if (e.detail === 0) nudge(held.current, key)
    },
    onContextMenu: (e: { preventDefault: () => void }) => e.preventDefault(),
  })

  return (
    <div
      ref={panel}
      role="region"
      aria-label="Walking the map"
      tabIndex={-1}
      className="world-chrome pointer-events-none fixed inset-x-0 bottom-0 z-40 flex max-h-[calc(100dvh-4rem)] flex-wrap items-end justify-center gap-3 overflow-y-auto p-4 focus:outline-none"
    >
      <div className="pointer-events-auto w-full max-w-md border border-ink-600 bg-ink-900 p-4 text-ink-100">
        {/* Announces platforms only; "out on the path" between each pair would be noise. */}
        <p aria-live="polite" className="sr-only">
          {near ? route(near).label : ''}
        </p>
        <p aria-hidden="true" className="text-lg font-semibold text-ink-50">
          {near ? route(near).label : 'Out on the path'}
        </p>
        <p className="mt-1 text-sm text-ink-200">
          {done
            ? 'Every lantern is lit, and a hidden path has opened.'
            : `${count} of ${LANTERNS.length} lanterns lit. Light them all to open a hidden path.`}
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => enter.current()} aria-disabled={!near} className={`${BUTTON} text-ink-50 aria-disabled:text-ink-300`}>
            Go in
          </button>
          {done && (
            <button type="button" onClick={() => router.push(route('luminousFlow').href)} className={`${BUTTON} text-brass-400`}>
              See what opened
            </button>
          )}
          <button type="button" onClick={stopWalking} className={BUTTON}>
            Back to the page
          </button>
          <p className="walk-keys text-xs text-ink-300">Arrows walk, Enter goes in, Space hops, Esc goes back</p>
        </div>
      </div>
      <div className="walk-pad pointer-events-auto grid-cols-3 gap-1">
        {PAD.map(([key, label, sign, place]) => (
          <button
            key={key}
            type="button"
            aria-label={label}
            {...pad(key)}
            className={`flex h-12 w-12 touch-none select-none items-center justify-center border border-ink-600 bg-ink-900 text-lg text-ink-50 active:bg-ink-800 ${place} ${FOCUS_RING}`}
          >
            {sign}
          </button>
        ))}
      </div>
    </div>
  )
}
