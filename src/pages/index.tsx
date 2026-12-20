import Head from 'next/head'
import Link from 'next/link'
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import DeepDiveField from 'src/components/DeepDiveField'
import DepthGauge, { type DepthGaugeHandle } from 'src/components/DepthGauge'
import EquationSky from 'src/components/EquationSky'
import { altitudeAt, COPY, SURFACE_LINE, toneFor, zoneAt, ZONES, type ZoneId } from 'src/lib/deepDive'
import { prefersReducedMotion } from 'src/lib/motion'
import { WORK_THESIS } from 'src/lib/narrative'
import {
  AVAILABILITY,
  EDUCATION,
  EXPERIENCE,
  FOCUS_NOTE,
  HEADLINE,
  HERO_SUMMARY,
  KNOWS_ABOUT,
  SITE_DESCRIPTION,
  SITE_TITLE,
} from 'src/lib/resume'
import { route, SITE_ORIGIN, type RouteKey } from 'src/lib/routes'

// The home page as a dive (2026-12-01; replaces the 2026-11-03 quiet home).
// You land at the surface: name, what Brooks does, his availability and one
// row of links, so a recruiter has everything in the first screen. Scroll down
// and the camera sinks through the sea's light zones (selected work, the ten
// years, what he is building lately) to the floor (contact). Scroll up and it
// rises through cloud (games) to space, and on to low orbit, where eight
// animated equations run (EquationSky). The model lives in src/lib/deepDive.ts;
// the world is drawn by DeepDiveField and navigated with DepthGauge.
//
// The sky is added after hydration, above the surface, with the scroll moved
// down by its height in the same frame. So the server-rendered page, search
// engines and visitors without JavaScript start at the surface, and nobody
// sees the sky flash past on load.

const EMAIL = 'brooksroley@gmail.com'
const THEME_KEY = 'br_home_theme'

// schema.org Person for search engines. No email or employer: only what the
// page already says, plus the two profiles it links.
export const PERSON_JSON_LD = {
  '@context': 'https://schema.org',
  '@type': 'Person',
  name: 'Brooks Roley',
  jobTitle: 'Software Engineer',
  url: SITE_ORIGIN,
  address: { '@type': 'PostalAddress', addressLocality: 'Orange County', addressRegion: 'CA', addressCountry: 'US' },
  sameAs: [route('github').href, route('linkedin').href],
  alumniOf: { '@type': 'CollegeOrUniversity', name: EDUCATION.school },
  knowsAbout: KNOWS_ABOUT,
}

// The three proof points, one line each, each a link to where it is shown.
const SELECTED: { label: string; fact: string; href: string }[] = [
  { label: 'Zoox', fact: 'on-call reliability tooling for Site Reliability', href: `${route('resume').href}#resume-experience` },
  { label: 'Hardwood', fact: 'a C++ simulation engine compiled to WebAssembly', href: `${route('hardwood').href}#hw-architecture` },
  { label: 'Electron launcher', fact: 'content-defined chunking: 16 KB of a 1.07 MB build', href: `${route('hardwood').href}#hw-measured` },
]

// In reading order: the professional links first (resume, then the work page),
// then one link to every game. Brooks, 2026-11-05: single game links here read
// as less professional than the Theater, which sorts the games into its own sections.
const LINKS: { key: RouteKey; label: string }[] = [
  { key: 'resume', label: 'resume' },
  { key: 'consulting', label: 'work' },
  { key: 'theater', label: 'games' },
  { key: 'github', label: 'github' },
  { key: 'linkedin', label: 'linkedin' },
]

const linkClass =
  'inline-block py-1 rounded-sm underline decoration-[var(--z-rule)] underline-offset-4 transition-colors hover:text-[var(--z-fg)] hover:decoration-[var(--z-accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--z-accent)]'

const cueClass =
  'inline-flex items-center gap-2 rounded-full px-3 py-1.5 font-mono text-xs text-[var(--z-muted)] transition-colors hover:text-[var(--z-fg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--z-accent)]'

