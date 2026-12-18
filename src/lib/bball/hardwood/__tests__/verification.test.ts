/**
 * Server-side verification of Hardwood Autochess rounds.
 *
 * The real vendored engine (public/hardwood/engine.wasm) and fight rules
 * (vendor/hardwood-rules/) run here; only the database is mocked.
 * Covers: the rules version matches the client bundle, a re-run is exact and
 * matches the client's own fight, submit-and-fetch issues and stores the
 * matchup, and resolve lets the re-run (not the report) decide HP.
 */
import fs from "fs";
import path from "path";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { serverRulesVersion, rulesVersionOf, RULE_FILES } from "src/lib/bball/hardwood/rulesVersion";
import { replayRound, loadEngine } from "src/lib/bball/hardwood/replay";
import { sanitizeBoard } from "src/lib/bball/validateBoard";
import type { RosterPlayer } from "src/lib/bball/roster";
import { buildFight, loadFight, playFight } from "../../../../../vendor/hardwood-rules/fightSetup.js";
import { lossDamage } from "src/lib/bballDamage";

const mockSql = vi.fn();
vi.mock("src/lib/db", () => ({
  sql: (...args: unknown[]) => mockSql(...args),
}));

type SqlCall = { text: string; values: unknown[] };
const sqlCalls: SqlCall[] = [];
type Route = { match: string; rows?: unknown[]; error?: { code: string } };

function stubSql(routes: Route[]) {
  mockSql.mockImplementation((strings: TemplateStringsArray, ...values: unknown[]) => {
    const text = strings.join(" ? ").replace(/\s+/g, " ");
    sqlCalls.push({ text, values });
    const route = routes.find((r) => text.includes(r.match));
    if (route?.error) return Promise.reject(route.error);
    return Promise.resolve(route?.rows ?? []);
  });
}

const createReq = (body: unknown): any => ({ method: "POST", body, headers: {} });
function createRes(): any {
  const res: any = { _status: 200, _json: null };
  res.status = (code: number) => { res._status = code; return res; };
  res.json = (data: unknown) => { res._json = data; return res; };
  res.end = () => res;
  res.setHeader = () => res;
  return res;
}

const ROOT = process.cwd();
const roster = JSON.parse(fs.readFileSync(path.join(ROOT, "public", "engine_roster.json"), "utf8")) as RosterPlayer[];
const byName = (name: string) => roster.find((p) => p.name === name)!;

// A home board as the client submits it, and as the server stores it.
const homeSubmission = {
  team_name: "You",
  offense: "spread_pnr",
  coverage: "drop",
  units: ["Steph Curry", "Rudy Gobert", "Jalen Brunson"].map((name, i) => ({
    rosterId: byName(name).id, star: 1, x: [0, 2, 4][i], y: [3, 4, 3][i],
  })),
};
const stored = (() => {
  const r = sanitizeBoard(homeSubmission, 3, roster);
  if (!r.ok) throw new Error(r.error);
  return r.board;
})();
const opponentBoard = (() => {
  const r = sanitizeBoard({
    team_name: "Rival", offense: "zoom", coverage: "switch",
    units: ["Nikola Jokic", "Derrick White", "Bam Adebayo"].map((name, i) => ({
      rosterId: byName(name).id, star: 1, x: [2, 1, 3][i], y: [1, 2, 2][i],
    })),
  }, 3, roster);
  if (!r.ok) throw new Error(r.error);
  return r.board;
})();
const SEED = 424242;

beforeEach(() => {
  mockSql.mockReset();
  sqlCalls.length = 0;
});

