import '@/styles/globals.css'
import '@/styles/GameBoard.css';
import '@/styles/PenteThemes.css';
import '@/styles/GoBoard.css';

import { useEffect, useRef } from 'react'
import type { AppProps } from 'next/app'
import dynamic from 'next/dynamic'
import Head from 'next/head'
import { useRouter } from 'next/router'
import NavHeader from 'src/components/NavHeader'
import WorldNav from 'src/components/world/WorldNav'
import WorldProvider, { usePageTransition } from 'src/components/world/WorldProvider'
import { track } from 'src/lib/analytics'
import { SITE_DESCRIPTION, SITE_TITLE } from 'src/lib/resume'
import { SITE_ORIGIN } from 'src/lib/routes'
import { surfaceFor } from 'src/lib/world/chapters'

// Client only, in its own chunk: the world is drawn after the page is readable.
const WorldCanvas = dynamic(() => import('src/components/world/WorldCanvas'), { ssr: false })
const WorldWalk = dynamic(() => import('src/components/world/WorldWalk'), { ssr: false })

function trackPageView(url: string) {
  // Strip query/hash so routes aggregate cleanly (UTM params live on leads already).
  const path = url.split('?')[0].split('#')[0]
  track('page_view', { page: path, metadata: { path } })
}

export default function App({ Component, pageProps }: AppProps) {
  const router = useRouter()
  const content = useRef<HTMLDivElement>(null)
  usePageTransition(content)

  // First-party page view tracking: initial load + every client-side navigation.
  useEffect(() => {
    trackPageView(router.asPath)
    const handleRouteChange = (url: string) => trackPageView(url)
    router.events.on('routeChangeComplete', handleRouteChange)
    return () => {
      router.events.off('routeChangeComplete', handleRouteChange)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // A dynamic route prerendered without its params has asPath `/x/[id]`, which
  // is not a real URL — emit no canonical until the router knows the path.
  const canonicalPath = router.asPath.split('?')[0].split('#')[0]
  const canonicalUrl = canonicalPath.includes('[') ? null : `${SITE_ORIGIN}${canonicalPath}`

  return (
    <>
      <Head>
        <title>{SITE_TITLE}</title>
        <meta name="description" content={SITE_DESCRIPTION} />
        {/*
          Site-wide Open Graph defaults. The `key` is load-bearing: next/head
          de-duplicates by `key`, NOT by `property`, so without it a page that
          sets its own og:title emits *both* tags and scrapers read the first —
          this generic one. Any page overriding these must reuse the same keys.
        */}
        <meta property="og:type" content="website" key="og:type" />
        <meta property="og:title" content={SITE_TITLE} key="og:title" />
        <meta property="og:description" content={SITE_DESCRIPTION} key="og:description" />
        {/* Scrapers do not resolve relative URLs: og:image and og:url must be absolute. */}
        <meta property="og:image" content={`${SITE_ORIGIN}/cover.png`} key="og:image" />
        {canonicalUrl && <meta property="og:url" content={canonicalUrl} key="og:url" />}
        {canonicalUrl && <link rel="canonical" href={canonicalUrl} key="canonical" />}
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </Head>
      <WorldProvider>
        {/* Login, admin and unfinished pages stand outside the world and keep the plain nav. */}
        {surfaceFor(router.pathname) === 'plain' ? (
          <NavHeader />
        ) : (
          <>
            <WorldCanvas />
            <WorldNav />
            <WorldWalk />
          </>
        )}
        <div ref={content} className="world-content">
          <Component {...pageProps} />
        </div>
      </WorldProvider>
    </>
  )
}