const Sun = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" />
  </svg>
)

const Moon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" />
  </svg>
)

// useLayoutEffect warns during server rendering; on the server there is nothing to lay out.
const useBrowserLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect

const ZONE_BY_ID = Object.fromEntries(ZONES.map((z) => [z.id, z])) as Record<ZoneId, (typeof ZONES)[number]>

// One full-screen band of the world, its copy coloured for its zone. Defined
// here, not inside Home, so a re-render never remounts the sections.
function Zone({
  id,
  night,
  register,
  label,
  children,
}: {
  id: ZoneId
  night: boolean
  register: (id: ZoneId, el: HTMLElement | null) => void
  label?: string
  children: ReactNode
}) {
  const tone = toneFor(ZONE_BY_ID[id], night)
  const style = {
    '--z-fg': tone.fg,
    '--z-body': tone.body,
    '--z-muted': tone.muted,
    '--z-accent': tone.accent,
    '--z-rule': tone.rule,
    color: tone.body,
  } as CSSProperties
  return (
    <section
      id={id}
      ref={(el) => register(id, el)}
      aria-label={label}
      style={style}
      className="relative z-[1] mx-auto flex min-h-[100svh] max-w-[640px] flex-col items-center justify-center py-20 pl-5 pr-14 text-center sm:px-8"
    >
      {children}
    </section>
  )
}

