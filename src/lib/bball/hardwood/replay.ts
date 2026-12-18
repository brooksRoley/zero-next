// Server-side re-run of a Hardwood Autochess round.
//
// A round is a pure function of (rules version, seed, both boards, the two
// scheme calls): the client and this server build it with the same vendored
// fightSetup.js and run it on the same engine.wasm (public/hardwood/), so the
// server's result is the result. resolve.ts uses it to decide HP instead of
// trusting the client's "win".
import fs from "fs";
import path from "path";
import { createRequire } from "module";
import type { RosterPlayer } from "src/lib/bball/roster";
import type { SanitizedBoard } from "src/lib/bball/validateBoard";
// Vendored byte-for-byte from BballTactics (see vendor/hardwood-rules/README.md).
// Kept outside src/: they are another repo's build inputs, like public/hardwood/,
// so they are not edited, linted or ts-checked here.
import { buildFight, loadFight, playFight } from "../../../../vendor/hardwood-rules/fightSetup.js";
import { schemes } from "../../../../vendor/hardwood-rules/tactics.js";

export type ReplayResult = {
  result: "win" | "loss";
  homeScore: number;
  awayScore: number;
  overtime: boolean;
  ticks: number;
};

type EngineModule = { GameManager: new () => EngineGameManager };
type EngineGameManager = {
  delete(): void;
  [method: string]: (...args: never[]) => unknown;
};

let enginePromise: Promise<EngineModule> | null = null;

/** The vendored Emscripten engine, loaded once per process. */
export function loadEngine(root = process.cwd()): Promise<EngineModule> {
  if (enginePromise) return enginePromise;
  const dir = path.join(root, "public", "hardwood");
  // engine.js is a classic-script Emscripten factory (`var Module = ...`). Its
  // Node branch calls require() and reads __dirname, so hand it both.
  const code = fs.readFileSync(path.join(dir, "engine.js"), "utf8");
  const factory = new Function("require", "__dirname", `${code}; return Module;`)(
    createRequire(path.join(root, "package.json")),
    dir
  ) as (opts: object) => Promise<EngineModule>;
  // The engine logs every spawn; keep that out of the server logs.
  enginePromise = factory({
    locateFile: (file: string) => path.join(dir, file),
    print: () => {},
    printErr: () => {},
  });
  enginePromise.catch(() => { enginePromise = null; });
  return enginePromise;
}

export const OFFENSE_IDS = new Set<string>(schemes.offenses.map((o: { id: string }) => o.id));
export const COVERAGE_IDS = new Set<string>(schemes.coverages.map((c: { id: string }) => c.id));

/**
 * Re-run one round.
 * @param homeBoard     the board this run submitted (sanitized, as stored)
 * @param opponentBoard the ghost board the server served for this round
 */
export async function replayRound({
  homeBoard,
  opponentBoard,
  offense,
  coverage,
  roster,
  seed,
}: {
  homeBoard: SanitizedBoard;
  opponentBoard: object;
  offense: string;
  coverage: string;
  roster: RosterPlayer[];
  seed: number;
}): Promise<ReplayResult> {
  const engine = await loadEngine();
  // The client's lineup units, rebuilt from the stored board: same order,
  // same stats, grid spots as courtX/courtY.
  const homeUnits = homeBoard.units.map((u) => ({
    rosterId: u.rosterId,
    name: u.name,
    team: u.team,
    courtX: u.x,
    courtY: u.y,
    stats: { ...u.stats },
  }));
  const fight = buildFight({
    homeUnits,
    opponentBoard,
    myOffense: offense,
    myCoverage: coverage,
    roster,
    seed,
  });
  // A fresh engine per fight: a reused one carries state between rounds.
  const gm = new engine.GameManager();
  try {
    loadFight(gm, fight);
    return playFight(gm) as ReplayResult;
  } finally {
    gm.delete();
  }
}
