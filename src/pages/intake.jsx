// @ts-check
import Head from 'next/head'
import Reveal from 'src/components/Reveal'
import IsoCard from 'src/components/world/IsoCard'
import { track } from 'src/lib/analytics'

// Contact is links only (2026-10-23). The old page took text and voice notes
// from anyone on the internet: browser uploads to a public bucket, no size or
// length limit, client-supplied audio URLs emailed to the owner. It also never
// worked in production (the table and bucket were never created). Links store
// nothing, so there is nothing to abuse or to protect. Do not bring back an
// open upload or a stored message thread without a security review.
const CONTACTS = [
  {
    key: 'email',
    href: 'mailto:brooksroley@gmail.com',
    title: 'Email',
    detail: 'brooksroley@gmail.com',
  },
  {
    key: 'linkedin',
    href: 'https://www.linkedin.com/in/brooksroley',
    title: 'LinkedIn',
    detail: 'in/brooksroley',
    external: true,
  },
  {
    key: 'calendly',
    href: 'https://calendly.com/brooksroley/',
    title: 'Book a call',
    detail: 'Pick a time on Calendly',
    external: true,
  },
]

export default function Contact() {
  return (
    <main className="min-h-screen text-ink-100">
      <Head>
        <title>Contact | Brooks Roley</title>
        <meta property="og:title" content="Contact | Brooks Roley" key="og:title" />
        <meta property="og:description" content="Reach Brooks Roley by email, on LinkedIn, or book a call." key="og:description" />
        <meta name="description" content="Reach Brooks Roley by email, on LinkedIn, or book a call." />
      </Head>

      <section className="mx-auto max-w-2xl px-4 py-16 sm:px-6 sm:py-24 xl:ml-[8vw]">
        <Reveal>
          <IsoCard className="mb-10 p-6 sm:p-10">
            <h1 className="mb-4 text-4xl font-bold tracking-tight text-ink-50 sm:text-5xl">Get in touch</h1>
            <p className="text-lg text-ink-200">
              Email is the quickest way to reach me. I&apos;ll reply.
            </p>
          </IsoCard>
        </Reveal>

        <ul className="grid gap-6 sm:grid-cols-3">
          {CONTACTS.map((c) => (
            <li key={c.key}>
              <IsoCard
                as="a"
                href={c.href}
                {...(c.external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                onClick={() => track('cta_click', { page: '/intake', metadata: { location: `contact_${c.key}` } })}
                className="group flex h-full flex-col gap-1 p-5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brass-400 focus-visible:ring-2 focus-visible:ring-brass-400"
              >
                <span className="text-base font-semibold text-ink-50 group-hover:text-brass-300 transition-colors">{c.title}</span>
                <span className="break-all text-sm text-ink-300">{c.detail}</span>
              </IsoCard>
            </li>
          ))}
        </ul>
      </section>
    </main>
  )
}
