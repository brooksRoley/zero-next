// @ts-check
/**
 * Live results of the autobattler engine's 2025-26 backtest, read from /api/nba/autobattler/*.
 *
 * Degrades to an explanatory message when the endpoint returns 503 (no active
 * coefficients) rather than spinning forever — the backtest is not always
 * activated against production.
 */
import { useState, useEffect } from 'react'
import TeamResidualsTable from 'src/components/autobattler/TeamResidualsTable'
import CoefficientsTable from 'src/components/autobattler/CoefficientsTable'
import ShotHeatmap from 'src/components/autobattler/ShotHeatmap'

// The tables are tuned for a dark ground (pale green and rose figures), so they
// keep one as an inset. Fixed colours: the ink tokens turn light on this page.
const INSET = 'bg-[#1A2638] p-4 text-[#F5F2ED]'

// ── Autobattler Backtest Section ──────────────────────────────────────────────────────

export default function AutobattlerBacktestSection() {
  const [summary, setSummary] = useState(null)
  const [error, setError] = useState(null)
  const [heroPlayerId] = useState(2544) // LeBron ESPN id — fallback if not in backtest
  const [heroData, setHeroData] = useState(null)

  useEffect(() => {
    fetch('/api/nba/autobattler/summary').then(async (r) => {
      if (r.ok) setSummary(await r.json())
      else setError((await r.json()).error)
    }).catch((e) => setError(String(e)))
  }, [])

  useEffect(() => {
    if (!heroPlayerId) return
    fetch(`/api/nba/autobattler/player/${heroPlayerId}`).then(async (r) => {
      if (r.ok) setHeroData(await r.json())
      else setHeroData(null)
    }).catch(() => setHeroData(null))
  }, [heroPlayerId])

  if (error) return <div className="text-sm text-ink-200">Backtest not yet activated: {error}</div>
  if (!summary) return <div className="text-sm text-ink-200">Loading backtest...</div>

  return (
    <div className="space-y-10">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
        <Scorecard label="Wins MAE" value={summary.metrics?.best_loss?.toFixed(3) ?? 'n/a'} />
        <Scorecard label="Fit season" value={summary.fit_season} />
        <Scorecard label="Version" value={summary.version} />
      </div>
      <div>
        <h3 className="text-xl text-ink-50 mb-3">Team residuals</h3>
        <div className={INSET}><TeamResidualsTable rows={summary.teams ?? []} /></div>
      </div>
      {heroData && (
        <div>
          <h3 className="text-xl text-ink-50 mb-3">Player shot origins (sim vs prior)</h3>
          <div className={INSET}>
            <ShotHeatmap simBins={heroData.sim_shot_bins ?? {}} priorBins={heroData.actual_shot_bins ?? {}} />
          </div>
        </div>
      )}
      <div>
        <h3 className="text-xl text-ink-50 mb-3">Active coefficients</h3>
        <div className={INSET}><CoefficientsTable coeffs={summary.coefficients ?? {}} /></div>
      </div>
      <details className="text-sm text-ink-200">
        <summary className="cursor-pointer text-ink-50">Methodology</summary>
        <p className="mt-3 leading-relaxed">
          The engine uses a stat-mapper (real season stats → 0-100 ratings) feeding a
          Monte Carlo game simulator. Coefficients are fit with CMA-ES against a
          weighted multi-objective loss: L = 0.4·L_wl + 0.4·L_box + 0.2·L_spa,
          where L_wl is MAE of season wins ÷ 82, L_box is per-player normalized
          RMSE across (PTS, REB, AST), and L_spa is Jensen-Shannon divergence
          between simulated and prior 8-zone shot-origin distributions.
          Shot priors are generated from position, height, and 3-point rate;
          real shot-chart ingest is deferred pending a new data source (stats.nba.com
          stopped serving in 2026). Scheme extraction is a heuristic pattern-match
          on opponent shot mix.
        </p>
      </details>
    </div>
  )
}

function Scorecard({ label, value }) {
  return (
    <div className="p-4 bg-ink-800 border border-ink-700">
      <div className="text-xs text-ink-300">{label}</div>
      <div className="text-2xl font-mono mt-1 text-ink-50">{value}</div>
    </div>
  )
}
