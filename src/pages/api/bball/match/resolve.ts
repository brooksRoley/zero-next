import type { NextApiRequest, NextApiResponse } from "next";
import { sql } from "src/lib/db";
import { applyBballCors } from "src/lib/bballCors";
import { matchLimiter, overLimit } from "src/lib/bballLimits";
import { lossDamage } from "src/lib/bballDamage";
import { loadRoster } from "src/lib/bball/roster";
import { isMissingColumn } from "src/lib/bball/pgErrors";
import { serverRulesVersion } from "src/lib/bball/hardwood/rulesVersion";
import { replayRound, OFFENSE_IDS, COVERAGE_IDS } from "src/lib/bball/hardwood/replay";
import {
  cleanRulesVersion, isClientReason, unverifiedPolicy, type UnverifiedReason,
} from "src/lib/bball/hardwood/unverifiedPolicy";
import type { SanitizedBoard } from "src/lib/bball/validateBoard";

const MAX_ROUNDS = 10; // mirrors economy.js MAX_ROUNDS

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (applyBballCors(req, res)) return;
  if (req.method !== "POST") return res.status(405).end();
  if (overLimit(matchLimiter, req, res)) return;

  const { run_id, round_number, result, margin, overtime, rules_version, offense, coverage } = (req.body ?? {}) as {
    run_id?: unknown;
    round_number?: unknown;
    result?: unknown;
    margin?: unknown; // points the round was lost by (optional; older clients omit it)
    overtime?: unknown; // true when lost in sudden-death overtime
    rules_version?: unknown; // the client's fight rules (BballTactics scripts/rulesVersion.mjs)
    offense?: unknown; // the scheme calls the fight was played with
    coverage?: unknown;
  };
  if (typeof run_id !== "string" || !Number.isInteger(round_number)) {
    return res.status(400).json({ error: "run_id and round_number required" });
  }
  if (result !== "win" && result !== "loss") {
    return res.status(400).json({ error: 'result must be "win" or "loss"' });
  }

  // A round can only resolve if its board was actually submitted — resolve
  // without a matchup is a forged result. The row also holds the matchup the
  // server served (opponent board + seed) once /api/bball/setup has added
  // those columns.
  let boards: Array<Record<string, unknown>>;
  let hasFightColumns = true;
  try {
    boards = (await sql`
      SELECT board_data, opponent_board, fight_seed FROM bball_board_states
      WHERE run_id = ${run_id} AND round_number = ${round_number}
    `) as Array<Record<string, unknown>>;
  } catch (err) {
    if (!isMissingColumn(err)) throw err;
    hasFightColumns = false;
    boards = (await sql`
      SELECT id FROM bball_board_states
      WHERE run_id = ${run_id} AND round_number = ${round_number}
    `) as Array<Record<string, unknown>>;
  }
  if (!boards.length) {
    return res.status(409).json({ error: "No board submitted for this round" });
  }

  // Re-run the round when we can: the stored boards and seed, the client's
  // scheme calls, and the same rules (engine + fight setup) as the client.
  // Then the server's result decides HP, not the client's report.
  let official = { result, margin, overtime } as { result: "win" | "loss"; margin: unknown; overtime: unknown };
  let unverified: UnverifiedReason | null = null;
  const row = boards[0];
  const seed = Number(row.fight_seed);
  if (!hasFightColumns) {
    unverified = "no_fight_columns";
  } else if (!Number.isInteger(seed) || seed <= 0 || !row.opponent_board || !row.board_data) {
    unverified = "no_matchup";
  } else if (rules_version !== serverRulesVersion()) {
    unverified = rules_version ? "rules_mismatch" : "no_rules_version";
  } else if (
    typeof offense !== "string" || !OFFENSE_IDS.has(offense) ||
    typeof coverage !== "string" || !COVERAGE_IDS.has(coverage)
  ) {
    unverified = "bad_scheme";
  } else {
    try {
      const replay = await replayRound({
        homeBoard: row.board_data as SanitizedBoard,
        opponentBoard: row.opponent_board as object,
        offense,
        coverage,
        roster: await loadRoster(),
        seed,
      });
      official = { result: replay.result, margin: replay.awayScore - replay.homeScore, overtime: replay.overtime };
      if (replay.result !== result) {
        console.warn("bball resolve: re-run disagreed with the reported result", {
          run_id, round_number, reported: result, replay,
        });
      }
    } catch (err) {
      // A replay failure must not block the run: fall back to the report.
      unverified = "replay_error";
      console.error("bball resolve: re-run failed; using the reported result", err);
    }
  }

  const verified = unverified === null;

  if (unverified) {
    const rejected = isClientReason(unverified) && unverifiedPolicy() === "reject";
    console.warn("bball resolve: round not verified", {
      run_id, round_number, reason: unverified, client_rules: cleanRulesVersion(rules_version), rejected,
    });
    if (rejected) {
      // Nothing is written: the round stays open, so a claim can't move the run.
      return res.status(409).json({
        error: "This game version is out of date, so the round can't be checked. Reload the page to update.",
        reason: unverified,
      });
    }
  }

  // Atomic, round-bound update: the WHERE clause makes a stale or repeated
  // resolve (replay, double-report, race) a no-op instead of extra damage
  // or free round advancement.
  const damage = official.result === "loss" ? lossDamage(official.margin, official.overtime) : 0;
  const rows = await sql`
    UPDATE bball_runs
    SET health = health - ${damage},
        current_round = current_round + 1,
        status = CASE
          WHEN health - ${damage} <= 0 THEN 'lost'
          WHEN current_round + 1 > ${MAX_ROUNDS} THEN 'won'
          ELSE 'active'
        END
    WHERE id = ${run_id} AND status = 'active' AND current_round = ${round_number}
    RETURNING health, current_round, status
  `;
  if (!rows.length) {
    return res.status(409).json({ error: "Run not found, already ended, or round already resolved" });
  }

  const { health, current_round, status } = rows[0] as {
    health: number;
    current_round: number;
    status: string;
  };

  // Record whether this round's result was checked, for anything that ranks
  // runs, and why not. The reason goes inside opponent_board, which only this
  // handler reads and only before the round resolves, so it needs no new column.
  if (hasFightColumns) {
    const versions = unverified && isClientReason(unverified)
      ? { client_rules: cleanRulesVersion(rules_version), server_rules: serverRulesVersion() }
      : {};
    const note = unverified ? { unverified: { reason: unverified, ...versions } } : {};
    await sql`
      UPDATE bball_board_states
      SET result_verified = ${verified},
          opponent_board = COALESCE(opponent_board, '{}'::jsonb) || ${JSON.stringify(note)}::jsonb
      WHERE run_id = ${run_id} AND round_number = ${round_number}
    `.catch((err: unknown) => {
      if (!isMissingColumn(err)) throw err;
    });
  }

  res.status(200).json({
    health,
    current_round,
    status,
    verified,
    result: official.result,
    ...(verified ? { margin: official.margin, overtime: official.overtime } : {}),
  });
}
