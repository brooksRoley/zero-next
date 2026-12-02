import type { NextApiRequest, NextApiResponse } from "next";
import { sql } from "src/lib/db";
import { supabase } from "src/lib/supabase";
import { isValidAdminKey, isValidAnalyticsReadKey } from "src/lib/adminAuth";
import { safeEqual } from "src/lib/safeEqual";
import { computeCalibration, median } from "src/lib/pente/puzzleCalibration";
import { STARTING_ELO } from "src/lib/pente/elo";
import { ensureEventsSchema } from "src/lib/eventsSchema";
import { readVisitorStats, type VisitorStats } from "src/lib/visitorStats";

// The /admin/analytics page is gated by src/proxy.ts via the
// tracker_session cookie, so browser requests are checked against that same
// cookie here. Also accepts the shared x-admin-key header (same pattern as
// /api/admin/leads) so non-browser sessions — this routine's own CFO/CTO/
// Data-Sci audits included — can read unit-economics data without a browser
// session, instead of estimating cost/engagement off rate-limit ceilings.
// The read-only x-analytics-key (ANALYTICS_READ_KEY) is accepted here and
// nowhere else, so the routine can read this GET without holding ADMIN_KEY.
function isAuthorized(req: NextApiRequest): boolean {
  const expected = process.env.ADMIN_SESSION_TOKEN;
  const cookieOk = safeEqual(req.cookies?.tracker_session, expected);
  return cookieOk || isValidAdminKey(req) || isValidAnalyticsReadKey(req);
}

// Surfaced first and always shown (even at zero) because they map directly to
// monetization decisions — e.g. premium_interest is the Daily Challenge's
// "is the premium puzzle tier worth building?" signal, which was firing but
// completely dark before this dashboard read it.
const PRIORITY_EVENTS = [
  "premium_interest",
  "lead_submit",
  "funding_notify",
  "digital_product_notify",
  "resume_pdf_download",
  "daily_challenge_completed",
] as const;

type EventTotalRow = { event_type: string; count: number; sessions: number };

type LlmUsageRow = {
  route: string;
  provider: string | null;
  model: string | null;
  calls: number;
  input_tokens: number;
  output_tokens: number;
};

type CalibrationRow = {
  id: string;
  rating: number;
  timesServed: number;
  timesSolved: number;
  solveRate: number;
  expectedSolveRate: number;
  gap: number;
};

type SupabaseStats = {
  puzzleBank: { count: number; avgRating: number | null };
  puzzleAttempts: { total: number; solved: number };
  gameResults: { total: number; byOpponentType: { bot: number; human: number } };
  players: { count: number; avgGameElo: number | null };
  go: {
    players: { count: number; avgElo: number | null };
    puzzleAttempts: { total: number; solved: number };
  };
  puzzleCalibration: { referenceElo: number; worst: CalibrationRow[] };
};

