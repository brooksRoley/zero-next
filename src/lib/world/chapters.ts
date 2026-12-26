import { INTERNAL_ROUTE_KEYS, ROUTES, type RouteKey } from 'src/lib/routes'

// Each part of the site is a chapter with its own small palette
// (docs/isometric-world.md). Light to medium, desaturated, never dark:
// dark values are for text only.

export type ChapterId = 'home' | 'resume' | 'games' | 'tools' | 'posts'

export type Chapter = {
  id: ChapterId
  name: string
  /** The sky, top to bottom. Also the ground page text sits on. */
  sky: [string, string]
  /** A box's faces: lit top, then the two shaded sides (the baked occlusion). */
  top: string
  left: string
  right: string
  /** Text: headings, body, supporting, and links. */
  ink: string
  body: string
  muted: string
  accent: string
}

// globals.css carries the same values as --sky-* and --world-*; chapters.test.ts
// holds the two copies together. Every text colour clears AA on every surface
// here, the darkest shaded face included, because the world scrolls under text.
export const CHAPTERS: Record<ChapterId, Chapter> = {
  home: { id: 'home', name: 'Home', sky: ['#F7E3C4', '#F0C8B4'], top: '#FCF0DC', left: '#EAC8AC', right: '#E0B8A2', ink: '#33231F', body: '#47332D', muted: '#53392F', accent: '#6F321F' },
  resume: { id: 'resume', name: 'Resume', sky: ['#D9E7E5', '#B7CAD0'], top: '#EDF4F1', left: '#B5CDCD', right: '#A6BEC4', ink: '#182B30', body: '#263D43', muted: '#2F464D', accent: '#174850' },
  games: { id: 'games', name: 'Games', sky: ['#E5DCEC', '#E3C5CE'], top: '#F5EFF7', left: '#D2C4DF', right: '#C7B5D0', ink: '#2C2135', body: '#40324B', muted: '#493A54', accent: '#5F2C50' },
  tools: { id: 'tools', name: 'Tools', sky: ['#DDE6D3', '#E8DABF'], top: '#F4F4E6', left: '#C3D1B9', right: '#B3C4AB', ink: '#222D21', body: '#344232', muted: '#3C4938', accent: '#334A27' },
  posts: { id: 'posts', name: 'Writing', sky: ['#F4E9C8', '#C6C7E2'], top: '#FBF5E0', left: '#CAC8E2', right: '#BBB9D8', ink: '#24243F', body: '#363653', muted: '#3F3F5C', accent: '#3E3978' },
}

/**
 * The light over the world: how much of the chapter's ink the overlay adds at its
 * darkest corner, and the vignette on top of that. The contrast tests add both.
 */
export const SHADE = { overlay: 0.035, vignette: 0.03 }

/** Which chapter each page belongs to: what it is, not which folder it lives in. */
export const CHAPTER_OF: Partial<Record<RouteKey, ChapterId>> = {
  home: 'home',
  resume: 'resume', consulting: 'resume', intake: 'resume',
  basketball: 'games', theater: 'games', pente: 'games', pentePuzzles: 'games', go: 'games', goLearn: 'games', goPuzzles: 'games',
  passAndCut: 'games', readAndReact: 'games', hardwood: 'games', moments: 'games', cloudfall: 'games', barrel: 'games',
  shootaround: 'games', tend: 'games', tendWatershed: 'games', tendJournal: 'games', nanuPikaTd: 'games',
  nba: 'tools', tradeMachine: 'tools', rigReport: 'tools', nbaAccuracy: 'tools', chat: 'tools', modelArena: 'tools',
  basketballPlatform: 'posts', basketballTactics: 'posts', guestbook: 'posts', luminousFlow: 'posts',
}

/** page: light, the world shows through. stage: dark interior framed by the world. plain: no world. */
export type Surface = 'page' | 'stage' | 'plain'

const PAGE_KEYS: RouteKey[] = [
  'home', 'resume', 'consulting', 'intake', 'basketball', 'theater', 'basketballPlatform', 'basketballTactics',
]

/** The registry key for a path. Nested pages (`/posts/go/puzzles/12`) belong to their nearest parent. */
export function keyForPath(path: string): RouteKey | null {
  const clean = path.split('?')[0].split('#')[0].replace(/\/$/, '') || '/'
  let best: RouteKey | null = null
  for (const key of INTERNAL_ROUTE_KEYS) {
    const { href } = ROUTES[key]
    if (clean === href) return key
    if (href !== '/' && clean.startsWith(`${href}/`) && (!best || href.length > ROUTES[best].href.length)) best = key
  }
  return best
}

export function surfaceFor(path: string): Surface {
  if (path === '/404') return 'page'
  const key = keyForPath(path)
  if (!key) return 'plain'
  return PAGE_KEYS.includes(key) ? 'page' : 'stage'
}

export function chapterFor(path: string): Chapter {
  const key = keyForPath(path)
  return CHAPTERS[(key && CHAPTER_OF[key]) || 'home']
}
