/**
 * BBALL_UNVERIFIED_POLICY: what happens to a round the server can't re-run.
 *
 * The real engine and rules run here; only the database is mocked. Every
 * unverified case is checked in every mode, so that a mode which refuses a
 * forged result can't start refusing a round the server itself failed to check.
 */
import fs from "fs";
import path from "path";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  cleanRulesVersion, isClientReason, unverifiedPolicy, type UnverifiedReason,
} from "src/lib/bball/hardwood/unverifiedPolicy";
import { serverRulesVersion } from "src/lib/bball/hardwood/rulesVersion";
import { replayRound } from "src/lib/bball/hardwood/replay";
import { sanitizeBoard } from "src/lib/bball/validateBoard";
import { lossDamage } from "src/lib/bballDamage";
import type { RosterPlayer } from "src/lib/bball/roster";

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

const roster = JSON.parse(
  fs.readFileSync(path.join(process.cwd(), "public", "engine_roster.json"), "utf8")
) as RosterPlayer[];
const board = (names: string[], offense: string, coverage: string) => ({
  team_name: "Team", offense, coverage,
  units: names.map((name, i) => ({
    rosterId: roster.find((p) => p.name === name)!.id, star: 1, x: i * 2, y: 3,
  })),
});
const sanitized = (input: unknown) => {
  const r = sanitizeBoard(input, 3, roster);
  if (!r.ok) throw new Error(r.error);
  return r.board;
};
const home = board(["Steph Curry", "Rudy Gobert", "Jalen Brunson"], "spread_pnr", "drop");
const homeBoard = sanitized(home);
const opponentBoard = sanitized(board(["Nikola Jokic", "Derrick White", "Bam Adebayo"], "zoom", "switch"));
const SEED = 424242;
const ROW = { board_data: homeBoard, opponent_board: opponentBoard, fight_seed: String(SEED) };
const MISSING_COLUMN = { code: "42703" };
const OLD_RULES = "hw1-0123456789abcdef";

const setPolicy = (value: string | undefined) => vi.stubEnv("BBALL_UNVERIFIED_POLICY", value);

