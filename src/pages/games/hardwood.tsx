import Head from 'next/head'
import { track } from 'src/lib/analytics'
import { BUNDLE, FIRST_RUN, LAUNCHER_UPDATE, LAYERS, MODES, NOT_MEASURED, SOURCE, TIPS, kb } from 'src/lib/hardwoodCase'
import { absoluteUrl } from 'src/lib/routes'

// Served same-origin from public/hardwood/ (built from the BballTactics repo
// via `npm run build:hardwood`), so the game shares this site's /api/bball
// backend with no CORS in the path.
const GAME_URL = '/hardwood'

// The page reads top to bottom as: what it is and why play, the game, how to
// play, then (for the curious) how it's built. The homepage links straight to
// #hw-architecture and #hw-measured, so those two stay on the page, last.
const H2 = 'text-xl font-semibold text-white'
const P = 'max-w-2xl text-base leading-relaxed text-ink-300'

export default function HardwoodAutochess() {
  return (
    <main className="min-h-screen bg-ink-950 text-white font-sans">
      <Head>
        <title>Hardwood Autochess | Brooks Roley</title>
        <meta
          name="description"
          content="A basketball strategy game. Draft a team, set the floor, call real NBA offenses and defenses, and play 10 rounds against teams other people built."
        />
        <meta property="og:type" content="website" key="og:type" />
        <meta property="og:title" content="Hardwood Autochess | Brooks Roley" key="og:title" />
        <meta
          property="og:description"
          content="A basketball strategy game. Draft a team, set the floor, call the play, and watch it decide itself."
          key="og:description"
        />
        <meta property="og:url" content={absoluteUrl('hardwood')} key="og:url" />
      </Head>

      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 md:py-14">
        <header className="mb-8">
          <h1 className="text-3xl sm:text-4xl md:text-5xl font-bold tracking-tight">
            Hardwood <span className="text-[#FDB927]">Autochess</span>
          </h1>
          <div className="mt-5 space-y-4">
            <p className={P}>
              A basketball strategy game where you&apos;re the front office, not the point guard. You draft a team,
              decide where everyone stands, call the play, and then your players run it on their own.
            </p>
            <p className={P}>
              I wanted a basketball game you win by understanding basketball. The offenses and defenses are real NBA
              schemes, and they beat each other the way they do on TV: a Spain pick-and-roll picks apart a big man
              who drops back to the rim, and a defense that switches every screen shuts it down. When you lose,
              there&apos;s a reason, and the game shows you what it was.
            </p>
            <p className={P}>
              A run is 10 rounds against teams other players built, with a house team filling in when there isn&apos;t one. You don&apos;t need fast hands, just a read on
              the matchup.
            </p>
          </div>
          <div className="mt-6 flex flex-wrap items-center gap-4">
            <a
              href={GAME_URL}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() =>
                track('cta_click', {
                  page: '/games/hardwood',
                  metadata: { location: 'hardwood_fullscreen' },
                  beacon: true,
                })
              }
              className="inline-flex items-center gap-2 rounded-full border border-[#552583] bg-[#552583]/70 px-5 py-2 text-sm font-semibold text-white shadow-lg shadow-[#552583]/20 transition-colors hover:bg-[#552583]"
            >
              Play full screen ↗
            </a>
            <a
              href={SOURCE.game}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() =>
                track('cta_click', { page: '/games/hardwood', metadata: { location: 'hardwood_source' }, beacon: true })
              }
              className="inline-flex items-center gap-2 rounded-full border border-ink-600 px-5 py-2 text-sm font-semibold text-ink-200 transition-colors hover:border-[#FDB927]/70 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FDB927]"
            >
              Source on GitHub ↗
            </a>
            <p className="text-sm text-ink-400">Works with a mouse or a phone. Sound starts off.</p>
          </div>
        </header>

        <div className="overflow-hidden rounded-xl border border-ink-800/60 bg-black shadow-2xl shadow-black/40">
          <iframe
            src={GAME_URL}
            title="Hardwood Autochess, a basketball strategy game"
            className="block w-full min-h-[720px]"
            loading="lazy"
            allowFullScreen
            onLoad={() =>
              track('hardwood_embed_load', {
                page: '/games/hardwood',
                metadata: { location: 'hardwood_iframe' },
              })
            }
          />
        </div>

        <section aria-labelledby="hw-first-run" className="mt-12">
          <h2 id="hw-first-run" className={H2}>Your first run</h2>
          <ol className="mt-4 max-w-2xl space-y-4">
            {FIRST_RUN.map(([step, body], i) => (
              <li key={step} className="flex gap-4">
                <span
                  aria-hidden="true"
                  className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#FDB927] text-sm font-bold text-ink-950"
                >
                  {i + 1}
                </span>
                <p className="text-base leading-relaxed text-ink-300">
                  <span className="font-semibold text-white">{step}.</span> {body}
                </p>
              </li>
            ))}
          </ol>
          <p className={`mt-4 ${P}`}>The run ends after round 10, or sooner if your HP hits zero.</p>
        </section>

        <section aria-labelledby="hw-tips" className="mt-12">
          <h2 id="hw-tips" className={H2}>Good to know</h2>
          <ul className="mt-4 max-w-2xl list-disc space-y-2 pl-5 text-base leading-relaxed text-ink-300 marker:text-[#FDB927]">
            {TIPS.map((tip) => (
              <li key={tip}>{tip}</li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="hw-modes" className="mt-12">
          <h2 id="hw-modes" className={H2}>Other ways to play</h2>
          <p className={`mt-3 ${P}`}>Besides a 10-round run, the game has three other modes.</p>
          <dl className="mt-4 max-w-2xl space-y-3 text-base leading-relaxed">
            {MODES.map(([name, body]) => (
              <div key={name}>
                <dt className="inline font-semibold text-white">{name}. </dt>
                <dd className="inline text-ink-300">{body}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section aria-labelledby="hw-why" className="mt-12">
          <h2 id="hw-why" className={H2}>Why I made it</h2>
          <p className={`mt-3 ${P}`}>
            Basketball is the sport I play and watch most, so it&apos;s the game I wanted to make. I also wanted to
            learn how a game engine and its interface fit together, and how to ship updates without making anyone
            wait.
          </p>
        </section>

        <section aria-labelledby="hw-architecture" className="mt-16 border-t border-ink-800 pt-10">
          <h2 id="hw-architecture" className="text-lg font-semibold text-white">How it&apos;s built</h2>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-ink-400">
            For anyone curious about the code. I built it with Claude Code and reviewed every change.
          </p>
          <ul className="mt-4 max-w-3xl space-y-3 text-sm leading-relaxed">
            {LAYERS.map((layer) => (
              <li key={layer.name}>
                <span className="font-semibold text-white">{layer.name}</span>
                <span className="text-ink-400"> ({layer.stack}). </span>
                <span className="text-ink-300">{layer.body} </span>
                <a
                  href={layer.source}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-sm text-[#FDB927]/90 underline decoration-ink-600 underline-offset-4 hover:text-[#FDB927] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FDB927]"
                >
                  Source<span className="sr-only"> for the {layer.name.toLowerCase()}</span> ↗
                </a>
              </li>
            ))}
          </ul>

          <h3 id="hw-measured" className="mt-8 text-base font-semibold text-white">Download sizes</h3>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink-400">
            What this page actually serves, raw and gzipped. A test reads the shipped files and fails if these drift.
          </p>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[480px] max-w-3xl text-left text-sm">
              <thead className="text-xs text-ink-400">
                <tr>
                  <th scope="col" className="py-2 pr-4 font-normal">Piece</th>
                  <th scope="col" className="py-2 pr-4 text-right font-normal">Raw</th>
                  <th scope="col" className="py-2 pr-4 text-right font-normal">Gzipped</th>
                  <th scope="col" className="py-2 font-normal">What it is</th>
                </tr>
              </thead>
              <tbody className="text-ink-200">
                {BUNDLE.map((m) => (
                  <tr key={m.file} className="border-t border-ink-800 align-top">
                    <th scope="row" className="py-2 pr-4 font-medium text-white">{m.label}</th>
                    <td className="py-2 pr-4 text-right font-mono tabular-nums">{kb(m.raw)}</td>
                    <td className="py-2 pr-4 text-right font-mono tabular-nums">{kb(m.gzip)}</td>
                    <td className="py-2 text-ink-300">{m.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-4 max-w-2xl text-sm leading-relaxed text-ink-300">
            With the desktop launcher, a one-line change downloads {LAUNCHER_UPDATE.changedKB} KB of the{' '}
            {LAUNCHER_UPDATE.totalMB} MB build. {LAUNCHER_UPDATE.note}
          </p>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink-400">Not measured yet: {NOT_MEASURED}</p>
        </section>
      </div>
    </main>
  )
}
