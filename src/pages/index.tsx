import Head from 'next/head'
import Link from 'next/link'
import { useCallback, useEffect, useRef, useState, type CSSProperties, type MouseEvent, type ReactNode } from 'react'
import DepthGauge, { type DepthGaugeHandle } from 'src/components/DepthGauge'
import EquationSky from 'src/components/EquationSky'
import IsoCard from 'src/components/world/IsoCard'
import { altitudeAt, COPY, isSky, PAGE_ORDER, SURFACE_LINE, zoneAt, type ZoneId } from 'src/lib/deepDive'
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
import { CHAPTERS } from 'src/lib/world/chapters'
import { reveal, useWorld } from 'src/lib/world/store'

// The home page: seven floors of one structure (docs/isometric-world.md). The
// shared WorldCanvas draws the structure behind the page; the copy sits on
// cards in the left column, so the character stays in view on wide screens.
//
// Page order is surface, down to the floor, then clouds and space. A page
// cannot scroll above its own top, so putting the sky over the hero meant
// inserting it after load and moving the scroll: that was the layout shift, and
// it put two sections ahead of the h1. With the sky last, everything is in the
// server's HTML, the hero is first on screen and in the page's DOM and tab
// order, and nothing moves on load.
//
// Space, last in the page, holds the animated equations (EquationSky), so
// their pause button comes after the h1 in tab order like everything else. The gauge still draws the sky on top, and
// the gauge and cues are plain #section links, so they work without JavaScript.

const EMAIL = 'brooksroley@gmail.com'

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

// The light home palette. Set on <main>, read by the cards and the gauge.
const { sky, top, ink, body, muted, accent } = CHAPTERS.home
const PALETTE = {
  '--z-ground': top,
  '--z-fg': ink,
  '--z-body': body,
  '--z-muted': muted,
  '--z-accent': accent,
  color: body,
} as CSSProperties

const focusClass = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--z-accent)]'
const linkClass = `inline-block py-1 text-[var(--z-accent)] underline underline-offset-4 transition-colors hover:text-[var(--z-fg)] ${focusClass}`
const cueClass = `inline-flex items-center gap-2 py-1.5 font-mono text-xs text-[var(--z-muted)] transition-colors hover:text-[var(--z-fg)] ${focusClass}`
const heading = 'text-[clamp(1.5rem,5vw,2.1rem)] font-semibold leading-tight tracking-[-0.01em] text-[var(--z-fg)]'
const zoneTag = 'mb-4 font-mono text-[11px] uppercase tracking-[0.2em] text-[var(--z-muted)]'

// One full-screen floor. The right padding keeps the card clear of the gauge.
function Zone({ id, label, children }: { id: ZoneId; label?: string; children: ReactNode }) {
  const hero = id === 'surface'
  return (
    <section
      id={id}
      tabIndex={-1}
      aria-label={label}
      className={`relative z-[1] flex min-h-[100svh] flex-col pl-5 pr-16 focus:outline-none sm:justify-center sm:pl-8 sm:pr-24 lg:pl-[7vw] ${
        hero ? 'justify-start py-6 sm:py-16' : 'justify-center py-20'
      }`}
    >
      <IsoCard className="w-full max-w-[560px] p-4 sm:p-8">{children}</IsoCard>
    </section>
  )
}

type Jump = (id: ZoneId, event: MouseEvent<HTMLAnchorElement>) => void

function Cue({ to, arrow, onJump, children }: { to: ZoneId; arrow: string; onJump: Jump; children: ReactNode }) {
  return (
    <a href={`#${to}`} onClick={(e) => onJump(to, e)} className={cueClass}>
      <span aria-hidden>{arrow}</span> {children}
    </a>
  )
}

const FOUND_LINE = 'A hidden path was under it. It is on the map now.'

// The one hidden thing on this page: it uncovers a platform on the map. Art
// pieces stay off the home page (hiringReadiness.test.ts), so this says a path
// was found and leaves the link to the map.
function LooseTile() {
  const found = useWorld((s) => s.found.includes('luminousFlow'))
  const [justFound, setJustFound] = useState(false)
  const lift = () => {
    if (found) return
    reveal('luminousFlow')
    setJustFound(true)
  }
  return (
    <div className="mt-4 font-mono text-xs text-[var(--z-muted)]">
      <button type="button" onClick={lift} aria-disabled={found} className={`${cueClass} ${found ? 'cursor-default' : ''}`}>
        <svg width="14" height="9" viewBox="0 0 14 9" fill="none" stroke="currentColor" aria-hidden>
          <path d="M7 .7 13 4.2 7 7.6 1 4.2Z" />
        </svg>
        {found ? 'loose tile, lifted' : 'lift the loose tile'}
      </button>
      {/* Announced only when it happens; a returning visitor gets the plain line. */}
      <p role="status">{justFound ? FOUND_LINE : ''}</p>
      {found && !justFound && <p>{FOUND_LINE}</p>}
    </div>
  )
}