beforeEach(() => {
  mockSql.mockReset();
  sqlCalls.length = 0;
  setPolicy(undefined);
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("unverifiedPolicy", () => {
  it("is off unless it is set to a known mode", () => {
    expect(unverifiedPolicy()).toBe("off");
    for (const [raw, mode] of [["", "off"], ["off", "off"], ["exclude", "exclude"], [" Reject\n", "reject"]]) {
      setPolicy(raw);
      expect(unverifiedPolicy()).toBe(mode);
    }
    expect(console.error).not.toHaveBeenCalled();
  });

  it("a typo falls back to off and says so", () => {
    setPolicy("rejct");
    expect(unverifiedPolicy()).toBe("off");
    expect(console.error).toHaveBeenCalledOnce();
  });

  it("keeps only well-formed rules versions", () => {
    expect(cleanRulesVersion(undefined)).toBeNull();
    expect(cleanRulesVersion(serverRulesVersion())).toBe(serverRulesVersion());
    for (const bad of ["unbuilt", "x".repeat(5000), 7, {}]) expect(cleanRulesVersion(bad)).toBe("malformed");
  });
});

type Case = {
  label: string;
  reason: UnverifiedReason;
  body?: Record<string, unknown>;
  row?: Record<string, unknown>;
  beforeSetup?: boolean;
};
const CASES: Case[] = [
  { label: "the fight columns don't exist yet", reason: "no_fight_columns", beforeSetup: true },
  { label: "the row has no stored matchup", reason: "no_matchup", row: { ...ROW, opponent_board: null, fight_seed: null } },
  { label: "the re-run throws", reason: "replay_error", row: { ...ROW, opponent_board: { units: [null] } } },
  { label: "a client from before verification", reason: "no_rules_version", body: { rules_version: undefined } },
  { label: "another rules version (stale build, or forged)", reason: "rules_mismatch", body: { rules_version: OLD_RULES } },
  { label: "a scheme these rules don't have", reason: "bad_scheme", body: { coverage: "nope" } },
];

describe("resolve", () => {
  const resolve = async (body: Record<string, unknown>) => {
    const handler = (await import("src/pages/api/bball/match/resolve")).default;
    const res = createRes();
    await handler(createReq({
      run_id: "r1", round_number: 3, rules_version: serverRulesVersion(),
      offense: "spread_pnr", coverage: "drop", ...body,
    }), res);
    return res;
  };
  const stubRound = ({ row = ROW, beforeSetup }: Pick<Case, "row" | "beforeSetup"> = {}) => stubSql([
    ...(beforeSetup ? [{ match: "SELECT board_data, opponent_board", error: MISSING_COLUMN }] : []),
    { match: "FROM bball_board_states", rows: [row] },
    { match: "UPDATE bball_runs", rows: [{ health: 90, current_round: 4, status: "active" }] },
  ]);
  const runUpdate = () => sqlCalls.find((c) => c.text.includes("UPDATE bball_runs"));
  const mark = () => sqlCalls.find((c) => c.text.includes("UPDATE bball_board_states"));

  describe.each([undefined, "off", "exclude", "reject"])("policy %s", (policy) => {
    beforeEach(() => setPolicy(policy));

    it.each(CASES)("$label", async ({ reason, body, row, beforeSetup }) => {
      stubRound({ row, beforeSetup });
      const res = await resolve({ result: "loss", margin: 2, ...body });

      if (policy === "reject" && isClientReason(reason)) {
        expect(res._status).toBe(409);
        expect(res._json.reason).toBe(reason);
        // Not a loss and not a win: the run is left exactly as it was.
        expect(sqlCalls.some((c) => c.text.includes("UPDATE"))).toBe(false);
        return;
      }

      expect(res._status).toBe(200);
      expect(res._json).toEqual({ health: 90, current_round: 4, status: "active", verified: false, result: "loss" });
      expect(runUpdate()!.values[0]).toBe(lossDamage(2, undefined));
      if (beforeSetup) {
        expect(mark()).toBeUndefined();
        return;
      }
      expect(mark()!.values[0]).toBe(false);
      const note = JSON.parse(mark()!.values[1] as string);
      expect(note.unverified.reason).toBe(reason);
      if (reason === "rules_mismatch") {
        expect(note.unverified).toEqual({ reason, client_rules: OLD_RULES, server_rules: serverRulesVersion() });
      }
    });

    it("a verified round is unaffected: the re-run decides", async () => {
      const truth = await replayRound({
        homeBoard, opponentBoard, offense: "spread_pnr", coverage: "drop", roster, seed: SEED,
      });
      stubRound();
      const res = await resolve({ result: truth.result === "win" ? "loss" : "win" });
      expect(res._status).toBe(200);
      expect(res._json).toMatchObject({ verified: true, result: truth.result });
      expect(mark()!.values.slice(0, 2)).toEqual([true, "{}"]);
    });
  });

  it("reject: a forged win gains nothing, and the round can still be resolved honestly", async () => {
    setPolicy("reject");
    stubRound();
    expect((await resolve({ result: "win", rules_version: "hw1-ffffffffffffffff" }))._status).toBe(409);
    expect(runUpdate()).toBeUndefined();
    const retry = await resolve({ result: "win" });
    expect(retry._status).toBe(200);
    expect(retry._json.verified).toBe(true);
  });
});

describe("submit-and-fetch ghost pool", () => {
  const submit = async (routes: Route[]) => {
    stubSql([{ match: "FROM bball_runs", rows: [{ current_round: 3, status: "active" }] }, ...routes]);
    const handler = (await import("src/pages/api/bball/match/submit-and-fetch")).default;
    const res = createRes();
    await handler(createReq({ run_id: "r1", round_number: 3, board_data: home }), res);
    return res;
  };
  const ghostQueries = () => sqlCalls.filter((c) => c.text.includes("ORDER BY RANDOM()"));
  const GHOST = { match: "ORDER BY RANDOM()", rows: [{ board_data: opponentBoard }] };

  it.each([undefined, "off"])("policy %s: the pool is not filtered", async (policy) => {
    setPolicy(policy);
    const res = await submit([GHOST]);
    expect(res._json.opponent_board).toEqual(opponentBoard);
    expect(ghostQueries()).toHaveLength(1);
    expect(ghostQueries()[0].text).not.toContain("result_verified");
  });

  it.each(["exclude", "reject"])("policy %s: runs with an unverified round are left out", async (policy) => {
    setPolicy(policy);
    const res = await submit([GHOST]);
    expect(res._json.opponent_board).toEqual(opponentBoard);
    expect(ghostQueries()).toHaveLength(1);
    // Only FALSE counts: NULL is a round not resolved yet, or an old row.
    expect(ghostQueries()[0].text).toContain("u.result_verified = FALSE");
  });

  it.each(["exclude", "reject"])("policy %s before setup adds the columns: the unfiltered pool", async (policy) => {
    setPolicy(policy);
    const res = await submit([
      { match: "result_verified", error: MISSING_COLUMN },
      { match: "fight_seed", error: MISSING_COLUMN },
      GHOST,
    ]);
    expect(res._status).toBe(200);
    expect(res._json).toEqual({ opponent_board: opponentBoard });
  });

  it("exclude with nobody eligible: the bot, not an error", async () => {
    setPolicy("exclude");
    const res = await submit([]);
    expect(res._status).toBe(200);
    expect(res._json.opponent_board.is_bot).toBe(true);
  });

  it("a database error other than a missing column still surfaces", async () => {
    setPolicy("exclude");
    await expect(submit([{ match: "result_verified", error: { code: "57014" } }])).rejects.toEqual({ code: "57014" });
  });
});
