// @ts-check
import Head from 'next/head'
import { route, SITE_ORIGIN } from 'src/lib/routes'
import Link from 'next/link'
import Reveal from 'src/components/Reveal'
import IsoCard from 'src/components/world/IsoCard'
import ShootingDrill from 'src/components/basketball-platform/ShootingDrill'
import JumpshotSimulator from 'src/components/basketball-platform/JumpshotSimulator'
import LayerCard, { SYSTEM_LAYERS } from 'src/components/basketball-platform/SystemLayers'
import ArchitectureDiagram from 'src/components/basketball-platform/ArchitectureDiagram'
import AutobattlerBacktestSection from 'src/components/basketball-platform/AutobattlerBacktestSection'

const TECH_STACK = [
  { category: 'Languages', items: ['Python', 'C++17', 'Swift', 'TypeScript', 'JavaScript'] },
  { category: 'Frameworks', items: ['Flask', 'FastAPI', 'Vue 3', 'SwiftUI', 'Next.js'] },
  { category: 'Data', items: ['PostgreSQL', 'pandas', 'nba_api', 'balldontlie.io'] },
  { category: 'Infra', items: ['WebAssembly', 'Emscripten', 'Fly.io', 'Vercel', 'GitHub Pages'] },
  { category: 'Testing', items: ['pytest', 'C++ unit tests', 'E2E bot suite', 'Balance analysis'] },
]

// ── Page ──────────────────────────────────────────────────────────────────────

