import dynamic from 'next/dynamic'
import Head from 'next/head'
import IsoCard from 'src/components/world/IsoCard'
import { glintStyle } from 'src/lib/ember/weather'
import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import { track } from 'src/lib/analytics'
import { route } from 'src/lib/routes'
import { loadJournal, saveJournal, touch } from 'src/lib/playJournal'
import { readSnapshot } from 'src/lib/returningSnapshot'
import { welcomeBack, type Billing, type Welcome } from 'src/lib/welcomeBack'
import { loadRecent, pickLine, remember, saveRecent } from 'src/lib/narrator'

// Loaded only when a visitor turns it on, so the Theater ships no game code by default.
const BackstageBlocks = dynamic(() => import('src/components/games/cloudfall/BackstageBlocks'), { ssr: false })

/**
 * The Zero Theater — the games staged as productions.
 *
 * This page is the live expression of docs/ART_DIRECTION.md: every game and
 * interactive piece on the site appears here as a playbill entry, grouped
 * into acts. A production without a playbill doesn't exist — new pieces add
 * themselves to REPERTORY in the same PR that ships them.
 */

type Production = {
  id: string
  title: string
  metaphor: string
  logline: string
  note: string
  href: string
  accent: string
}

type Act = {
  numeral: string
  name: string
  productions: Production[]
}

const REPERTORY: Act[] = [
  {
    numeral: 'Act I',
    name: 'Duels',
    productions: [
      {
        id: 'pente',
        title: 'Pente',
        metaphor: 'the duel',
        logline: 'Five in a row, or five captures — against a friend, a bot, or three of them at once.',
        note: 'A minimax engine breathes in a Web Worker while you play. The oldest kind of drama: two minds, one board.',
        href: route('pente').href,
        accent: '#f24da0',
      },
      {
        id: 'go',
        title: 'Go',
        metaphor: 'the old game',
        logline: 'Territory, liberties, and a tutor that teaches by asking.',
        note: 'Four thousand years old and still undefeated as a lesson in patience. Start with the learn track if the empty board stares back.',
        href: route('go').href,
        accent: '#6abf82',
      },
    ],
  },
  {
    numeral: 'Act II',
    name: 'Trials',
    productions: [
      {
        id: 'pente_puzzles',
        title: 'Pente Puzzles',
        metaphor: 'the mountain',
        logline: 'Curated positions, an endless generated climb, and an ELO that remembers.',
        note: 'Every solve is a foothold. The mountain does not get shorter; you get stronger.',
        href: route('pentePuzzles').href,
        accent: '#ff69b4',
      },
      {
        id: 'go_puzzles',
        title: 'Go Puzzles',
        metaphor: 'the quiet climb',
        logline: 'Life-and-death problems, one breath at a time.',
        note: 'Smaller boards, sharper questions. The trial is noticing what the stones already know.',
        href: route('goPuzzles').href,
        accent: '#40916c',
      },
      {
        id: 'pass_and_cut',
        title: 'Pass & Cut',
        metaphor: 'the open lane',
        logline: 'A graph-theory basketball puzzle: sever the defense before it severs your passing lanes.',
        note: 'The Shannon switching game wearing a jersey. Every possession is a proof — connect two hoops through the network faster than the defender can cut it.',
        href: route('passAndCut').href,
        accent: '#FDB927',
      },
      {
        id: 'read_and_react',
        title: 'Read & React',
        metaphor: 'the mind game',
        logline: 'A game-theory EV matrix: read the defense, pick the play, beat the minimax.',
        note: 'Zero-sum poker in high-tops. There is a correct mixed strategy hiding in the payoff grid — the trial is finding it before the adaptive defense finds you.',
        href: route('readAndReact').href,
        accent: '#552583',
      },
      {
        id: 'moments',
        title: 'Playoff Moments',
        metaphor: 'the frozen second',
        logline: 'Famous playoff plays frozen one beat before they happen — click the spot history found.',
        note: 'Ray Allen’s backpedal, the chase-down, 0.4 seconds. Your legs are a disk, their reach is a disk, and the puzzle is the space between. Sometimes the geometry grades history a C — and history makes it anyway.',
        href: route('moments').href,
        accent: '#FDB927',
      },
      {
        id: 'nanu_pika',
        title: 'Tower Defense: Nanu Pika',
        metaphor: 'the siege',
        logline: 'Two small heroes, waves of trouble, and the geometry of holding a line.',
        note: 'Tower defense as a story about preparation: everything you place before the wave is a promise you keep during it.',
        href: route('nanuPikaTd').href,
        accent: '#a78bfa',
      },
      {
        id: 'cloudfall',
        title: 'Cloudfall',
        metaphor: 'the clear sky',
        logline: 'A falling-block puzzle under a bright sky: seven shapes, ten columns, and every full row clears.',
        note: 'The lightest production in the house. Pieces drop out of the clouds; keep the stack low and the sky stays open.',
        href: route('cloudfall').href,
        accent: '#3fd6f5',
      },
      {
        id: 'barrel',
        title: 'BARREL',
        metaphor: 'the moving stage',
        logline: 'Paddle in, pop up on the crest, and ride a wave whose lip folds over into a real tube.',
        note: 'The stage itself moves: a Gerstner wave rebuilt in Box2D sixty times a second, in C++ compiled to WebAssembly. Pick a reef, read the live swell, and stay in the barrel.',
        href: route('barrel').href,
        accent: '#5cccce',
      },
    ],
  },
  {
    numeral: 'Act III',
    name: 'Seasons',
    productions: [
      {
        id: 'shootaround',
        title: 'Shootaround',
        metaphor: 'the daily routine',
        logline: 'Five stations a day: puzzles from Hardwood, Pass & Cut and Read & React, then one real Hardwood round.',
        note: 'Practice before the game. Each station teaches the idea under a rule: a hash map in the shop, a knapsack under the cap, a min cut in the passing lanes, a matrix in the scouting report.',
        href: route('shootaround').href,
        accent: '#FDB927',
      },
      {
        id: 'hardwood',
        title: 'Hardwood Autochess',
        metaphor: 'court as stage',
        logline: 'An NBA auto-battler: draft a squad, call your schemes, fight ghost boards for ten rounds.',
        note: 'Your opponents are the recorded runs of other players — the theater fights back with its own audience.',
        href: route('hardwood').href,
        accent: '#FDB927',
      },
      {
        id: 'tend',
        title: 'Tend',
        metaphor: 'the slow season',
        logline: 'A small garden that grows from the habits you actually keep. Fit the seeds, mind the neighbours, plant for the drought.',
        note: 'The newest production, and the only one that runs on a real calendar. Two minutes a day; nothing dies while you are away.',
        href: route('tend').href,
        accent: '#86b86b',
      },
    ],
  },
  {
    numeral: 'Intermission',
    name: 'Visual pieces',
    productions: [
      {
        id: 'luminous_flow',
        title: 'Luminous Flow',
        metaphor: 'water',
        logline: 'Light that moves like something alive under your cursor.',
        note: 'The first piece in the repertory, and still the house lighting test: one accent, darkness, motion with a reason.',
        href: route('luminousFlow').href,
        accent: '#ff8cc2',
      },
    ],
  },
]