// Read-only aggregate stats from the Supabase game database (Pente/Go live
// there, not in Neon — see CLAUDE.md). Returns null when Supabase isn't
// configured (preview/CI, where `supabase` is null) and degrades to zero/null
// per section if a table is unmigrated or a query errors, so a game-side gap
// never takes down the Neon-backed business analytics above.
async function readSupabaseStats(): Promise<SupabaseStats | null> {
  if (!supabase) return null;
  const db = supabase;

  const safe = async <T>(fn: () => Promise<T>, fallback: T): Promise<T> => {
    try {
      return await fn();
    } catch {
      return fallback;
    }
  };

  // Count without transferring rows (head + exact count).
  const countAll = async (table: string): Promise<number> => {
    const { count, error } = await db
      .from(table)
      .select("*", { count: "exact", head: true });
    if (error) throw error;
    return count ?? 0;
  };
  const countEq = async (
    table: string,
    column: string,
    value: string | boolean
  ): Promise<number> => {
    const { count, error } = await db
      .from(table)
      .select("*", { count: "exact", head: true })
      .eq(column, value);
    if (error) throw error;
    return count ?? 0;
  };
  // Average a numeric column in JS (these game tables are small; PostgREST
  // aggregate functions aren't enabled by default so we don't rely on them).
  const avgColumn = async (
    table: string,
    column: string
  ): Promise<number | null> => {
    const { data, error } = await db.from(table).select(column);
    if (error) throw error;
    const nums = (data ?? [])
      .map((row) => Number((row as unknown as Record<string, unknown>)[column]))
      .filter((n) => Number.isFinite(n));
    if (nums.length === 0) return null;
    const mean = nums.reduce((sum, n) => sum + n, 0) / nums.length;
    return Math.round(mean * 10) / 10;
  };
  // Full rows (not an aggregate) for a small set of columns — used by the
  // puzzle-rating calibration report below, which needs per-row rating +
  // attempt counts rather than a single averaged number.
  const selectRows = async <T>(
    table: string,
    columns: string
  ): Promise<T[]> => {
    const { data, error } = await db.from(table).select(columns);
    if (error) throw error;
    return (data ?? []) as T[];
  };

  const [
    puzzleCount,
    avgRating,
    attemptsTotal,
    attemptsSolved,
    gameResultsTotal,
    botGames,
    humanGames,
    playerCount,
    avgGameElo,
    goPlayerCount,
    avgGoElo,
    goAttemptsTotal,
    goAttemptsSolved,
    puzzleBankRows,
    playerEloRows,
  ] = await Promise.all([
    safe(() => countAll("puzzle_bank"), 0),
    safe(() => avgColumn("puzzle_bank", "rating"), null),
    safe(() => countAll("puzzle_attempts"), 0),
    safe(() => countEq("puzzle_attempts", "solved", true), 0),
    safe(() => countAll("game_results"), 0),
    safe(() => countEq("game_results", "opponent_type", "bot"), 0),
    safe(() => countEq("game_results", "opponent_type", "human"), 0),
    safe(() => countAll("players"), 0),
    safe(() => avgColumn("players", "game_elo"), null),
    // Go lives in its own tables (go_players / go_puzzle_attempts) — isolated
    // from Pente's ELO per CLAUDE.md, but that also meant the game was
    // invisible here: Go engagement had zero visibility in this dashboard.
    safe(() => countAll("go_players"), 0),
    safe(() => avgColumn("go_players", "go_elo"), null),
    safe(() => countAll("go_puzzle_attempts"), 0),
    safe(() => countEq("go_puzzle_attempts", "solved", true), 0),
    // Per-puzzle rating + attempt counts, and per-player puzzle ELO — raw
    // rows, not aggregates, since calibration needs to compare each puzzle
    // individually against the field's median strength.
    safe(
      () =>
        selectRows<{ id: string; rating: number; times_served: number; times_solved: number }>(
          "puzzle_bank",
          "id, rating, times_served, times_solved"
        ),
      []
    ),
    safe(() => selectRows<{ elo: number }>("players", "elo"), []),
  ]);

  const referenceElo =
    median(
      playerEloRows.map((r) => Number(r.elo)).filter((n) => Number.isFinite(n))
    ) ?? STARTING_ELO;
  const worstCalibrated = computeCalibration(puzzleBankRows, referenceElo);

  return {
    puzzleBank: { count: puzzleCount, avgRating },
    puzzleAttempts: { total: attemptsTotal, solved: attemptsSolved },
    gameResults: {
      total: gameResultsTotal,
      byOpponentType: { bot: botGames, human: humanGames },
    },
    players: { count: playerCount, avgGameElo },
    go: {
      players: { count: goPlayerCount, avgElo: avgGoElo },
      puzzleAttempts: { total: goAttemptsTotal, solved: goAttemptsSolved },
    },
    puzzleCalibration: { referenceElo, worst: worstCalibrated },
  };
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed" });
  }

  if (
    !process.env.ADMIN_SESSION_TOKEN &&
    !process.env.ADMIN_KEY &&
    !process.env.ANALYTICS_READ_KEY
  ) {
    return res.status(503).json({
      error:
        "Admin access is not configured (missing ADMIN_SESSION_TOKEN, ADMIN_KEY or ANALYTICS_READ_KEY).",
    });
  }

  if (!isAuthorized(req)) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  try {
    const [pageViews, leadCounts, eventTotalsRaw, eventsByPage, funnelRows, llmUsageRaw] = await Promise.all([
      sql`
        SELECT
          COALESCE(page, metadata->>'path', '(unknown)') AS path,
          COUNT(*)::int AS views,
          COUNT(DISTINCT session_id)::int AS sessions
        FROM events
        WHERE event_type = 'page_view'
          AND created_at > NOW() - INTERVAL '30 days'
        GROUP BY 1
        ORDER BY views DESC
      `,
      sql`
        SELECT
          COUNT(*)::int AS total,
          COUNT(*) FILTER (WHERE created_at > NOW() - INTERVAL '30 days')::int AS last_30_days
        FROM leads
      `,
      // Every tracked interaction except page_view (shown separately above).
      sql`
        SELECT
          event_type,
          COUNT(*)::int AS count,
          COUNT(DISTINCT session_id)::int AS sessions
        FROM events
        WHERE event_type <> 'page_view'
          AND created_at > NOW() - INTERVAL '30 days'
        GROUP BY event_type
        ORDER BY count DESC
      `,
      // Same window, broken out by the page each event fired on.
      sql`
        SELECT
          event_type,
          COALESCE(page, '(unknown)') AS page,
          COUNT(*)::int AS count
        FROM events
        WHERE event_type <> 'page_view'
          AND created_at > NOW() - INTERVAL '30 days'
        GROUP BY event_type, page
        ORDER BY event_type ASC, count DESC
      `,
      // Consulting funnel, one row of distinct-session counts per step.
      // page_view is scoped to the consulting page ('/consulting' from the
      // global _app tracker; the page's own funnel events use page 'consulting');
      // the later steps only ever fire from the consulting funnel.
      sql`
        SELECT
          COUNT(DISTINCT session_id) FILTER (
            WHERE event_type = 'page_view'
              AND COALESCE(page, metadata->>'path') IN ('/consulting', 'consulting')
          )::int AS page_view,
          COUNT(DISTINCT session_id) FILTER (WHERE event_type = 'section_view')::int AS section_view,
          COUNT(DISTINCT session_id) FILTER (WHERE event_type = 'lead_form_submit')::int AS lead_form_submit,
          COUNT(DISTINCT session_id) FILTER (WHERE event_type = 'lead_submit')::int AS lead_submit
        FROM events
        WHERE created_at > NOW() - INTERVAL '30 days'
      `,
      // Token usage for the site's two unmetered LLM routes (ai-gateway,
      // generate-profile), logged by src/lib/ai-providers/usageLog.ts.
      // Token counts only — no dollar conversion, since pricing varies per
      // provider/model and both routes let the caller pick either.
      sql`
        SELECT
          COALESCE(page, '(unknown)') AS route,
          metadata->>'provider' AS provider,
          metadata->>'model' AS model,
          COUNT(*)::int AS calls,
          COALESCE(SUM((metadata->>'inputTokens')::int), 0)::int AS input_tokens,
          COALESCE(SUM((metadata->>'outputTokens')::int), 0)::int AS output_tokens
        FROM events
        WHERE event_type = 'llm_usage'
          AND created_at > NOW() - INTERVAL '7 days'
        GROUP BY 1, 2, 3
        ORDER BY (input_tokens + output_tokens) DESC
      `,
    ]);

    // Guarantee the monetization-signal events appear even at zero, then float
    // them to the top so they're the first thing read.
    const totals = eventTotalsRaw as EventTotalRow[];
    const seen = new Map(totals.map((r) => [r.event_type, r]));
    for (const name of PRIORITY_EVENTS) {
      if (!seen.has(name)) {
        const row = { event_type: name, count: 0, sessions: 0 };
        seen.set(name, row);
        totals.push(row);
      }
    }
    const priorityRank = (t: string) => {
      const i = PRIORITY_EVENTS.indexOf(t as (typeof PRIORITY_EVENTS)[number]);
      return i === -1 ? PRIORITY_EVENTS.length : i;
    };
    const events = totals.sort((a, b) => {
      const pr = priorityRank(a.event_type) - priorityRank(b.event_type);
      return pr !== 0 ? pr : b.count - a.count;
    });

    const funnelRow =
      (funnelRows as Array<Record<string, number>>)[0] ?? {};
    const funnel = [
      { step: "page_view", label: "Consulting page view", sessions: funnelRow.page_view ?? 0 },
      { step: "section_view", label: "Scrolled to FAQ", sessions: funnelRow.section_view ?? 0 },
      { step: "lead_form_submit", label: "Submitted form", sessions: funnelRow.lead_form_submit ?? 0 },
      { step: "lead_submit", label: "Lead captured", sessions: funnelRow.lead_submit ?? 0 },
    ];

    // Game-side stats from Supabase; null when unconfigured, and self-guarded
    // so it can't throw the request into the 503 catch below.
    const supabaseStats = await readSupabaseStats();

    // Visitor-level reads ("who stops by"). Self-guarded like the Supabase
    // block: null if the schema migration or the reads fail outright.
    let visitors: VisitorStats | null = null;
    try {
      await ensureEventsSchema();
      visitors = await readVisitorStats(sql);
    } catch {
      visitors = null;
    }

    const llmUsage = llmUsageRaw as LlmUsageRow[];
    const llmUsageTotals = llmUsage.reduce(
      (acc, row) => ({
        calls: acc.calls + row.calls,
        inputTokens: acc.inputTokens + row.input_tokens,
        outputTokens: acc.outputTokens + row.output_tokens,
      }),
      { calls: 0, inputTokens: 0, outputTokens: 0 }
    );

    return res.status(200).json({
      pageViews,
      leads: leadCounts[0] ?? { total: 0, last_30_days: 0 },
      events,
      eventsByPage,
      funnel,
      supabaseStats,
      visitors,
      priorityEvents: PRIORITY_EVENTS,
      llmUsage: { rows: llmUsage, totals: llmUsageTotals, windowDays: 7 },
      _meta: { windowDays: 30 },
    });
  } catch (e: unknown) {
    return res
      .status(503)
      .json({ error: e instanceof Error ? e.message : "Unknown error" });
  }
}
