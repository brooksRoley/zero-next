// @ts-check
import React, { useState, useEffect } from 'react';
import Head from 'next/head';
import Link from 'next/link'
import BallButton from 'src/components/BallButton';
import Reveal from 'src/components/Reveal';
import IsoCard from 'src/components/world/IsoCard';
import { AVAILABILITY, EDUCATION, EXPERIENCE, INTERLUDES, LOCATION, SKILLS, SUMMARY } from 'src/lib/resume';
import { track } from 'src/lib/analytics'

const CARD = 'w-full p-6 sm:p-8';
const SECTION_TITLE = 'text-xs sm:text-sm uppercase tracking-widest text-brass-400 font-semibold mb-4';

// Assembled client-side only (never in server-rendered HTML) so scrapers
// harvesting plain-text addresses from the static page can't pick this up.
const EMAIL_USER = 'brooksroley';
const EMAIL_DOMAIN = 'gmail.com';

const Resume = () => {
  const [email, setEmail] = useState(null);
  useEffect(() => {
    setEmail(`${EMAIL_USER}@${EMAIL_DOMAIN}`);
  }, []);

  return (
    <main className="relative min-h-screen">
      <Head>
        <title>Resume · Brooks Roley</title>
        <meta name="description" content="Brooks Roley, Orange County, CA: interfaces, engines and tools. React, TypeScript, Python, C++ and WebAssembly; Zoox, Grove Collaborative, Limelight Health." />
        <meta property="og:title" content="Resume · Brooks Roley" key="og:title" />
        <meta property="og:description" content="Brooks Roley, Orange County, CA: interfaces, engines and tools. React, TypeScript, Python, C++ and WebAssembly; Zoox, Grove Collaborative, Limelight Health." key="og:description" />
      </Head>
      {/* On wide screens the column keeps left, so the platform behind stays in view. */}
      <div className="relative max-w-2xl mx-auto xl:ml-[8vw] px-4 py-10 sm:py-16 flex flex-col items-center gap-8 sm:gap-10">
        {/* Identity card */}
        <Reveal className="w-full">
          <IsoCard className={`${CARD} text-center`}>
            <p className="text-xs sm:text-sm uppercase tracking-widest text-ink-50 mb-3">Resume</p>
            <h1 className="text-2xl sm:text-3xl md:text-4xl font-bold text-ink-50">Brooks Roley</h1>
            <p className="text-lg text-brass-400 font-medium mt-1">Interfaces, engines, and the tools that keep them honest</p>
            <p className="text-sm text-ink-100 mt-2">{LOCATION} · {AVAILABILITY}</p>
            <p className="text-sm text-ink-300 mt-3">
              {email ? (
                <a href={`mailto:${email}`} className="hover:text-brass-300 transition-colors">
                  {email}
                </a>
              ) : (
                'Email'
              )}
            </p>
          </IsoCard>
        </Reveal>

        {/* Action cards */}
        <Reveal delay={150} className="w-full print:hidden">
          <div className="w-full grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Link
              href="/Brooks_Roley.pdf"
              download
              onClick={() => track('resume_pdf_download', { beacon: true })}
              className="group flex items-center justify-center gap-2 border border-ink-700 bg-ink-900 px-4 py-3 text-sm font-medium text-ink-100 hover:text-brass-300 hover:border-brass-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass-400 transition-colors duration-300"
            >
              <svg className="w-4 h-4 transition-transform duration-300 group-hover:-translate-y-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
              Resume PDF
            </Link>
            <Link
              href="https://www.github.com/brooksroley/"
              target="_blank"
              rel="noopener noreferrer"
              className="group flex items-center justify-center gap-2 border border-ink-700 bg-ink-900 px-4 py-3 text-sm font-medium text-ink-100 hover:text-brass-300 hover:border-brass-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass-400 transition-colors duration-300"
            >
              <svg className="w-4 h-4 transition-transform duration-300 group-hover:-translate-y-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
              </svg>
              GitHub
            </Link>
            <Link
              href="https://www.github.com/brooksroley/zero-next"
              target="_blank"
              rel="noopener noreferrer"
              className="group flex items-center justify-center gap-2 border border-ink-700 bg-ink-900 px-4 py-3 text-sm font-medium text-ink-100 hover:text-brass-300 hover:border-brass-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass-400 transition-colors duration-300"
            >
              <svg className="w-4 h-4 transition-transform duration-300 group-hover:-translate-y-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M17.25 6.75L22.5 12l-5.25 5.25m-10.5 0L1.5 12l5.25-5.25m7.5-3l-4.5 16.5" />
              </svg>
              Source Code
            </Link>
          </div>
        </Reveal>

        {/* The resume itself, as text: readable without downloading anything */}
        <IsoCard as="section" aria-labelledby="resume-summary" className={CARD}>
          <h2 id="resume-summary" className={SECTION_TITLE}>Summary</h2>
          <p className="text-sm sm:text-base leading-relaxed text-ink-100">{SUMMARY}</p>
        </IsoCard>

        <IsoCard as="section" aria-labelledby="resume-experience" className={CARD}>
          <h2 id="resume-experience" className={SECTION_TITLE}>Experience</h2>
          <div className="flex flex-col gap-7">
            {EXPERIENCE.map((r, i) => (
              <React.Fragment key={r.org}>
                <article className="break-inside-avoid">
                  <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-x-4">
                    <h3 className="text-base sm:text-lg font-semibold text-ink-50">
                      {r.org} <span className="font-normal text-ink-200">— {r.role}</span>
                    </h3>
                    <p className="text-xs sm:text-sm text-ink-300 whitespace-nowrap">{r.dates}</p>
                  </div>
                  <ul className="mt-2 list-disc pl-5 space-y-1.5 text-sm leading-relaxed text-ink-100">
                    {r.bullets.map((b) => (
                      <li key={b}>{b}</li>
                    ))}
                  </ul>
                </article>
                {INTERLUDES.filter((g) => g.afterIndex === i).map((g) => (
                  <p key={g.text} className="text-sm italic text-ink-200">{g.text}</p>
                ))}
              </React.Fragment>
            ))}
          </div>
        </IsoCard>

        <IsoCard as="section" aria-labelledby="resume-skills" className={CARD}>
          <h2 id="resume-skills" className={SECTION_TITLE}>Skills</h2>
          <dl className="flex flex-col gap-3 text-sm">
            {SKILLS.map((g) => (
              <div key={g.label}>
                <dt className="font-semibold text-ink-50">{g.label}</dt>
                <dd className="text-ink-100 leading-relaxed">{g.items.join(', ')}</dd>
              </div>
            ))}
          </dl>
        </IsoCard>

        <IsoCard as="section" aria-labelledby="resume-education" className={CARD}>
          <h2 id="resume-education" className={SECTION_TITLE}>Education</h2>
          <p className="text-sm text-ink-100">
            <span className="font-semibold text-ink-50">{EDUCATION.school}</span> — {EDUCATION.degree}, {EDUCATION.year}
          </p>
        </IsoCard>

        {/* Easter egg: the basketball mascot */}
        <Reveal delay={300} className="print:hidden">
          <div className="flex flex-col items-center gap-3">
            <BallButton />
            <p className="w-fit border border-ink-700 bg-ink-900 px-3 py-1.5 text-xs text-ink-200">Try me</p>
          </div>
        </Reveal>
      </div>
    </main>
  );
};

export default Resume;