const BILLINGS: Billing[] = REPERTORY.flatMap((act) =>
  act.productions.map(({ id, title, logline, href }) => ({ id, title, logline, href })),
)

function browserStorage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage
  } catch {
    return null
  }
}

/**
 * The returning player's welcome, read after mount from this browser only.
 * Null on a first visit (or before mount), so the server render and a cold
 * visit show the Theater unchanged. Opening the Theater counts as a visit:
 * the journal's clock is moved forward after the welcome has been worked out.
 */
type Greeting = Welcome & { line: { id: string; text: string } | null }

function useWelcome(): Greeting | null {
  const [welcome, setWelcome] = useState<Greeting | null>(null)
  useEffect(() => {
    const storage = browserStorage()
    if (!storage) return
    const now = new Date()
    const snapshot = readSnapshot(storage, now)
    const result = welcomeBack(snapshot, BILLINGS)
    // The narrator only speaks to someone with history, like the welcome itself.
    let line: Greeting['line'] = null
    if (result) {
      const recent = loadRecent(storage)
      line = pickLine({ ...snapshot, daysAway: result.daysAway }, recent)
      saveRecent(storage, remember(recent, line.id))
    }
    setWelcome(result && { ...result, line })
    const journal = loadJournal(storage)
    if (journal) saveJournal(storage, touch(journal, now))
    if (result) {
      track('theater_welcome', {
        page: '/theater',
        metadata: { days_away: result.daysAway, notes: result.notes.map((n) => n.kind).join(','), line: line?.id ?? null },
      })
    }
  }, [])
  return welcome
}

