import type { NextApiRequest, NextApiResponse } from "next";
import { createRateLimiter, type RateLimiter } from "src/lib/rate-limit";

/**
 * Abuse limits for the BballTactics write routes. They are open to any origin
 * (CORS `*`, no login), so each route gets its own per-IP budget and the one
 * client-supplied id that reaches the database is checked first.
 *
 * Budgets are generous for a real player: a run is at most 10 rounds, and a
 * round is one submit and one resolve.
 */
export const startLimiter = createRateLimiter(20, 10 * 60 * 1000);
export const matchLimiter = createRateLimiter(120, 10 * 60 * 1000);

const PLAYER_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

/** The client sends a UUID, or `p-<time>-<n>` when crypto.randomUUID is missing. */
export function isValidPlayerId(v: unknown): v is string {
  return typeof v === "string" && PLAYER_ID_RE.test(v);
}

/** Sends a 429 and returns true when this caller is over budget. */
export function overLimit(limiter: RateLimiter, req: NextApiRequest, res: NextApiResponse): boolean {
  if (!limiter.isRateLimited(limiter.getClientIp(req))) return false;
  res.status(429).json({ error: "Too many requests. Try again in a few minutes." });
  return true;
}
