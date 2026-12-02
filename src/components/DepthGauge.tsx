import { forwardRef, useImperativeHandle, useRef } from 'react'
import { BOTTOM, readout, TOP, ZONES, type ZoneId } from 'src/lib/deepDive'

// The home page's navigation: an altimeter on the right edge. One mark per
// zone (a button that takes you there), a marker for where you are, and a
// readout in metres. The marker and readout move every frame without React;
// the page calls `update(altitude)` from its scroll handler.

export type DepthGaugeHandle = { update: (altitude: number) => void }

type Props = {
  current: ZoneId
  onJump: (id: ZoneId) => void
}

const RAIL_PX = 232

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
      className="fixed right-2 top-1/2 z-20 -translate-y-1/2 rounded-full bg-[rgba(16,27,43,0.55)] px-2 py-3 text-[#E9E3D6] shadow-lg backdrop-blur-md sm:right-4"
    >
      <div className="relative mx-auto w-6" style={{ height: RAIL_PX }}>
        <span aria-hidden className="absolute left-1/2 top-0 h-full w-px -translate-x-1/2 bg-[rgba(233,227,214,0.35)]" />
        <span
          ref={marker}
          aria-hidden
          className="absolute left-1/2 top-0 -ml-[7px] -mt-[7px] h-3.5 w-3.5 rounded-full border-2 border-[#E0BC7C] bg-[rgba(16,27,43,0.8)] transition-transform duration-75 ease-linear"
        />
        <ul>
          {ZONES.map((z) => {
            const here = z.id === current
            return (
              <li key={z.id} className="absolute left-1/2 -translate-x-1/2 -translate-y-1/2" style={{ top: railFraction(z.altitude) * RAIL_PX }}>
                <button
                  type="button"
                  onClick={() => onJump(z.id)}
                  aria-label={`Go to ${z.name}`}
                  aria-current={here ? 'location' : undefined}
                  className="group relative flex h-6 w-6 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E0BC7C]"
                >
                  <span
                    aria-hidden
                    className={`block h-px transition-all ${here ? 'w-4 bg-[#E0BC7C]' : 'w-2.5 bg-[rgba(233,227,214,0.7)] group-hover:w-4'}`}
                  />
                  <span
                    aria-hidden
                    className={`pointer-events-none absolute right-8 whitespace-nowrap rounded-full bg-[rgba(16,27,43,0.8)] px-2 py-0.5 font-mono text-[11px] transition-opacity ${
                      here ? 'opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 xl:opacity-100' : 'opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100'
                    }`}
                  >
                    {z.name}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      </div>
      <span
        ref={text}
        aria-hidden
        className="mt-2 block w-6 text-center font-mono text-[9px] leading-3 [writing-mode:vertical-rl] rotate-180 mx-auto h-16"
      />
    </nav>
  )
})

export default DepthGauge
