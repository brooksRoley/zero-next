import type { NextApiRequest, NextApiResponse } from "next";
import { sql } from "src/lib/db";
import { applyBballCors } from "src/lib/bballCors";
import { matchLimiter, overLimit } from "src/lib/bballLimits";
import { loadRoster } from "src/lib/bball/roster";
import { sanitizeBoard } from "src/lib/bball/validateBoard";
import { randomInt } from "crypto";
import { serverRulesVersion } from "src/lib/bball/hardwood/rulesVersion";
import { isMissingColumn } from "src/lib/bball/pgErrors";
import { unverifiedPolicy } from "src/lib/bball/hardwood/unverifiedPolicy";

const BOT_BOARD = {
  is_bot: true,
  team_name: "Rookie AI",
  units: [
    { id: "bot_1", name: "Bench Warmer", cost: 1, x: 2, y: 3, stats: { shooting: 40, defense: 40, speed: 40 } },
  ],
};

/** A random board other runs submitted for this round. */
async function fetchGhosts(round_number: number, run_id: string) {
  if (unverifiedPolicy() !== "off") {
    try {
      // Leave out runs with a round that resolved unverified. NULL (not
      // resolved yet, or from before verification) is not held against a run.
      return await sql`
        SELECT board_data FROM bball_board_states b
        WHERE round_number = ${round_number} AND run_id != ${run_id}
          AND NOT EXISTS (
            SELECT 1 FROM bball_board_states u
            WHERE u.run_id = b.run_id AND u.result_verified = FALSE
          )
        ORDER BY RANDOM() LIMIT 1
      `;
    } catch (err) {
      // Before setup adds result_verified there is nothing to filter on.
      if (!isMissingColumn(err)) throw err;
    }
  }
  return sql`
    SELECT board_data FROM bball_board_states
    WHERE round_number = ${round_number} AND run_id != ${run_id}
    ORDER BY RANDOM() LIMIT 1
  `;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (applyBballCors(req, res)) return;
  if (req.method !== "POST") return res.status(405).end();
  if (overLimit(matchLimiter, req, res)) return;

  const { run_id, round_number, board_data } = (req.body ?? {}) as {
    run_id?: unknown;
    round_number?: unknown;
    board_data?: unknown;
  };
  if (typeof run_id !== "string" || !Number.isInteger(round_number) || !board_data) {
    return res.status(400).json({ error: "run_id, round_number, and board_data required" });
  }

  // Boards can only be filed against a live run, at its actual round —
  // otherwise anyone could seed arbitrary rounds of the ghost pool.
  const runs = await sql`
    SELECT current_round, status FROM bball_runs WHERE id = ${run_id}
  `;
  if (!runs.length) return res.status(404).json({ error: "Run not found" });
  const run = runs[0] as { current_round: number; status: string };
  if (run.status !== "active") return res.status(409).json({ error: "Run is not active" });
  if (run.current_round !== round_number) {
    return res.status(409).json({ error: `round_number ${round_number} does not match the run's current round ${run.current_round}` });
  }

  const check = sanitizeBoard(board_data, round_number as number, await loadRoster());
  if (!check.ok) return res.status(400).json({ error: check.error });

  // Fetch a random opponent from the same round (excluding this run)
  const rows = await fetchGhosts(round_number as number, run_id);
  const opponent_board = rows.length > 0 ? rows[0].board_data : BOT_BOARD;

  // The server issues the fight's seed and remembers which ghost it served,
  // so /match/resolve can re-run the exact round instead of trusting the
  // client's result. 1..2^32-1: 0 means "unpredictable" to the engine.
  const seed = randomInt(1, 2 ** 32);
  const boardJson = JSON.stringify(check.board);
  const opponentJson = JSON.stringify(opponent_board);

  // Upsert: re-locking the same round replaces the board (and the matchup)
  // instead of stacking duplicate rows (unique index created in /api/bball/setup).
  let verifiable = true;
  try {
    await sql`
      INSERT INTO bball_board_states (run_id, round_number, board_data, opponent_board, fight_seed)
      VALUES (${run_id}, ${round_number}, ${boardJson}, ${opponentJson}, ${seed})
      ON CONFLICT (run_id, round_number)
      DO UPDATE SET board_data = EXCLUDED.board_data,
                    opponent_board = EXCLUDED.opponent_board,
                    fight_seed = EXCLUDED.fight_seed
    `;
  } catch (err) {
    // Before setup adds the fight columns: store the board as before. The
    // round can't be verified, so don't hand out a seed that means nothing.
    if (!isMissingColumn(err)) throw err;
    verifiable = false;
    await sql`
      INSERT INTO bball_board_states (run_id, round_number, board_data)
      VALUES (${run_id}, ${round_number}, ${boardJson})
      ON CONFLICT (run_id, round_number)
      DO UPDATE SET board_data = EXCLUDED.board_data
    `;
  }

  res.status(200).json(
    verifiable
      ? { opponent_board, seed, rules_version: serverRulesVersion() }
      : { opponent_board }
  );
}