export default function Home() {
  const [current, setCurrent] = useState<ZoneId>('surface')
  const here = useRef<ZoneId>('surface')
  const gauge = useRef<DepthGaugeHandle>(null)

  // Scroll → altitude → gauge. React re-renders only when the zone changes.
  useEffect(() => {
    const sections = PAGE_ORDER.map((id) => document.getElementById(id)).filter((el): el is HTMLElement => !!el)
    let raf = 0
    const measure = () => {
      raf = 0
      const centers = sections.map((el) => {
        const box = el.getBoundingClientRect()
        return box.top + box.height / 2
      })
      const altitude = altitudeAt(window.innerHeight / 2, centers)
      gauge.current?.update(altitude)
      here.current = zoneAt(altitude).id
      setCurrent(here.current)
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
  }, [])

  // Glide between floors of the dive. The sky sits after the floor in the page,
  // so going to or from it is a cut: gliding down the page to go up would lie.
  const jump = useCallback<Jump>((id, event) => {
    const el = document.getElementById(id)
    if (!el || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    const cut = prefersReducedMotion() || isSky(here.current) !== isSky(id)
    el.focus({ preventScroll: true })
    el.scrollIntoView({ behavior: cut ? 'auto' : 'smooth', block: 'start' })
  }, [])

  return (
    <main className="deep-home relative" style={PALETTE}>
      <Head>
        <title>Brooks Roley · Interfaces, engines and tools · Orange County, CA</title>
        <meta property="og:title" content={SITE_TITLE} key="og:title" />
        <meta property="og:description" content={SITE_DESCRIPTION} key="og:description" />
        <script
          type="application/ld+json"
          // Static data from this file, not user input.
          dangerouslySetInnerHTML={{ __html: JSON.stringify(PERSON_JSON_LD) }}
        />
      </Head>

      <Zone id="surface">
        <h1 className="text-[clamp(2rem,8vw,3.5rem)] font-bold leading-[1.1] tracking-[-0.02em] text-[var(--z-fg)]">
          Brooks Roley
        </h1>
        <p className="mt-3 font-mono text-sm text-[var(--z-muted)]">{HEADLINE}</p>
        <p className="mt-4 text-lg italic sm:mt-5 text-[var(--z-fg)]">{SURFACE_LINE}</p>

        <p className="mt-4 text-[15px] leading-6 sm:mt-6 sm:leading-7">
          {HERO_SUMMARY}{' '}
          <span className="font-medium text-[var(--z-fg)]">{AVAILABILITY}</span>
        </p>

        <nav aria-label="Links" className="mt-4 sm:mt-8">
          <ul className="flex flex-wrap items-center gap-x-5 gap-y-1 sm:gap-y-3 font-mono text-sm">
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

        <p className="mt-4 flex flex-wrap gap-x-6 sm:mt-10">
          <Cue to="sunlit" arrow="↓" onJump={jump}>
            take a deep dive
          </Cue>
          <Cue to="clouds" arrow="↑" onJump={jump}>
            up into the clouds
          </Cue>
        </p>
      </Zone>

      <DepthGauge ref={gauge} current={current} onJump={jump} />

      <Zone id="sunlit" label="Selected work">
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

      <Zone id="twilight" label="Experience">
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
        <p className="mt-6 flex flex-wrap gap-x-5 gap-y-2 font-mono text-sm">
          <Link href={route('resume').href} className={linkClass}>
            the full resume
          </Link>
          <Link href={route('consulting').href} className={linkClass}>
            the work, by domain
          </Link>
        </p>
      </Zone>

      <Zone id="midnight" label="Lately">
        <p className={zoneTag}>2,500 m · the midnight zone</p>
        <h2 className={heading}>{COPY.midnight.heading}</h2>
        <p className="mt-5 text-[15px] leading-7">{FOCUS_NOTE}</p>
      </Zone>

      <Zone id="abyss" label="Contact">
        <p className={zoneTag}>5,000 m · the floor</p>
        <h2 className={heading}>{COPY.abyss.heading}</h2>
        <p className="mt-5 text-[15px] leading-7">{COPY.abyss.body}</p>
        <p className="mt-6 flex flex-wrap gap-x-5 gap-y-2 font-mono text-sm">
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
        <LooseTile />
        <p className="mt-6">
          <Cue to="surface" arrow="↑" onJump={jump}>
            surface
          </Cue>
        </p>
      </Zone>

      <Zone id="clouds" label="Games">
        <p className={zoneTag}>2 km up · the cloud layer</p>
        <h2 className={heading}>{COPY.clouds.heading}</h2>
        <p className="mt-5 text-[15px] leading-7">{COPY.clouds.body}</p>
        <p className="mt-6 font-mono text-sm">
          <Link href={route('theater').href} className={linkClass}>
            enter the theater
          </Link>
        </p>
        <p className="mt-8">
          <Cue to="space" arrow="↑" onJump={jump}>
            keep climbing
          </Cue>
        </p>
      </Zone>

      <Zone id="space" label="Space">
        <p className={zoneTag}>100 km up</p>
        <h2 className={heading}>{COPY.space.heading}</h2>
        <p className="mt-5 text-[15px] leading-7">{COPY.space.body}</p>
        <p className="mt-4 text-[15px] leading-7">{COPY.space.gallery}</p>
        <EquationSky />
        <p className="mt-8">
          <Cue to="surface" arrow="↓" onJump={jump}>
            back down to the water
          </Cue>
        </p>
      </Zone>
    </main>
  )
}
