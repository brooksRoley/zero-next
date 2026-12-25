import type { RouteKey } from 'src/lib/routes'
import type { Prism, Vec3 } from 'src/lib/world/iso'
import { CHAPTER_OF, type ChapterId } from 'src/lib/world/chapters'

// The sitemap as a level, laid out by hand. Every internal route has one
// platform, and `level.test.ts` fails when a new route has none.
//
// Home is the ground. A viaduct runs right to the resume tower, with work and
// contact at its foot. A long stair climbs from home to the theater, and the
// games hang around it. A causeway goes out to the tools island. The path of
// signposts winds off to the left.
//
// Reading coordinates: +x is down-right on screen, +y is down-left, +z is up.

export type PlatformKind = 'ground' | 'tower' | 'floating' | 'island' | 'signpost'

export type Platform = Prism & {
  key: RouteKey
  chapter: ChapterId
  kind: PlatformKind
  /** Ledges the character walks down as the page scrolls. At least 1. */
  floors: number
  /** Off the map until found (docs/isometric-world.md, non-negotiable 5). */
  hidden?: true
}

/** One ledge of a platform: a box from the platform's base up to the ledge. */
export type Ledge = Prism & { stand: Vec3 }

type Spec = [key: RouteKey, kind: PlatformKind, x: number, y: number, z: number, w: number, d: number, h: number, floors: number]

const SPECS: Spec[] = [
  ['home', 'ground', 0, 0, 0, 7, 9.8, 4.9, 7],

  ['resume', 'tower', 16, -16, -2, 6, 4.8, 12, 6],
  ['consulting', 'tower', 27, -16, -2, 5, 5, 3.2, 4],
  ['intake', 'tower', 17, -4, -3, 4.4, 4.4, 2.4, 3],

  ['theater', 'floating', -3, -30, 8, 10, 9.4, 4.4, 5],
  ['basketball', 'floating', 14, -32, 8, 7, 6.4, 2.8, 4],
  ['passAndCut', 'floating', 27, -31, 9, 4, 4.4, 1.8, 3],
  ['shootaround', 'floating', 37, -32, 10, 4, 4.4, 1.8, 3],
  ['hardwood', 'floating', 15, -43, 11, 4.6, 4.8, 1.8, 3],
  ['moments', 'floating', 25, -42, 12, 4, 4.4, 1.8, 3],
  ['readAndReact', 'floating', 27, -21, 6, 4, 4.4, 1.8, 3],
  ['cloudfall', 'floating', -1, -43, 13, 4, 4.4, 1.8, 3],
  ['nanuPikaTd', 'floating', 0, -54, 15, 4, 4.4, 1.8, 3],
  ['pente', 'floating', -14, -29, 10, 4, 4.4, 1.8, 3],
  ['pentePuzzles', 'floating', -24, -29, 12, 4, 4.4, 1.8, 3],
  ['go', 'floating', -14, -18, 8, 4, 4.4, 1.8, 3],
  ['goLearn', 'floating', -24, -18, 7, 4, 4.4, 1.8, 3],
  ['goPuzzles', 'floating', -34, -18, 9, 4, 4.4, 1.8, 3],
  ['barrel', 'floating', -14, -40, 12, 4, 4.4, 1.8, 3],
  ['tend', 'floating', -24, -40, 13, 4, 4.4, 1.8, 3],
  ['tendWatershed', 'floating', -34, -40, 15, 4, 4.4, 1.8, 3],
  ['tendJournal', 'floating', -34, -29, 13, 4, 4.4, 1.8, 3],

  ['nba', 'island', 26, 6, -4, 4, 4.4, 2.4, 3],
  ['tradeMachine', 'island', 34, 6, -4, 4, 4.4, 2.4, 3],
  ['rigReport', 'island', 42, 6, -4, 4, 4.4, 2.4, 3],
  ['nbaAccuracy', 'island', 42, 15, -4, 4, 4.4, 2.4, 3],
  ['chat', 'island', 26, 15, -4, 4, 4.4, 2.4, 3],
  ['modelArena', 'island', 34, 15, -4, 4, 4.4, 2.4, 3],

  ['basketballPlatform', 'signpost', -9, 17, -1, 4, 4.4, 1.8, 3],
  ['basketballTactics', 'signpost', -20, 22, -1, 4, 4.4, 1.8, 3],
  ['guestbook', 'signpost', -17, 34, -2, 4, 4.4, 1.8, 3],
  ['luminousFlow', 'signpost', -30, 33, 1, 4, 4.4, 1.8, 3],
]

