import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/router';
import { BASKETBALL_ROUTE_KEYS, route } from 'src/lib/routes';

// Destinations come from the shared registry (src/lib/routes.ts) so this list,
// the landing page, and the Theater can't drift apart. Grouping and order are
// still this component's call — only the hrefs are shared.
//
// Basketball work (routes marked `basketball: true`) is reached through the one
// Basketball link to the /basketball hub, never listed here directly;
// src/lib/__tests__/basketballHub.test.ts holds that line.
const NAV_LINKS = [
  route('resume'),
  route('basketball'),
  {
    label: 'Games',
    children: [
      route('theater'),
      route('shootaround'),
      route('pente'),
      route('pentePuzzles'),
      route('go'),
      route('nanuPikaTd'),
      route('cloudfall'),
      route('barrel'),
    ],
  },
  route('github'),
  route('intake'),
];

const FOCUS_RING = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass-400';

// The Basketball link stays lit on every page the hub collects, not just the hub.
const BASKETBALL_HREFS = new Set([
  route('basketball').href,
  ...BASKETBALL_ROUTE_KEYS.map((key) => route(key).href),
]);

export default function NavHeader() {
  const [mobileOpen, setMobileOpen] = useState(false);
  // Which desktop dropdown is open, keyed by label (null = none). A single
  // boolean can't support more than one dropdown, so this tracks the open one.
  const [openMenu, setOpenMenu] = useState(null);
  const desktopNavRef = useRef(null);
  const menuToggleRef = useRef(null);
  const router = useRouter();

  useEffect(() => {
    const handleRouteChange = () => {
      setMobileOpen(false);
      setOpenMenu(null);
    };
    router.events.on('routeChangeComplete', handleRouteChange);
    return () => router.events.off('routeChangeComplete', handleRouteChange);
  }, [router]);

  useEffect(() => {
    function handleClickOutside(e) {
      if (desktopNavRef.current && !desktopNavRef.current.contains(e.target)) {
        setOpenMenu(null);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Escape closes whichever menu is open and puts focus back on its button.
  const handleKeyDown = (e) => {
    if (e.key !== 'Escape') return;
    if (openMenu) {
      desktopNavRef.current?.querySelector('[aria-expanded="true"]')?.focus();
      setOpenMenu(null);
    }
    if (mobileOpen) {
      menuToggleRef.current?.focus();
      setMobileOpen(false);
    }
  };

  const isActive = (href) =>
    href === route('basketball').href
      ? BASKETBALL_HREFS.has(router.pathname)
      : router.pathname === href;

  return (
    <nav onKeyDown={handleKeyDown} className="sticky top-0 z-50 bg-ink-900/90 backdrop-blur-md border-b border-ink-700/40 shadow-sm">
      <div className="max-w-6xl mx-auto flex items-center justify-between px-4 h-16">
        {/* Logo / Home */}
        <Link href="/" className={`flex items-center gap-2 shrink-0 rounded-md ${FOCUS_RING}`}>
          <Image
            src="/BRLogoTransparent.png"
            alt="Brooks Roley"
            width={100}
            height={40}
            className="w-auto brightness-0 invert"
            priority
          />
        </Link>

        {/* Desktop nav */}
        <ul ref={desktopNavRef} className="hidden md:flex items-center gap-1">
          {NAV_LINKS.map((item) =>
            item.children ? (
              <li key={item.label} className="relative">
                <button
                  onClick={() => setOpenMenu((prev) => (prev === item.label ? null : item.label))}
                  aria-haspopup="true"
                  aria-expanded={openMenu === item.label}
                  aria-controls={`nav-submenu-${item.label}`}
                  className={`flex items-center gap-1 px-3 py-2 rounded-md text-sm font-medium transition-colors ${FOCUS_RING}
                    ${item.children.some((c) => isActive(c.href))
                      ? 'text-brass-400 bg-ink-800'
                      : 'text-ink-100 hover:text-brass-300 hover:bg-ink-800'
                    }`}
                >
                  {item.label}
                  <svg
                    className={`w-4 h-4 transition-transform ${openMenu === item.label ? 'rotate-180' : ''}`}
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2}
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                  </svg>
                </button>
                {openMenu === item.label && (
                  <ul id={`nav-submenu-${item.label}`} className="absolute top-full right-0 mt-1 w-48 bg-ink-800 rounded-lg shadow-lg border border-ink-700/60 py-1 animate-[fadeIn_0.15s_ease-out]">
                    {item.children.map((child) => (
                      <li key={child.href}>
                        <Link
                          href={child.href}
                          className={`block px-4 py-2 text-sm transition-colors ${FOCUS_RING}
                            ${isActive(child.href)
                              ? 'text-brass-400 bg-ink-700'
                              : 'text-ink-100 hover:text-brass-300 hover:bg-ink-700'
                            }`}
                        >
                          {child.label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ) : (
              <li key={item.href}>
                <Link
                  href={item.href}
                  {...(item.external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                  className={`flex items-center gap-1 px-3 py-2 rounded-md text-sm font-medium transition-colors ${FOCUS_RING}
                    ${isActive(item.href)
                      ? 'text-brass-400 bg-ink-800'
                      : 'text-ink-100 hover:text-brass-300 hover:bg-ink-800'
                    }`}
                >
                  {item.label}
                  {item.external && (
                    <svg className="w-3.5 h-3.5 opacity-50" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                    </svg>
                  )}
                </Link>
              </li>
            )
          )}
        </ul>

        {/* Mobile hamburger */}
        <button
          ref={menuToggleRef}
          onClick={() => setMobileOpen((prev) => !prev)}
          className={`md:hidden p-2 rounded-md text-ink-100 hover:bg-ink-800 transition-colors ${FOCUS_RING}`}
          aria-label="Toggle menu"
          aria-expanded={mobileOpen}
          aria-controls="mobile-menu"
        >
          {mobileOpen ? (
            <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          ) : (
            <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          )}
        </button>
      </div>

      {/* Mobile menu */}
      {mobileOpen && (
        <div id="mobile-menu" className="md:hidden border-t border-ink-700/40 bg-ink-900/95 backdrop-blur-md animate-slide-down overflow-hidden">
          <ul className="px-4 py-3 space-y-1">
            {NAV_LINKS.map((item) =>
              item.children ? (
                <li key={item.label}>
                  <p className="px-3 py-2 text-xs font-semibold uppercase tracking-wider text-ink-400">
                    {item.label}
                  </p>
                  <ul className="ml-3 space-y-1">
                    {item.children.map((child) => (
                      <li key={child.href}>
                        <Link
                          href={child.href}
                          className={`block px-3 py-2 rounded-md text-sm font-medium transition-colors ${FOCUS_RING}
                            ${isActive(child.href)
                              ? 'text-brass-400 bg-ink-800'
                              : 'text-ink-100 hover:text-brass-300 hover:bg-ink-800'
                            }`}
                        >
                          {child.label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </li>
              ) : (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    {...(item.external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                    className={`flex items-center gap-2 px-3 py-2 rounded-md text-sm font-medium transition-colors ${FOCUS_RING}
                      ${isActive(item.href)
                        ? 'text-brass-400 bg-ink-800'
                        : 'text-ink-100 hover:text-brass-300 hover:bg-ink-800'
                      }`}
                  >
                    {item.label}
                    {item.external && (
                      <svg className="w-3.5 h-3.5 opacity-50" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                      </svg>
                    )}
                  </Link>
                </li>
              )
            )}
          </ul>
        </div>
      )}
    </nav>
  );
}
