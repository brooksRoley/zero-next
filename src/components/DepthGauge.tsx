import { forwardRef, useImperativeHandle, useRef, type MouseEvent } from 'react'
import { BOTTOM, readout, TOP, ZONE_BY_ID, ZONES, type ZoneId } from 'src/lib/deepDive'

// The home page's navigation: an altimeter on the right edge. One mark per
// zone (a link to its section, so it works without JavaScript), a marker for
// where you are, and a readout in metres. The marker and readout move with the
// scroll without React; the page calls `update(altitude)` from its scroll
// handler. Colours are the page's --z-* variables.

export type DepthGaugeHandle = { update: (altitude: number) => void }

type Props = {
  current: ZoneId
  onJump: (id: ZoneId, event: MouseEvent<HTMLAnchorElement>) => void
}

const RAIL_PX = 232
const START = ZONE_BY_ID.surface.altitude

/** Where an altitude sits on the rail, 0 (top) to 1 (bottom). */
export function railFraction(altitude: number): number {
  return Math.max(0, Math.min(1, (TOP - altitude) / (TOP - BOTTOM)))
}

const DepthGauge = forwardRef<DepthGaugeHandle, Props>(function DepthGauge({ current, onJump }, ref) {
  const marker = useRef<HTMLSpanElement>(null)
  const text = useRef<HTMLSpanElement>(null)

  useImperativeHandle(ref, () => ({
    update(altitude: number) {
      if (marker.current) marker.current.style.transform = `translateY(${railFraction(altitude) * RAIL_PX}px)`
      if (text.current) text.current.textContent = readout(altitude)
    },
  }))

  return (
    <nav
      aria-label="Depth"
      className="fixed right-2 top-1/2 z-20 -translate-y-1/2 border border-[var(--z-muted)] bg-[var(--z-ground)] px-2 py-3 text-[var(--z-body)] sm:right-4"
    >
      <div className="relative mx-auto w-6" style={{ height: RAIL_PX }}>
        <span aria-hidden className="absolute left-1/2 top-0 h-full w-px -translate-x-1/2 bg-[var(--z-muted)]" />
        <span
          ref={marker}
          aria-hidden
          style={{ transform: `translateY(${railFraction(START) * RAIL_PX}px)` }}
          className="absolute left-1/2 top-0 -ml-[7px] -mt-[7px] h-3.5 w-3.5 border-2 border-[var(--z-accent)] bg-[var(--z-ground)]"
        />
        <ul>
          {ZONES.map((z) => {
            const here = z.id === current
            return (
              <li key={z.id} className="absolute left-1/2 -translate-x-1/2 -translate-y-1/2" style={{ top: railFraction(z.altitude) * RAIL_PX }}>
                <a
                  href={`#${z.id}`}
                  onClick={(e) => onJump(z.id, e)}
                  aria-label={`Go to ${z.name}`}
                  aria-current={here ? 'location' : undefined}
                  className="group relative flex h-6 w-6 items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--z-accent)]"
                >
                  <span
                    aria-hidden
                    className={`block h-0.5 ${here ? 'w-4 bg-[var(--z-accent)]' : 'w-2.5 bg-[var(--z-muted)] group-hover:w-4'}`}
                  />
                  <span
                    aria-hidden
                    className={`pointer-events-none absolute right-9 whitespace-nowrap border border-[var(--z-muted)] bg-[var(--z-ground)] px-2 py-0.5 font-mono text-[11px] opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 ${here ? '2xl:opacity-100' : ''}`}
                  >
                    {z.name}
                  </span>
                </a>
              </li>
            )
          })}
        </ul>
      </div>
      <span
        ref={text}
        aria-hidden
        className="mx-auto mt-2 block h-24 w-6 rotate-180 whitespace-nowrap text-center font-mono text-[10px] leading-6 [writing-mode:vertical-rl]"
      >
        {readout(START)}
      </span>
    </nav>
  )
})

export default DepthGauge