export const PLATFORMS: readonly Platform[] = SPECS.map(([key, kind, x, y, z, w, d, h, floors]) => ({
  key, kind, x, y, z, w, d, h, floors,
  chapter: CHAPTER_OF[key] ?? 'posts',
  ...(key === 'luminousFlow' ? { hidden: true as const } : {}),
}))

const BY_KEY = new Map(PLATFORMS.map((p) => [p.key, p]))

export function platform(key: RouteKey): Platform {
  const p = BY_KEY.get(key)
  if (!p) throw new Error(`No platform for route: ${key}`)
  return p
}

export const isHidden = (key: string): boolean => BY_KEY.get(key as RouteKey)?.hidden === true

const TREAD = 0.9
const CORE = 2.4
const WRAP = 1.2

/** A platform's ledges, highest first. Each is lower and nearer than the last, so none hides another. */
export function ledges(p: Platform): Ledge[] {
  const drop = p.h / p.floors
  const topOf = (i: number) => p.h - drop * i
  if (p.key === 'resume') {
    // The tower's ledges wrap around it: one along the right side, one along the left, and so on down.
    let w = CORE
    let d = CORE
    return Array.from({ length: p.floors }, (_, i) => {
      const box = { x: p.x, y: p.y, z: p.z, w, d, h: topOf(i) }
      if (i > 0 && i % 2 === 1) {
        box.x += w
        box.w = WRAP
        w += WRAP
      } else if (i > 0) {
        box.y += d
        box.d = WRAP
        d += WRAP
      }
      const side = i === 0 ? { x: 0.7, y: 0.7 } : i % 2 === 1 ? { x: 0.6, y: 0.9 } : { x: 0.9, y: 0.6 }
      return { ...box, stand: { x: box.x + box.w - side.x, y: box.y + box.d - side.y, z: p.z + topOf(i) } }
    })
  }
  const first = p.d - TREAD * (p.floors - 1)
  return Array.from({ length: p.floors }, (_, i) => {
    const y = i === 0 ? 0 : first + TREAD * (i - 1)
    const d = i === 0 ? first : TREAD
    return {
      x: p.x, y: p.y + y, z: p.z, w: p.w, d, h: topOf(i),
      stand: { x: p.x + p.w * 0.62, y: p.y + y + d - TREAD / 2, z: p.z + topOf(i) },
    }
  })
}

const LEDGES = new Map(PLATFORMS.map((p) => [p.key, ledges(p)]))
const ledgesOf = (p: Platform): Ledge[] => LEDGES.get(p.key) ?? ledges(p)

const clamp01 = (n: number) => Math.max(0, Math.min(1, n))

/** Where the character stands on a platform at a scroll progress of 0 to 1, in grid units. */
export function standingPoint(p: Platform, progress = 0): Vec3 {
  return ledgesOf(p)[Math.min(p.floors - 1, Math.floor(clamp01(progress) * p.floors))].stand
}

const smooth = (t: number) => t * t * (3 - 2 * t)

/** The same journey without the jumps: along each ledge, then a hop down to the next. Driven by scroll alone. */
export function walkPoint(p: Platform, progress = 0): Vec3 {
  const all = ledgesOf(p)
  const s = clamp01(progress) * (all.length - 1)
  const i = Math.min(all.length - 1, Math.floor(s))
  const a = all[i].stand
  if (i === all.length - 1) return a
  const b = all[i + 1].stand
  const t = smooth(clamp01((s - i - 0.25) / 0.5))
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t * t + Math.sin(t * Math.PI) * 0.35 }
}

// ── The paths between platforms ──

/** A way from one platform to another: points a step apart in grid directions, from `a`'s edge to `b`'s. */
export type Link = { a: RouteKey; b: RouteKey; points: Vec3[]; hidden?: true }

type Move = [axis: 'x' | 'y', to: number, z: number]

function link(a: RouteKey, b: RouteKey, start: [number, number, number], ...moves: Move[]): Link {
  const points: Vec3[] = [{ x: start[0], y: start[1], z: start[2] }]
  for (const [axis, to, z] of moves) points.push({ ...points[points.length - 1], [axis]: to, z })
  return { a, b, points, ...(isHidden(a) || isHidden(b) ? { hidden: true as const } : {}) }
}

/** Height of a platform's ledge, counted from the top. */
const top = (key: RouteKey, i = 0) => ledgesOf(platform(key))[i].stand.z
const low = (key: RouteKey) => top(key, platform(key).floors - 1)

