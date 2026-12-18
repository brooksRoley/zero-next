// Rules version for Hardwood Autochess fights: a content hash of the engine
// build and the rule files that turn two boards into a fight. The client bakes
// its version in at build time (BballTactics scripts/rulesVersion.mjs); the
// server re-runs a reported round only when its own version matches.
//
// Same recipe as BballTactics scripts/rulesVersion.mjs: change both together.
import { createHash } from "crypto";
import fs from "fs";
import path from "path";

/** [name, path from the repo root], in hashing order. */
export const RULE_FILES: Array<[string, string]> = [
  ["engine.wasm", "public/hardwood/engine.wasm"],
  ["fightSetup.js", "vendor/hardwood-rules/fightSetup.js"],
  ["tactics.js", "vendor/hardwood-rules/tactics.js"],
  ["schemes.json", "vendor/hardwood-rules/schemes.json"],
  ["roundRef.js", "vendor/hardwood-rules/roundRef.js"],
  ["roundClock.js", "vendor/hardwood-rules/roundClock.js"],
];

const sha256 = (buf: Buffer | string) => createHash("sha256").update(buf).digest("hex");

export function rulesVersionOf(read: (name: string) => Buffer): string {
  const h = createHash("sha256");
  for (const [name] of RULE_FILES) h.update(`${name}\0${sha256(read(name))}\n`);
  return `hw1-${h.digest("hex").slice(0, 16)}`;
}

let cached: string | null = null;

/** This server's rules version (computed once per process). */
export function serverRulesVersion(root = process.cwd()): string {
  if (cached && root === process.cwd()) return cached;
  const paths = Object.fromEntries(RULE_FILES);
  const v = rulesVersionOf((name) => fs.readFileSync(path.join(root, paths[name])));
  if (root === process.cwd()) cached = v;
  return v;
}