describe("rules version", () => {
  it("is the version baked into the vendored client bundle", () => {
    const assets = path.join(ROOT, "public", "hardwood", "assets");
    const baked = fs.readdirSync(assets)
      .filter((f) => /^index-.*\.js$/.test(f))
      .map((f) => fs.readFileSync(path.join(assets, f), "utf8").match(/hw1-[0-9a-f]{16}/)?.[0])
      .find(Boolean);
    // If this fails, public/hardwood/ and vendor/hardwood-rules/ were
    // vendored from different BballTactics builds: no round can be verified.
    expect(serverRulesVersion()).toBe(baked);
  });

  it("changes when any rule file changes", () => {
    const paths = Object.fromEntries(RULE_FILES);
    const read = (n: string) => fs.readFileSync(path.join(ROOT, paths[n]));
    const base = rulesVersionOf(read);
    for (const [name] of RULE_FILES) {
      const touched = rulesVersionOf((n) => (n === name ? Buffer.concat([read(n), Buffer.from(" ")]) : read(n)));
      expect(touched, name).not.toBe(base);
    }
  });
});

describe("replayRound", () => {
  const spec = { homeBoard: stored, opponentBoard, offense: "spread_pnr", coverage: "drop", roster, seed: SEED };

  it("is exact: the same round replays the same", async () => {
    const a = await replayRound(spec);
    const b = await replayRound(spec);
    expect(a).toEqual(b);
    expect(a.ticks).toBeGreaterThanOrEqual(3000);
  });

  it("matches the fight the client plays from its own lineup", async () => {
    // What App.vue holds: lineup units made from the roster, with uids and
    // courtX/courtY, plus the opponent board exactly as served.
    const lineup = homeSubmission.units.map((u, i) => {
      const p = roster.find((r) => r.id === u.rosterId)!;
      return { uid: 100 + i, id: 100 + i, rosterId: p.id, name: p.name, team: p.team, cost: p.cost, star: 1,
        stats: { ...p.stats }, courtX: u.x, courtY: u.y };
    });
    const engine = await loadEngine();
    const gm = new engine.GameManager();
    loadFight(gm, buildFight({ homeUnits: lineup, opponentBoard: JSON.parse(JSON.stringify(opponentBoard)),
      myOffense: "spread_pnr", myCoverage: "drop", roster, seed: SEED }));
    const client = playFight(gm);
    gm.delete();
    expect(await replayRound(spec)).toEqual(client);
  });

  it("depends on the seed and on the scheme calls", async () => {
    const seeds = new Set(await Promise.all([1, 2, 3, 4, 5].map(async (seed) =>
      JSON.stringify(await replayRound({ ...spec, seed })))));
    expect(seeds.size).toBeGreaterThanOrEqual(3);
  });
});

describe("submit-and-fetch issues and stores the matchup", () => {
  const ACTIVE = [{ current_round: 3, status: "active" }];
  const handler = async () => (await import("src/pages/api/bball/match/submit-and-fetch")).default;

  it("returns a seed and the rules version, and stores the served ghost + seed", async () => {
    stubSql([
      { match: "FROM bball_runs", rows: ACTIVE },
      { match: "SELECT board_data", rows: [{ board_data: opponentBoard }] },
    ]);
    const res = createRes();
    await (await handler())(createReq({ run_id: "r1", round_number: 3, board_data: homeSubmission }), res);
    expect(res._status).toBe(200);
    expect(res._json.opponent_board).toEqual(opponentBoard);
    expect(Number.isInteger(res._json.seed) && res._json.seed >= 1 && res._json.seed <= 0xffffffff).toBe(true);
    expect(res._json.rules_version).toBe(serverRulesVersion());

    const insert = sqlCalls.find((c) => c.text.includes("INSERT INTO bball_board_states"))!;
    expect(insert.text).toContain("opponent_board");
    expect(insert.values).toContain(res._json.seed);
    expect(insert.values).toContain(JSON.stringify(opponentBoard));
  });

  it("before setup adds the columns: stores the board the old way and sends no seed", async () => {
    stubSql([
      { match: "FROM bball_runs", rows: ACTIVE },
      { match: "SELECT board_data", rows: [{ board_data: opponentBoard }] },
      { match: "fight_seed", error: { code: "42703" } },
    ]);
    const res = createRes();
    await (await handler())(createReq({ run_id: "r1", round_number: 3, board_data: homeSubmission }), res);
    expect(res._status).toBe(200);
    expect(res._json).toEqual({ opponent_board: opponentBoard });
    const inserts = sqlCalls.filter((c) => c.text.includes("INSERT INTO bball_board_states"));
    expect(inserts).toHaveLength(2);
    expect(inserts[1].text).not.toContain("fight_seed");
  });
});