export default function BasketballPlatformPage() {
  return (
    <main className="min-h-screen text-ink-100 font-sans">
      <Head>
        <title>Basketball Data Platform | Brooks Roley</title>
        <meta name="description" content="A unified basketball analytics system: Python data pipeline, C++ WASM simulation engine, Vue 3 auto-battler game, and native SwiftUI iOS app." />
        <meta property="og:title" content="Basketball Data Platform | Brooks Roley" key="og:title" />
        <meta property="og:description" content="Real-time NBA analytics, physics-based simulation, and interactive game experiences — built across Python, C++, Vue 3, and SwiftUI." key="og:description" />
        <meta property="og:image" content={`${SITE_ORIGIN}/BRBaller.png`} key="og:image" />
      </Head>

      <style>{`
        @keyframes fadeUp {
          0%   { opacity: 1; transform: translateY(0); }
          100% { opacity: 0; transform: translateY(-18px); }
        }
      `}</style>

      <header className="px-4 pt-6 sm:px-6">
        <Link href={route('basketball').href} className="block w-fit border border-ink-700 bg-ink-900 px-3 py-1.5 text-sm text-ink-300 hover:text-ink-100 transition-colors">
          &larr; Basketball
        </Link>
      </header>

      <div className="max-w-4xl mx-auto xl:ml-[6vw] px-4 sm:px-6 py-10 sm:py-14">

        {/* ── Hero ── */}
        <Reveal>
          <IsoCard className="mb-14 p-6 sm:p-10">
            <div className="flex items-center gap-3 mb-4">
              <span className="text-2xl">&#127936;</span>
              <span className="text-xs font-mono uppercase tracking-widest text-ink-300">
                Full-Stack System &middot; 4 Codebases &middot; 5 Languages
              </span>
            </div>
            <h1 className="text-3xl sm:text-4xl md:text-5xl font-bold tracking-tight text-ink-50 mb-5">
              Basketball Data Platform
            </h1>
            <p className="text-ink-300 text-lg leading-relaxed max-w-3xl">
              A unified system for basketball analytics, simulation, and interactive gaming &mdash;
              spanning a Python data pipeline, a C++ physics engine compiled to WebAssembly,
              a Vue 3 auto-battler, and a native SwiftUI iOS app.
            </p>
          </IsoCard>
        </Reveal>

        {/* ── Shooting Drill ── */}
        <Reveal delay={100}>
          <section className="mb-14">
            <h2 className="w-fit border border-ink-700 bg-ink-900 px-3 py-1.5 text-sm font-semibold uppercase tracking-widest text-ink-300 mb-5">
              Try the Simulation
            </h2>
            <ShootingDrill />
            <p className="mx-auto mt-4 w-fit border border-ink-700 bg-ink-900 px-3 py-1.5 text-xs text-ink-300 font-mono text-center">
              The same shot-zone model powers the C++ simulation engine and game matchmaking.
            </p>
          </section>
        </Reveal>

        {/* ── Jumpshot Lab ── */}
        <Reveal delay={150}>
          <section className="mb-14">
            <h2 className="w-fit border border-ink-700 bg-ink-900 px-3 py-1.5 text-sm font-semibold uppercase tracking-widest text-ink-300 mb-5">
              Jumpshot Lab
            </h2>
            <JumpshotSimulator />
            <p className="mx-auto mt-4 w-fit border border-ink-700 bg-ink-900 px-3 py-1.5 text-xs text-ink-300 font-mono text-center">
              Arc · release · backspin · footwork. The same variables the C++ engine uses to evaluate every shot.
            </p>
          </section>
        </Reveal>

        {/* ── System Layers ── */}
        <section className="mb-14">
          <Reveal>
            <h2 className="w-fit border border-ink-700 bg-ink-900 px-3 py-1.5 text-sm font-semibold uppercase tracking-widest text-ink-300 mb-6">
              System Layers
            </h2>
          </Reveal>
          <div className="space-y-5">
            {SYSTEM_LAYERS.map((layer, i) => (
              <LayerCard key={layer.id} layer={layer} index={i} />
            ))}
          </div>
        </section>

        {/* ── Architecture Diagram ── */}
        <Reveal delay={200}>
          <section className="mb-14">
            <h2 className="w-fit border border-ink-700 bg-ink-900 px-3 py-1.5 text-sm font-semibold uppercase tracking-widest text-ink-300 mb-5">
              System Architecture
            </h2>
            <ArchitectureDiagram />
            <p className="mx-auto mt-4 w-fit border border-ink-700 bg-ink-900 px-3 py-1.5 text-xs text-ink-300 font-mono text-center">
              Data flows left to right: external APIs &rarr; service layer &rarr; engines &amp; clients
            </p>
          </section>
        </Reveal>

        {/* ── Full Tech Stack ── */}
        <Reveal>
          <section className="mb-14">
            <h2 className="w-fit border border-ink-700 bg-ink-900 px-3 py-1.5 text-sm font-semibold uppercase tracking-widest text-ink-300 mb-5">
              Technology Stack
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {TECH_STACK.map((group) => (
                <IsoCard key={group.category} className="p-5">
                  <p className="text-xs font-semibold uppercase tracking-wider text-ink-300 mb-3">{group.category}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {group.items.map((item) => (
                      <span key={item} className="text-xs px-2.5 py-1 border border-ink-700 bg-ink-800 text-ink-300 font-mono">
                        {item}
                      </span>
                    ))}
                  </div>
                </IsoCard>
              ))}
            </div>
          </section>
        </Reveal>

        {/* ── Design Decisions ── */}
        <Reveal>
          <section className="mb-14">
            <h2 className="w-fit border border-ink-700 bg-ink-900 px-3 py-1.5 text-sm font-semibold uppercase tracking-widest text-ink-300 mb-5">
              Key Design Decisions
            </h2>
            <div className="grid sm:grid-cols-2 gap-6">
              {[
                {
                  title: 'WASM for Simulation',
                  desc: 'C++ compiled to WebAssembly runs the physics engine at near-native speed in the browser. The binary is 241KB. Emscripten\'s embind exposes a small typed API, and match state crosses to the client as JSON.',
                },
                {
                  title: 'Protocol-Driven Services',
                  desc: 'Both the Swift and Python codebases use protocol/interface patterns for data services. This enables mock implementations for testing, runtime service switching, and clean dependency injection without external DI frameworks.',
                },
                {
                  title: 'Ghost Matchmaking',
                  desc: 'Instead of real-time multiplayer (which requires always-on infrastructure), the auto-battler saves board states to PostgreSQL and matches players against ghosts of previous runs. Same competitive feel, a fraction of the infrastructure cost.',
                },
                {
                  title: 'Shared Domain Model',
                  desc: 'PlayerEntity, SynergyEngine, ShotProbability, and GameEconomy are implemented identically in C++ and Swift. This shared domain model means game balance tuning in one language transfers directly to the other.',
                },
              ].map((card) => (
                <IsoCard key={card.title} className="p-5">
                  <p className="font-semibold text-ink-50 mb-1.5">{card.title}</p>
                  <p className="text-sm text-ink-300 leading-relaxed">{card.desc}</p>
                </IsoCard>
              ))}
            </div>
          </section>
        </Reveal>



        <section className="mt-20">
          <IsoCard className="p-6 sm:p-10">
            <h2 className="text-3xl font-semibold text-ink-50 mb-2">Autobattler Engine: Backtest 2025-26</h2>
            <p className="text-ink-200 mb-8">
              A regression-tuned NBA tactical simulator. The engine&apos;s coefficients are
              fit against the completed 2025-26 season across three targets: team W-L
              (macro), per-player box (meso), and per-player 8-zone shot-origin
              distributions (spatial). Shot-origin priors are synthesized from public
              aggregates until raw shot-chart data is re-sourced.
            </p>
            <AutobattlerBacktestSection />
          </IsoCard>
        </section>

      </div>
    </main>
  )
}
