/**
 * Admin endpoint: run NBA database migrations.
 * GET /api/nba/admin/setup
 * Protected by x-admin-key header.
 */
import type { NextApiRequest, NextApiResponse } from "next";
import { sql } from "src/lib/db";
import { runMigrations } from "src/lib/nba/db/migrate";
import { isValidAdminKey } from "src/lib/adminAuth";
import { sendApiError } from "src/lib/apiError";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (!isValidAdminKey(req)) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  try {
    const tables = await runMigrations(sql);
    res.status(200).json({ ok: true, tables });
  } catch (e: unknown) {
    sendApiError(res, 500, e, "nba/admin/setup");
  }
}