describe("resolve lets the re-run decide", () => {
  const handler = async () => (await import("src/pages/api/bball/match/resolve")).default;
  const row = { board_data: stored, opponent_board: opponentBoard, fight_seed: String(SEED) }; // BIGINT arrives as a string
  const report = (overrides: Record<string, unknown> = {}) => ({
    run_id: "r1", round_number: 3, rules_version: serverRulesVersion(), offense: "spread_pnr", coverage: "drop",
    ...overrides,
  });
  const stubRound = (boardRow: Record<string, unknown> | null = row) => stubSql([
    { match: "FROM bball_board_states", rows: boardRow ? [boardRow] : [] },
    { match: "UPDATE bball_runs", rows: [{ health: 90, current_round: 4, status: "active" }] },
  ]);
  const damageOf = () => sqlCalls.find((c) => c.text.includes("UPDATE bball_runs"))!.values[0];

  it("a forged result is overruled: the re-run's result and margin set the damage", async () => {
    const truth = await replayRound({ homeBoard: stored, opponentBoard, offense: "spread_pnr", coverage: "drop", roster, seed: SEED });
    const forged = truth.result === "win" ? "loss" : "win";
    stubRound();
    const res = createRes();
    await (await handler())(createReq(report({ result: forged, margin: 1 })), res);
    expect(res._status).toBe(200);
    expect(res._json.verified).toBe(true);
    expect(res._json.result).toBe(truth.result);
    expect(damageOf()).toBe(truth.result === "loss" ? lossDamage(truth.awayScore - truth.homeScore, truth.overtime) : 0);
    const mark = sqlCalls.find((c) => c.text.includes("result_verified"))!;
    expect(mark.values[0]).toBe(true);
  });

  it("an honest report is confirmed", async () => {
    const truth = await replayRound({ homeBoard: stored, opponentBoard, offense: "spread_pnr", coverage: "drop", roster, seed: SEED });
    stubRound();
    const res = createRes();
    await (await handler())(createReq(report({ result: truth.result, margin: truth.awayScore - truth.homeScore })), res);
    expect(res._json).toMatchObject({ verified: true, result: truth.result });
  });

  it.each([
    ["a different rules version", { rules_version: "hw1-0000000000000000" }],
    ["no rules version (older client)", { rules_version: undefined }],
    ["an unknown scheme id", { coverage: "nope" }],
  ])("%s: the report stands, flagged unverified", async (_label, overrides) => {
    stubRound();
    const res = createRes();
    await (await handler())(createReq(report({ result: "loss", margin: 1, ...overrides })), res);
    expect(res._json).toMatchObject({ verified: false, result: "loss" });
    expect(damageOf()).toBe(lossDamage(1, undefined));
    const mark = sqlCalls.find((c) => c.text.includes("result_verified"))!;
    expect(mark.values[0]).toBe(false);
  });

  it("a row without a stored matchup (submitted before this deploy) is unverified", async () => {
    stubRound({ board_data: stored, opponent_board: null, fight_seed: null });
    const res = createRes();
    await (await handler())(createReq(report({ result: "win" })), res);
    expect(res._json).toMatchObject({ verified: false, result: "win" });
  });

  it("before setup adds the columns: falls back to the old check and skips the mark", async () => {
    stubSql([
      { match: "SELECT board_data, opponent_board", error: { code: "42703" } },
      { match: "SELECT id FROM bball_board_states", rows: [{ id: 1 }] },
      { match: "UPDATE bball_runs", rows: [{ health: 100, current_round: 4, status: "active" }] },
    ]);
    const res = createRes();
    await (await handler())(createReq(report({ result: "win" })), res);
    expect(res._status).toBe(200);
    expect(res._json).toMatchObject({ verified: false, result: "win" });
    expect(sqlCalls.some((c) => c.text.includes("result_verified"))).toBe(false);
  });
});