export const LINKS: readonly Link[] = [
  // The viaduct to the tower, and the way down to work and contact.
  link('home', 'resume', [7, 2, top('home')], ['x', 11, top('home')], ['y', -3, top('home')], ['y', -7.5, 2], ['y', -11.8, 2], ['x', 16, top('resume', 4)]),
  link('resume', 'consulting', [22, -14.6, top('resume', 5)], ['x', 24, 0], ['x', 27, top('consulting')]),
  link('resume', 'intake', [19, -11.2, top('resume', 4)], ['y', -8.5, 1], ['y', -4, top('intake')]),
  // The long stair up to the theater.
  link('home', 'theater', [3, 0, top('home')], ['y', -5, 5.6], ['y', -9, 5.6], ['y', -14, 8.4], ['y', -20.6, low('theater')]),
  link('theater', 'basketball', [7, -29, top('theater')], ['x', 9.5, top('theater')], ['x', 14, top('basketball')]),
  link('basketball', 'passAndCut', [21, -29, top('basketball')], ['x', 24, 10.8], ['x', 27, top('passAndCut')]),
  link('passAndCut', 'shootaround', [31, -30, top('passAndCut')], ['x', 34, 11.4], ['x', 37, top('shootaround')]),
  link('basketball', 'hardwood', [17, -32, top('basketball')], ['y', -35, 11], ['y', -38.2, low('hardwood')]),
  link('hardwood', 'moments', [19.6, -41, top('hardwood')], ['x', 22, 13], ['x', 25, top('moments')]),
  link('basketball', 'readAndReact', [18, -25.6, low('basketball')], ['y', -20, 8], ['x', 23, 7.8], ['x', 27, top('readAndReact')]),
  link('theater', 'cloudfall', [1, -30, top('theater')], ['y', -34, 13], ['y', -38.6, low('cloudfall')]),
  link('cloudfall', 'nanuPikaTd', [1, -43, top('cloudfall')], ['y', -46, 15], ['y', -49.6, low('nanuPikaTd')]),
  link('theater', 'pente', [-3, -27, top('theater')], ['x', -7, 12], ['x', -10, top('pente')]),
  link('pente', 'pentePuzzles', [-14, -28, top('pente')], ['x', -17, 12.6], ['x', -20, top('pentePuzzles')]),
  link('pente', 'go', [-12, -24.6, low('pente')], ['y', -21.5, 10], ['y', -18, top('go')]),
  link('go', 'goLearn', [-14, -17, top('go')], ['x', -17, 9.4], ['x', -20, top('goLearn')]),
  link('goLearn', 'goPuzzles', [-24, -17, top('goLearn')], ['x', -27, 9.6], ['x', -30, top('goPuzzles')]),
  link('pente', 'barrel', [-12, -29, top('pente')], ['y', -32, 12.2], ['y', -35.6, low('barrel')]),
  link('barrel', 'tend', [-14, -39, top('barrel')], ['x', -17, 14.2], ['x', -20, top('tend')]),
  link('tend', 'tendWatershed', [-24, -39, top('tend')], ['x', -27, 15.8], ['x', -30, top('tendWatershed')]),
  link('tendWatershed', 'tendJournal', [-32, -35.6, low('tendWatershed')], ['y', -32.5, 15], ['y', -29, top('tendJournal')]),
  // The causeway to the tools island.
  link('home', 'nba', [7, 9.35, low('home')], ['x', 12, 0.7], ['x', 16, -1.6], ['y', 7.4, -1.6], ['x', 26, top('nba')]),
  link('nba', 'tradeMachine', [30, 7.4, top('nba')], ['x', 34, top('tradeMachine')]),
  link('tradeMachine', 'rigReport', [38, 7.4, top('tradeMachine')], ['x', 42, top('rigReport')]),
  link('nba', 'chat', [28, 10.4, low('nba')], ['y', 15, top('chat')]),
  link('tradeMachine', 'modelArena', [36, 10.4, low('tradeMachine')], ['y', 15, top('modelArena')]),
  link('rigReport', 'nbaAccuracy', [44, 10.4, low('rigReport')], ['y', 15, top('nbaAccuracy')]),
  // The path of signposts, winding.
  link('home', 'basketballPlatform', [2, 9.8, low('home')], ['y', 13, 0.7], ['x', -2, 0.7], ['y', 18.4, 0.8], ['x', -5, top('basketballPlatform')]),
  link('basketballPlatform', 'basketballTactics', [-9, 18.4, top('basketballPlatform')], ['x', -12, 0.8], ['y', 23.4, 0.8], ['x', -16, top('basketballTactics')]),
  link('basketballTactics', 'guestbook', [-18, 26.4, low('basketballTactics')], ['y', 30, -0.4], ['x', -15, -0.4], ['y', 34, top('guestbook')]),
  link('guestbook', 'luminousFlow', [-17, 35, top('guestbook')], ['x', -20, 0], ['x', -23.5, 2], ['x', -26, top('luminousFlow')]),
]
