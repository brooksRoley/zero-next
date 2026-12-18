// What the server does with a Hardwood round it could not re-run.
//
// resolve.ts decides HP from its own re-run when it can. When it can't, the
// only result it has is the client's claim, and a modified client can force
// that by sending a wrong rules_version. An honest client from before a release
// (a cached tab, or the GitHub Pages build while it lags /hardwood) sends the
// same thing, and nothing in the request tells the two apart. So this is a
// choice about unverified rounds, not a cheat detector.
//
// BBALL_UNVERIFIED_POLICY:
//   off      (default) The claim stands, and the board stays in the ghost pool.
//   exclude  The claim still drives the player's own run, but a run with an
//            unverified round is no longer served to other players. Anything
//            that ranks runs should apply the same rule.
//   reject   A round the client made unverifiable is refused (409) and the run
//            stays at that round. An honest outdated client plays on offline.
//            Rounds the server failed to verify are still accepted.

export type UnverifiedPolicy = "off" | "exclude" | "reject";

export function unverifiedPolicy(raw = process.env.BBALL_UNVERIFIED_POLICY): UnverifiedPolicy {
  const value = (raw ?? "").trim().toLowerCase();
  if (value === "exclude" || value === "reject") return value;
  if (value !== "" && value !== "off") {
    console.error('BBALL_UNVERIFIED_POLICY must be "off", "exclude" or "reject"; using "off"');
  }
  return "off";
}

export type UnverifiedReason =
  // The server's side: never the player's fault, never refused.
  | "no_fight_columns" // /api/bball/setup has not added them yet
  | "no_matchup" // the board was stored before the server kept seeds
  | "replay_error"
  // The client's side: stale, or forged.
  | "no_rules_version" // a client from before verification
  | "rules_mismatch"
  | "bad_scheme"; // same rules, but a scheme those rules don't have

const CLIENT_REASONS: ReadonlySet<UnverifiedReason> = new Set<UnverifiedReason>([
  "no_rules_version",
  "rules_mismatch",
  "bad_scheme",
]);

/** True when what the client sent, not the server, made the round unverifiable. */
export const isClientReason = (reason: UnverifiedReason): boolean => CLIENT_REASONS.has(reason);

/** A client-sent rules version, safe to store and log: only the real format is kept. */
export function cleanRulesVersion(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  return typeof value === "string" && /^hw1-[0-9a-f]{16}$/.test(value) ? value : "malformed";
}
