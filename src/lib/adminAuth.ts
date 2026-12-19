import type { NextApiRequest } from "next";
import { safeEqual } from "src/lib/safeEqual";

// Shared admin/cron auth checks for NBA admin endpoints. Both require the
// server-side secret to be a non-empty string — if ADMIN_KEY or CRON_SECRET
// is unset, a request presenting no header would otherwise compare
// `undefined === undefined` and be treated as authorized. Always deny when
// the secret itself isn't configured.

// For endpoints that accept either Vercel Cron (CRON_SECRET) or a manual
// x-admin-key call: ingest, simulate, settle.
export function isAuthorizedAdminRequest(req: NextApiRequest): boolean {
  const cronSecret = process.env.CRON_SECRET;
  const isVercelCron = !!cronSecret && safeEqual(req.headers.authorization, `Bearer ${cronSecret}`);

  return isVercelCron || isValidAdminKey(req);
}

// For endpoints that accept only a manual x-admin-key call, such as setup.
export function isValidAdminKey(req: NextApiRequest): boolean {
  const adminKey = process.env.ADMIN_KEY;
  return !!adminKey && safeEqual(req.headers["x-admin-key"], adminKey);
}

// Read-only key for GET /api/admin/analytics only (header x-analytics-key).
// It exists so a scheduled agent can read the visitor scorecard without
// holding ADMIN_KEY, which also runs migrations, ingests and paid-API
// simulations. No other route may accept it; analyticsReadKey.test.ts
// fails if one does.
export function isValidAnalyticsReadKey(req: NextApiRequest): boolean {
  const readKey = process.env.ANALYTICS_READ_KEY;
  return !!readKey && safeEqual(req.headers["x-analytics-key"], readKey);
}
