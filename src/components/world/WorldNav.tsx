import dynamic from 'next/dynamic'
import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/router'
import { useCallback, useRef, useState } from 'react'
import LevelSelect from 'src/components/world/LevelSelect'
import { route, type RouteKey } from 'src/lib/routes'
import { CHAPTER_OF, CHAPTERS, keyForPath, surfaceFor } from 'src/lib/world/chapters'
import { startWalking, useWorld } from 'src/lib/world/store'

// The site nav on every page that stands in the world: quick links to the main
// destinations, and a Map button (its face is the minimap) that opens the full
// level select. On stage surfaces the bar is exactly 4rem and in the page's
// flow: the games size their boards around that.

const Minimap = dynamic(() => import('src/components/world/Minimap'), { ssr: false })

// The order the nav has always had. Everything else is on the map. The work
// page is deliberately not here (hiringReadiness.test.ts).
const QUICK_LINKS: { key: RouteKey; label: string }[] = [
  { key: 'resume', label: route('resume').label },
  { key: 'basketball', label: route('basketball').label },
  { key: 'theater', label: CHAPTERS.games.name },
  { key: 'github', label: route('github').label },
  { key: 'intake', label: route('intake').label },
]

/** The one quick link that stands for a page: itself, or the index that collects it. */
function quickLinkFor(key: RouteKey | null): RouteKey | null {
  if (!key || QUICK_LINKS.some((l) => l.key === key)) return key
  if (route(key).basketball) return 'basketball'
  return CHAPTER_OF[key] === 'games' ? 'theater' : null
}

const FOCUS_RING = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass-400'
const LINK = `flex h-11 items-center whitespace-nowrap px-3 text-sm font-medium transition-colors duration-tap ${FOCUS_RING}`

function QuickLink({ link, active, pathname }: { link: (typeof QUICK_LINKS)[number]; active: boolean; pathname: string }) {
  const { href, external } = route(link.key)
  return (
    <Link
      href={href}
      {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
      aria-current={active ? (href === pathname ? 'page' : 'true') : undefined}
      className={`${LINK} ${active ? 'bg-ink-800 text-brass-400' : 'text-ink-100 hover:bg-ink-800 hover:text-brass-300'}`}
    >
      {link.label}
    </Link>
  )
}

export default function WorldNav() {
  const { pathname } = useRouter()
  const [open, setOpen] = useState(false)
  const mapButton = useRef<HTMLButtonElement>(null)
  const close = useCallback(() => setOpen(false), [])
  const active = quickLinkFor(keyForPath(pathname))
  const home = route('home').href
  // Games own the arrow keys and have no Walk button, so anyone mid-walk gets a way back to it here.
  const resume = useWorld((s) => s.walked && !s.walking) && surfaceFor(pathname) === 'stage'

  return (
    <nav
      aria-label="Site"
      className={`world-chrome sticky top-0 z-50 border-b border-ink-700/40 bg-ink-900/90 backdrop-blur-md ${pathname === home ? 'h-14' : 'h-16'}`}
    >
      <div className="mx-auto flex h-full max-w-6xl items-center gap-1 px-2 sm:px-4">
        <Link href={home} aria-current={pathname === home ? 'page' : undefined} className={`mr-auto flex h-11 shrink-0 items-center ${FOCUS_RING}`}>
          <Image
            src="/BRLogoTransparent.png"
            alt="Brooks Roley"
            width={100}
            height={40}
            // The bar is light on every surface (.world-chrome), so the mark is always dark.
            className="-ml-5 my-0 w-auto brightness-0"
            priority
          />
        </Link>

        <ul className="flex items-center gap-1">
          {QUICK_LINKS.map((link) => (
            // Phones keep the resume in the bar; the rest are one tap away on the map.
            <li key={link.key} className={link.key === 'resume' ? '' : 'hidden md:block'}>
              <QuickLink link={link} active={link.key === active} pathname={pathname} />
            </li>
          ))}
        </ul>

        {resume && (
          <button type="button" onClick={() => startWalking()} className={`${LINK} hidden text-brass-400 hover:bg-ink-800 lg:flex`}>
            Keep walking
          </button>
        )}

        <button
          ref={mapButton}
          type="button"
          onClick={() => setOpen(true)}
          aria-haspopup="dialog"
          aria-expanded={open}
          className={`world-map-button ml-1 flex h-11 min-w-0 items-center gap-2 border border-ink-600 px-2 text-sm font-medium text-ink-100 transition-colors duration-tap hover:bg-ink-800 ${FOCUS_RING}`}
        >
          <span aria-hidden="true" className="block h-9 w-16 min-w-0 shrink overflow-hidden">
            <Minimap width={64} height={36} className="h-9 w-16 max-w-none" />
          </span>
          <span className="shrink-0">Map</span>
        </button>
      </div>

      {/* Without JavaScript the map can't open, so phones get the other quick links in a second row. */}
      <noscript>
        <style>{'.world-map-button{display:none!important}'}</style>
        <ul className="flex flex-wrap border-b border-ink-700/40 bg-ink-900 px-1 md:hidden">
          {QUICK_LINKS.slice(1).map((link) => (
            <li key={link.key}>
              <QuickLink link={link} active={link.key === active} pathname={pathname} />
            </li>
          ))}
        </ul>
      </noscript>

      {open && <LevelSelect onClose={close} opener={mapButton} />}
    </nav>
  )
}