function WelcomeBack({ welcome }: { welcome: Greeting }) {
  return (
    <IsoCard
      as="section"
      aria-label="Welcome back"
      className="mb-12 max-w-3xl p-5 sm:p-6"
    >
      <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-brass-400">
        Your seat is saved
      </p>
      <h2 className="mt-2 text-xl font-semibold text-ink-50 sm:text-2xl">{welcome.greeting}</h2>
      {welcome.line && (
        <p className="mt-2 border-l-2 border-brass-400 pl-3 text-sm italic leading-relaxed text-ink-300">
          <span className="sr-only">From the house: </span>
          {welcome.line.text}
        </p>
      )}
      {welcome.notes.length > 0 && (
        <ul className="mt-4 space-y-3">
          {welcome.notes.map((note) => (
            <li key={`${note.kind}-${note.href}`} className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
              <p className="text-sm leading-relaxed text-ink-200">{note.text}</p>
              <Link
                href={note.href}
                onClick={() =>
                  track('cta_click', {
                    page: '/theater',
                    metadata: { location: 'theater_welcome', kind: note.kind, target: note.href },
                  })
                }
                className="shrink-0 font-mono text-[11px] uppercase tracking-[0.18em] text-brass-400 transition-colors hover:text-brass-300"
              >
                {note.cta} →
              </Link>
            </li>
          ))}
        </ul>
      )}
    </IsoCard>
  )
}

function Playbill({ production, act, progress }: { production: Production; act: string; progress?: string }) {
  return (
    <IsoCard
      as={Link}
      href={production.href}
      onClick={() =>
        track('cta_click', {
          page: '/theater',
          metadata: { location: `theater_${production.id}`, act },
        })
      }
      className="group flex flex-col p-5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brass-400"
    >
      {/* The production's own colour is a flat swatch. As text on a light ground,
          half of these accents would fail AA, so the words use the chapter's. */}
      <span aria-hidden className="mb-4 block h-1.5 w-12" style={{ background: production.accent }} />
      <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-brass-400">
        {production.metaphor}
      </p>
      <h3 className="mt-2 text-xl font-semibold text-ink-50">
        <span className="ember-glint" style={glintStyle(production.title)}>{production.title}</span>
        <span className="ml-2 inline-block translate-x-0 text-ink-300 transition-transform group-hover:translate-x-1">
          →
        </span>
      </h3>
      <p className="mt-2 text-sm leading-relaxed text-ink-300">{production.logline}</p>
      <p className="mt-3 border-l-2 border-ink-600 pl-3 text-xs italic leading-relaxed text-ink-300">
        {production.note}
      </p>
      {progress && (
        <p className="mt-4 font-mono text-xs text-ink-200">
          <span className="sr-only">Your progress: </span>
          {progress}
        </p>
      )}
      <span className={`${progress ? 'mt-2' : 'mt-4'} font-mono text-[11px] uppercase tracking-[0.18em] text-ink-300 transition-colors group-hover:text-brass-300`}>
        {progress ? 'Back to your seat' : 'Take your seat'}
      </span>
    </IsoCard>
  )
}

/**
 * The experimental stage: Cloudfall played faintly over this page with W A S D
 * and Space. Off until a visitor turns it on; never remembered between visits,
 * so nobody arrives to a page that has already taken their Space bar.
 */
function Experimental({ on, onToggle }: { on: boolean; onToggle: () => void }) {
  // Keyboard-only: a phone has no W A S D, so it gets a plain note instead of a dead button.
  const [keyboard, setKeyboard] = useState(true)
  useEffect(() => {
    setKeyboard(window.matchMedia?.('(hover: hover) and (pointer: fine)').matches ?? true)
  }, [])
  return (
    <section aria-label="Experimental" className="mt-12">
      <div className="mb-6 flex items-baseline gap-3 w-fit border border-ink-700 bg-ink-900 px-3 py-1.5">
        <h2 className="font-mono text-sm uppercase tracking-[0.25em] text-ink-300">Experimental</h2>
        <span className="text-lg font-semibold text-ink-200">Backstage</span>
      </div>
      <IsoCard className="p-5 sm:flex sm:items-center sm:gap-6">
        <div className="flex-1">
          <span aria-hidden className="mb-4 block h-1.5 w-12 bg-[#3fd6f5]" />
          <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-brass-400">the stage floor</p>
          <h3 className="mt-2 text-xl font-semibold text-ink-50">Cloudfall, backstage</h3>
          <p className="mt-2 text-sm leading-relaxed text-ink-300">
            Turn it on and Cloudfall plays over this page, faint enough to read through.
            A and D move, W turns, S drops a row, Space drops the piece. Esc puts it away.
          </p>
          <p className="mt-3 border-l-2 border-ink-600 pl-3 text-xs italic leading-relaxed text-ink-300">
            An experiment in a game you can keep half an eye on: no window of its own,
            no clicks, just the keys under your left hand.
          </p>
        </div>
        {keyboard ? (
          <button
            type="button"
            onClick={onToggle}
            aria-pressed={on}
            data-testid="backstage-toggle"
            className={`mt-4 shrink-0 border border-ink-400 px-5 py-2 font-mono text-xs uppercase tracking-[0.18em] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass-400 sm:mt-0 ${
              on ? 'bg-ink-100 text-ink-950' : 'text-ink-200 hover:bg-ink-800 hover:text-ink-50'
            }`}
          >
            {on ? 'Put it away' : 'Play backstage'}
          </button>
        ) : (
          <p className="mt-4 shrink-0 font-mono text-xs text-ink-300 sm:mt-0">Needs a keyboard</p>
        )}
      </IsoCard>
    </section>
  )
}