export default function Home() {
  const [night, setNight] = useState(false)
  const [skyOpen, setSkyOpen] = useState(false)
  const [current, setCurrent] = useState<ZoneId>('surface')
  const sections = useRef<Partial<Record<ZoneId, HTMLElement | null>>>({})
  const altitude = useRef(ZONE_BY_ID.surface.altitude)
  const gauge = useRef<DepthGaugeHandle>(null)

  useEffect(() => {
    try {
      if (window.localStorage.getItem(THEME_KEY) === 'dark') setNight(true)
    } catch {
      // Storage blocked: stay in daylight.
    }
    // Always arrive at the surface, not wherever the last visit stopped.
    const restore = window.history.scrollRestoration
    window.history.scrollRestoration = 'manual'
    setSkyOpen(true)
    return () => {
      window.history.scrollRestoration = restore
    }
  }, [])

  // The sky was just added above the surface: move the scroll down by its
  // height before the browser paints, so the page appears not to move.
  useBrowserLayoutEffect(() => {
    if (!skyOpen) return
    const surface = sections.current.surface
    if (surface) window.scrollTo(0, window.scrollY + surface.offsetTop)
  }, [skyOpen])

  // Scroll → camera altitude → gauge. The canvas reads the same ref each frame.
  useEffect(() => {
    let raf = 0
    const measure = () => {
      raf = 0
      const h = window.innerHeight
      const centers = ZONES.map((z) => sections.current[z.id])
        .filter((el): el is HTMLElement => !!el)
        .map((el) => el.offsetTop + el.offsetHeight / 2)
      const a = altitudeAt(window.scrollY + h / 2, centers, h)
      altitude.current = a
      gauge.current?.update(a)
      setCurrent(zoneAt(a).id)
    }
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(measure)
    }
    measure()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
    }
  }, [skyOpen])

  const getAltitude = useCallback(() => altitude.current, [])

  const jump = useCallback((id: ZoneId) => {
    const el = sections.current[id]
    // A zone taller than the screen (low orbit on a phone) lands at its top, so its heading shows.
    const block = el && el.offsetHeight > window.innerHeight ? 'start' : 'center'
    el?.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block })
  }, [])

  const toggle = () => {
    const next = !night
    setNight(next)
    try {
      window.localStorage.setItem(THEME_KEY, next ? 'dark' : 'light')
    } catch {
      // Not remembered; the toggle still works for this visit.
    }
  }

  const register = useCallback((id: ZoneId, el: HTMLElement | null) => {
    sections.current[id] = el
  }, [])

  const heading = 'text-[clamp(1.5rem,5vw,2.1rem)] font-semibold leading-tight tracking-[-0.01em] text-[var(--z-fg)]'
  const zoneTag = 'mb-4 font-mono text-[11px] uppercase tracking-[0.2em] text-[var(--z-muted)]'

  return (
    <main
      data-theme={night ? 'dark' : 'light'}
      className="deep-home relative overflow-x-hidden"
      style={{ overflowAnchor: 'none', background: night ? '#101B2B' : '#F1E4CC' }}
    >
      <Head>
        <title>Brooks Roley · Interfaces, engines and tools · Orange County, CA</title>
        <meta property="og:title" content={SITE_TITLE} key="og:title" />
        <meta property="og:description" content={SITE_DESCRIPTION} key="og:description" />
        <script
          type="application/ld+json"
          // Static data from this file, not user input.
          dangerouslySetInnerHTML={{ __html: JSON.stringify(PERSON_JSON_LD) }}
        />
        <meta name="theme-color" content={night ? '#101B2B' : '#F1E4CC'} />
      </Head>
      <DeepDiveField night={night} getAltitude={getAltitude} />

      <button
        type="button"
        onClick={toggle}
        aria-label={night ? 'Switch to daylight' : 'Switch to night'}
        className="fixed right-4 top-4 z-20 inline-flex h-9 w-9 items-center justify-center rounded-full bg-[rgba(16,27,43,0.55)] text-[#E9E3D6] backdrop-blur-md transition-opacity hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E0BC7C] sm:right-6 sm:top-5"
      >
        {night ? <Sun /> : <Moon />}
      </button>

      {skyOpen && <DepthGauge ref={gauge} current={current} onJump={jump} />}

      {skyOpen && (
        <>
          <Zone night={night} register={register} id="orbit" label="Animated equations">
            <p className={zoneTag}>400 km up · low orbit</p>
            <h2 className={heading}>{COPY.orbit.heading}</h2>
            <p className="mt-5 text-[15px] leading-7">{COPY.orbit.body}</p>
            <EquationSky />
            <button type="button" onClick={() => jump('surface')} className={`${cueClass} mt-10`}>
              <span aria-hidden>↓</span> back down to the water
            </button>
          </Zone>

          <Zone night={night} register={register} id="space" label="Space">
            <button type="button" onClick={() => jump('orbit')} className={`${cueClass} mb-10`}>
              <span aria-hidden>↑</span> on up into orbit
            </button>
            <p className={zoneTag}>100 km up</p>
            <h2 className={heading}>{COPY.space.heading}</h2>
            <p className="mt-5 text-[15px] leading-7">{COPY.space.body}</p>
            <button type="button" onClick={() => jump('surface')} className={`${cueClass} mt-10`}>
              <span aria-hidden>↓</span> back down to the water
            </button>
          </Zone>

          <Zone night={night} register={register} id="clouds" label="Games">
            <p className={zoneTag}>2 km up · the cloud layer</p>
            <h2 className={heading}>{COPY.clouds.heading}</h2>
            <p className="mt-5 text-[15px] leading-7">{COPY.clouds.body}</p>
            <p className="mt-6 font-mono text-sm">
              <Link href={route('theater').href} className={linkClass}>
                enter the theater
              </Link>
            </p>
            <button type="button" onClick={() => jump('space')} className={`${cueClass} mt-10`}>
              <span aria-hidden>↑</span> keep climbing
            </button>
          </Zone>
        </>
      )}

      <Zone night={night} register={register} id="surface">
        {skyOpen && (
          <button type="button" onClick={() => jump('clouds')} className={`${cueClass} mb-10`}>
            <span aria-hidden>↑</span> up into the clouds
          </button>
        )}
        <h1 className="text-[clamp(2.4rem,8vw,3.5rem)] font-bold leading-[1.1] tracking-[-0.02em] text-[var(--z-fg)]">
          Brooks Roley
        </h1>
        <p className="mt-3 font-mono text-sm text-[var(--z-muted)]">{HEADLINE}</p>
        <p className="mt-5 text-lg italic text-[var(--z-fg)]">{SURFACE_LINE}</p>

        <p className="mt-6 text-[15px] leading-7">
          {HERO_SUMMARY}{' '}
          <span className="font-medium text-[var(--z-fg)]">{AVAILABILITY}</span>
        </p>

        <nav aria-label="Links" className="mt-8">
          <ul className="flex flex-wrap items-center justify-center gap-x-5 gap-y-3 font-mono text-sm">
            {LINKS.map(({ key, label }) => {
              const r = route(key)
              return (
                <li key={key}>
                  {r.external ? (
                    <a href={r.href} target="_blank" rel="me noopener noreferrer" className={linkClass}>
                      {label}
                    </a>
                  ) : (
                    <Link href={r.href} className={linkClass}>
                      {label}
                    </Link>
                  )}
                </li>
              )
            })}
            <li>
              <a href={`mailto:${EMAIL}`} className={linkClass}>
                {EMAIL}
              </a>
            </li>
          </ul>
        </nav>

        <button type="button" onClick={() => jump('sunlit')} className={`${cueClass} mt-12`}>
          <span aria-hidden>↓</span> take a deep dive
        </button>
      </Zone>

      <Zone night={night} register={register} id="sunlit" label="Selected work">
        <p className={zoneTag}>100 m · the sunlit zone</p>
        <h2 className={heading}>{COPY.sunlit.heading}</h2>
        <ul className="mt-6 space-y-2 font-mono text-[13px] leading-6 text-[var(--z-muted)]">
          {SELECTED.map(({ label, fact, href }) => (
            <li key={label}>
              <Link href={href} className={linkClass}>
                {label}
              </Link>{' '}
              · {fact}
            </li>
          ))}
        </ul>
      </Zone>

      <Zone night={night} register={register} id="twilight" label="Experience">
        <p className={zoneTag}>600 m · the twilight zone</p>
        <h2 className={heading}>{COPY.twilight.heading}</h2>
        <p className="mt-5 text-[15px] leading-7">{WORK_THESIS}</p>
        <ol className="mt-6 space-y-1.5 font-mono text-[13px] leading-6 text-[var(--z-muted)]">
          {EXPERIENCE.map((r) => (
            <li key={r.org}>
              <span className="text-[var(--z-fg)]">{r.org}</span> · {r.dates}
            </li>
          ))}
        </ol>
        <p className="mt-6 flex gap-5 font-mono text-sm">
          <Link href={route('resume').href} className={linkClass}>
            the full resume
          </Link>
          <Link href={route('consulting').href} className={linkClass}>
            the work, by domain
          </Link>
        </p>
      </Zone>

      <Zone night={night} register={register} id="midnight" label="Lately">
        <p className={zoneTag}>2,500 m · the midnight zone</p>
        <h2 className={heading}>{COPY.midnight.heading}</h2>
        <p className="mt-5 text-[15px] leading-7">{FOCUS_NOTE}</p>
      </Zone>

      <Zone night={night} register={register} id="abyss" label="Contact">
        <p className={zoneTag}>5,000 m · the floor</p>
        <h2 className={heading}>{COPY.abyss.heading}</h2>
        <p className="mt-5 text-[15px] leading-7">{COPY.abyss.body}</p>
        <p className="mt-6 flex flex-wrap justify-center gap-x-5 gap-y-2 font-mono text-sm">
          <a href={`mailto:${EMAIL}`} className={linkClass}>
            {EMAIL}
          </a>
          <a href={route('github').href} target="_blank" rel="me noopener noreferrer" className={linkClass}>
            github
          </a>
          <a href={route('linkedin').href} target="_blank" rel="me noopener noreferrer" className={linkClass}>
            linkedin
          </a>
        </p>
        <button type="button" onClick={() => jump('surface')} className={`${cueClass} mt-12`}>
          <span aria-hidden>↑</span> surface
        </button>
      </Zone>
    </main>
  )
}
