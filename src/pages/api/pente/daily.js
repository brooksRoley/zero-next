// @ts-check
import { supabase } from 'src/lib/supabase'
import { createRateLimiter } from 'src/lib/rate-limit'
import { normalizeUuid } from 'src/lib/playerId'
import { sanitizeDailyChallenge } from 'src/lib/playerFields'

// One read at page load and one write per completed puzzle; this only stops scripts.
const readLimiter = createRateLimiter(240, 60 * 60 * 1000)
const writeLimiter = createRateLimiter(120, 60 * 60 * 1000)

/**
 * Daily Challenge streak persistence, stored on the players table.
 *
 *   GET  /api/pente/daily?id=<uuid>   → { daily, supported }
 *   POST /api/pente/daily             → { daily, supported }
 *        body: { id, daily: { streak, bestStreak, lastCompletedDate, ... } }
 *
 * Migration: supabase/migrations/0003_players_daily_challenge.sql
 * (run manually in the Supabase SQL editor — see supabase/migrations/README.md
 * for the applied-status checklist).
 *
 * Until that column exists this route reports { supported: false } instead of
 * 500-ing, so the client falls back to localStorage and the rest of the player
 * sync (which never touches this column) is unaffected.
 */

// PostgREST raises 42703 ("column ... does not exist") / PGRST204 when the
// migration hasn't been applied. Treat those as "feature not provisioned yet".
/** @param {{ code?: string, message?: string } | null} error */
function isMissingColumn(error) {
  if (!error) return false
  if (error.code === '42703' || error.code === 'PGRST204') return true
  return /daily_challenge/.test(error.message || '') && /column|schema/i.test(error.message || '')
}

/**
 * @param {import('next').NextApiRequest} req
 * @param {import('next').NextApiResponse} res
 */
export default async function handler(req, res) {
  if (!supabase) return res.status(503).json({ error: 'Database not configured' })

  const limiter = req.method === 'POST' ? writeLimiter : readLimiter
  if (limiter.isRateLimited(limiter.getClientIp(req))) {
    return res.status(429).json({ error: 'Too many requests. Please try again later.' })
  }

  if (req.method === 'GET') {
    const id = normalizeUuid(req.query.id)
    if (!id) return res.status(400).json({ error: 'id must be a UUID' })

    const { data, error } = await supabase
      .from('players')
      .select('daily_challenge')
      .eq('id', id)
      .single()

    if (error) {
      if (error.code === 'PGRST116') return res.status(404).json({ error: 'Player not found' })
      if (isMissingColumn(error)) return res.status(200).json({ daily: null, supported: false })
      console.error('pente daily read failed', error)
      return res.status(500).json({ error: 'Could not load daily challenge' })
    }
    return res.status(200).json({ daily: data?.daily_challenge ?? null, supported: true })
  }

  if (req.method === 'POST') {
    const { id: rawId, daily: rawDaily } = req.body || {}
    const id = normalizeUuid(rawId)
    if (!id) return res.status(400).json({ error: 'id must be a UUID' })
    const daily = sanitizeDailyChallenge(rawDaily)
    if (!daily) return res.status(400).json({ error: 'daily object is required' })

    const { data, error } = await supabase
      .from('players')
      .upsert(
        { id, daily_challenge: daily, last_seen: new Date().toISOString() },
        { onConflict: 'id' }
      )
      .select('daily_challenge')
      .single()

    if (error) {
      if (isMissingColumn(error)) return res.status(200).json({ daily, supported: false })
      console.error('pente daily write failed', error)
      return res.status(500).json({ error: 'Could not save daily challenge' })
    }
    return res.status(200).json({ daily: data?.daily_challenge ?? daily, supported: true })
  }

  return res.status(405).json({ error: 'Method not allowed' })
}