export default function Theater() {
  const welcome = useWelcome()
  const [backstage, setBackstage] = useState(false)
  const toggleBackstage = useCallback(() => {
    track('cta_click', { page: '/theater', metadata: { location: 'theater_backstage', on: !backstage } })
    setBackstage(!backstage)
  }, [backstage])
  const closeBackstage = useCallback(() => setBackstage(false), [])
  return (
    <main className="min-h-screen text-ink-100 font-sans">
      <Head>
        <title>The Zero Theater | Brooks Roley</title>
        <meta property="og:title" content="The Zero Theater | Brooks Roley" key="og:title" />
        <meta property="og:description" content="The games of brooksroley.com, staged as productions — duels, trials, seasons, and intermission pieces. Every piece framed, every seat free." key="og:description" />
        <meta
          name="description"
          content="The games of brooksroley.com, staged as productions — duels, trials, seasons, and intermission pieces. Every piece framed, every seat free."
        />
      </Head>

      <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 md:py-16 xl:ml-[5vw]">
        {/* ── Marquee ── */}
        <IsoCard as="header" className="mb-12 px-5 py-8 text-center sm:p-10">
          <p className="font-mono text-xs uppercase tracking-[0.3em] text-brass-400">
            Now showing · admission free
          </p>
          {/* Plain type: EmberText's cream dots need a dark ground, and never rest. */}
          <h1 className="mt-3 text-[clamp(1.9rem,8.5vw,3.75rem)] font-bold leading-[1.1] tracking-tight text-ink-50">
            The Zero <span className="text-brass-400">Theater</span>
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-sm leading-relaxed text-ink-300 sm:text-base">
            Every game on this site is a production: it gets a stage, a metaphor it
            holds from curtain to curtain, and a playbill note from the maker. Duels
            first, then trials, then a whole season. The intermission pieces are just
            light — stay as long as you like.
          </p>
        </IsoCard>

        {welcome && <WelcomeBack welcome={welcome} />}

        {/* ── Acts ── */}
        <div className="space-y-14">
          {REPERTORY.map((act) => (
            <section key={act.numeral} aria-label={`${act.numeral} — ${act.name}`}>
              <div className="mb-6 flex items-baseline gap-3 w-fit border border-ink-700 bg-ink-900 px-3 py-1.5">
                <h2 className="font-mono text-sm uppercase tracking-[0.25em] text-ink-300">
                  {act.numeral}
                </h2>
                <span className="text-lg font-semibold text-ink-200">{act.name}</span>
              </div>
              <div className="grid gap-7 sm:grid-cols-2 lg:grid-cols-3">
                {act.productions.map((p) => (
                  <Playbill key={p.id} production={p} act={act.numeral} progress={welcome?.progress[p.id]} />
                ))}
              </div>
            </section>
          ))}
        </div>

        <Experimental on={backstage} onToggle={toggleBackstage} />

        {/* ── The frame: house note ── */}
        <IsoCard as="footer" className="mt-16 p-6">
          <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-brass-400">
            From the house
          </p>
          <p className="mt-3 max-w-3xl text-sm leading-relaxed text-ink-300">
            This theater is itself a piece, held to the same standard as everything
            on its stage: one light against the dark, one metaphor, a frame, and no
            placeholder anything. The house style that governs it lives in the
            repository as{' '}
            <span className="font-mono text-ink-200">docs/ART_DIRECTION.md</span>{' '}
            — six pillars and a pre-curtain checklist that every new production must
            pass. The theater also watches its own audience: what gets played shapes
            what gets staged next.
          </p>
        </IsoCard>
      </div>
      {backstage && <BackstageBlocks onExit={closeBackstage} />}
    </main>
  )
}
