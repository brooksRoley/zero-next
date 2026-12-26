import Head from 'next/head'
import Link from 'next/link'
import IsoCard from 'src/components/world/IsoCard'
import { route, type RouteKey } from 'src/lib/routes'

const DESTINATIONS: RouteKey[] = ['home', 'resume', 'theater', 'intake']

export default function NotFound() {
  return (
    <main className="min-h-[70vh] text-ink-100 flex items-center">
      <Head>
        <title>Page not found | Brooks Roley</title>
        <meta name="robots" content="noindex" />
      </Head>
      <div className="mx-auto w-full max-w-2xl px-4 py-24 sm:px-6 xl:ml-[8vw]">
        <IsoCard className="p-6 sm:p-10">
          <p className="font-mono text-xs uppercase tracking-widest text-ink-400">404</p>
          <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">This page doesn&apos;t exist.</h1>
          <p className="mt-4 text-ink-300">It may have moved, or the link has a typo. Try one of these:</p>
          <ul className="mt-8 flex flex-wrap gap-3">
            {DESTINATIONS.map((key) => (
              <li key={key}>
                <Link
                  href={route(key).href}
                  className="inline-block border border-ink-700 px-4 py-2 text-sm font-medium hover:bg-ink-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink-300 transition-colors"
                >
                  {route(key).label}
                </Link>
              </li>
            ))}
          </ul>
        </IsoCard>
      </div>
    </main>
  )
}
