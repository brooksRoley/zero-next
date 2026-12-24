import type { NextApiRequest, NextApiResponse } from "next";
import { sql } from "src/lib/db";
import { getOddsForEvent } from "src/lib/nba/db/readers";
import { sendApiError } from "src/lib/apiError";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const eventId = req.query.eventId as string;
  try {
    const odds = await getOddsForEvent(sql, eventId);
    res.status(200).json({ data: odds, _meta: { endpoint: "odds", eventId } });
  } catch (e: unknown) {
    sendApiError(res, 503, e, "nba/odds/[eventId]");
  }
}
