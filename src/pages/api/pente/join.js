// @ts-check
import { supabase } from 'src/lib/supabase'
import { createRateLimiter } from 'src/lib/rate-limit'
import { normalizeUuid } from 'src/lib/playerId'
import { sanitizePlayerFields, PENTE_PLAYER_FIELDS } from 'src/lib/playerFields'

const limiter = createRateLimiter(120, 60 * 60 * 1000)

/**
 * @param {import('next').NextApiRequest} req
 * @param {import('next').NextApiResponse} res
 */
export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })
  if (!supabase) return res.status(503).json({ error: 'Multiplayer not configured' })

  if (limiter.isRateLimited(limiter.getClientIp(req))) {
    return res.status(429).json({ error: 'Too many requests. Please try again later.' })
  }

  const body = req.body || {}
  const playerId = normalizeUuid(body.playerId)
  const gameId = typeof body.gameId === 'string' ? body.gameId : null
  if (!gameId || !playerId) return res.status(400).json({ error: 'gameId and playerId are required' })
  // Same plain-text, 40-character rule as every other display name.
  const playerName = sanitizePlayerFields({ name: body.playerName }, PENTE_PLAYER_FIELDS).name

  // Fetch game
  const { data: game, error: fetchErr } = await supabase
    .from('games')
    .select('*')
    .eq('id', gameId)
    .single()

  if (fetchErr || !game) return res.status(404).json({ error: 'Game not found' })
  if (game.status !== 'waiting') return res.status(400).json({ error: 'Game is not waiting for players' })
  if (game.player_black_id === playerId) return res.status(400).json({ error: 'Cannot join your own game' })

  const { data, error } = await supabase
    .from('games')
    .update({
      player_white_id: playerId,
      player_white: playerName || 'White',
      status: 'in_progress',
      updated_at: new Date().toISOString(),
    })
    .eq('id', gameId)
    .eq('status', 'waiting') // two joiners race: only the first update still matches
    .select()
    .single()

  // PGRST116: no row matched, so someone else joined between the read and this write.
  if (error?.code === 'PGRST116') return res.status(409).json({ error: 'Game is not waiting for players' })
  if (error) {
    console.error('pente join failed', error)
    return res.status(500).json({ error: 'Could not join game' })
  }
  return res.status(200).json({ game: data })
}
