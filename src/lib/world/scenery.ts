import type { RouteKey } from 'src/lib/routes'
import type { Prism } from 'src/lib/world/iso'
import type { ChapterId } from 'src/lib/world/chapters'
import { LINKS, PLATFORMS, ledges, platform, type Platform } from 'src/lib/world/level'
import { linkPieces, type PathPiece } from 'src/lib/world/path'

// Everything the level is built from, as flat-faced boxes. Each platform wears
// one landmark that says what the page is: a hoop, a go board, a wave. Nothing
// here is scattered for looks; every box belongs to a platform or a path.

export type Tone = 'stone' | 'trim' | 'path' | 'accent' | 'leaf' | 'water' | 'root1' | 'root2' | 'root3'
export type DecalTone = 'dark' | 'shade' | 'light' | 'accent' | 'water'

/**
 * A flat rectangle painted on a face. `a` runs along the face, `b` runs up it
 * (or, on a top face, along y). Being face-aligned, its edges keep the angles.
 */
export type Decal = { face: 'top' | 'left' | 'right'; a: number; b: number; w: number; h: number; tone: DecalTone }

export type Solid = Prism & {
  tone: Tone
  decals: Decal[]
  chapter: ChapterId
  /** The platform it is part of, or the two its path joins. */
  owner: RouteKey[]
  /** Skipped on the minimap. */
  detail: boolean
  /** The glass of a lantern: drawn alight once the visitor has been here. */
  lamp?: true
}

type Part = Prism & { tone: Tone; decals: Decal[]; lamp?: true }

const box = (x: number, y: number, z: number, w: number, d: number, h: number, tone: Tone = 'stone', decals: Decal[] = []): Part => ({ x, y, z, w, d, h, tone, decals })
const on = (face: Decal['face'], a: number, b: number, w: number, h: number, tone: DecalTone = 'dark'): Decal => ({ face, a, b, w, h, tone })

/** A doorway with a stepped head. */
const door = (face: 'left' | 'right', a: number, w: number, h: number, tone: DecalTone = 'dark', foot = 0): Decal[] => [
  on(face, a, foot, w, h, tone),
  on(face, a + w * 0.18, foot + h, w * 0.64, h * 0.12, tone),
  on(face, a + w * 0.36, foot + h * 1.12, w * 0.28, h * 0.1, tone),
]

/** A stack that narrows to a point: the stepped finial on towers and posts. */
const finial = (cx: number, cy: number, z: number, s = 1): Part[] => [
  box(cx - 0.22 * s, cy - 0.22 * s, z, 0.44 * s, 0.44 * s, 0.12 * s, 'trim'),
  box(cx - 0.12 * s, cy - 0.12 * s, z + 0.12 * s, 0.24 * s, 0.24 * s, 0.3 * s, 'accent'),
  box(cx - 0.05 * s, cy - 0.05 * s, z + 0.42 * s, 0.1 * s, 0.1 * s, 0.34 * s, 'accent'),
]

/** Merlons along the top of a wall. */
const crenellate = (x: number, y: number, z: number, n: number, gap: number, along: 'x' | 'y'): Part[] =>
  Array.from({ length: n }, (_, i) => box(x + (along === 'x' ? i * gap : 0), y + (along === 'y' ? i * gap : 0), z, 0.3, 0.3, 0.28, 'trim'))

const tree = (cx: number, cy: number, z: number, s = 1): Part[] => [
  box(cx - 0.07, cy - 0.07, z, 0.14, 0.14, 0.4 * s, 'accent'),
  box(cx - 0.32 * s, cy - 0.32 * s, z + 0.4 * s, 0.64 * s, 0.64 * s, 0.5 * s, 'leaf'),
  box(cx - 0.2 * s, cy - 0.2 * s, z + 0.9 * s, 0.4 * s, 0.4 * s, 0.4 * s, 'leaf'),
]

/** Lines across a board's top face. */
const grid = (w: number, d: number, n: number): Decal[] =>
  Array.from({ length: n }, (_, i) => i + 1).flatMap((i) => [
    on('top', (w * i) / (n + 1) - 0.02, 0.1, 0.04, d - 0.2, 'shade'),
    on('top', 0.1, (d * i) / (n + 1) - 0.02, w - 0.2, 0.04, 'shade'),
  ])

const signpost = (): Part[] => [
  box(0.5, 0.3, 0, 0.18, 0.18, 2.4, 'trim'),
  box(0.2, 0.48, 1.7, 1.3, 0.1, 0.5, 'accent', [on('left', 0.15, 0.2, 0.9, 0.08, 'light')]),
]

/**
 * Landmarks, measured from the platform's corner with z = 0 at its top ledge.
 * They stand at the back, clear of where the character stops and of any path.
 */
const LANDMARKS: Partial<Record<RouteKey, Part[]>> = {
  // The gatehouse: the way in.
  home: [
    box(0.5, 0.5, 0, 1.5, 1.7, 2.9, 'stone', [...door('left', 0.42, 0.66, 1.15), ...door('right', 0.5, 0.66, 1.15), on('left', 0.55, 1.95, 0.4, 0.4), on('right', 0.65, 1.95, 0.4, 0.4)]),
    box(0.35, 0.35, 2.9, 1.8, 2, 0.2, 'trim'),
    box(0.65, 0.65, 3.1, 1.2, 1.4, 0.7, 'stone', [on('left', 0.4, 0.15, 0.36, 0.36), on('right', 0.5, 0.15, 0.36, 0.36)]),
    box(0.55, 0.55, 3.8, 1.4, 1.6, 0.14, 'trim'),
    ...finial(1.25, 1.35, 3.94, 1.3),
    ...tree(4.9, 0.6, 0, 1.1),
  ],
  resume: [
    box(0.1, 0.1, 0, 1.2, 1.2, 1.7, 'stone', [...door('left', 0.35, 0.5, 0.9, 'accent'), on('right', 0.42, 0.8, 0.34, 0.5)]),
    box(0, 0, 1.7, 1.4, 1.4, 0.16, 'trim'),
    box(0.3, 0.3, 1.86, 0.8, 0.8, 0.6, 'stone', [on('left', 0.27, 0.12, 0.26, 0.3), on('right', 0.27, 0.12, 0.26, 0.3)]),
    box(0.2, 0.2, 2.46, 1, 1, 0.12, 'trim'),
    ...finial(0.7, 0.7, 2.58, 1.1),
  ],
  // Work: a bench under a hoist.
  consulting: [
    box(0.4, 0.3, 0, 0.36, 0.36, 2.2),
    box(0.3, 0.2, 2.2, 0.56, 0.56, 0.14, 'trim'),
    box(0.44, 0.34, 2.34, 2.5, 0.28, 0.2, 'trim'),
    box(2.6, 0.45, 1.2, 0.06, 0.06, 1.14, 'accent'),
    box(2.38, 0.23, 0.72, 0.5, 0.5, 0.48, 'accent'),
    box(3.5, 0.3, 0, 1, 0.9, 0.5, 'trim'),
    box(3.65, 0.45, 0.5, 0.5, 0.5, 0.36),
  ],
  // Contact: a small pavilion with a letterbox.
  intake: [
    box(0.3, 0.2, 0, 0.22, 0.22, 1.5, 'trim'), box(1.3, 0.2, 0, 0.22, 0.22, 1.5, 'trim'),
    box(0.3, 1.1, 0, 0.22, 0.22, 1.5, 'trim'), box(1.3, 1.1, 0, 0.22, 0.22, 1.5, 'trim'),
    box(0.15, 0.05, 1.5, 1.52, 1.42, 0.18, 'trim'),
    box(0.4, 0.3, 1.68, 1.02, 0.92, 0.26),
    ...finial(0.91, 0.76, 1.94),
    box(0.72, 0.52, 0, 0.4, 0.4, 0.75, 'accent', [on('left', 0.08, 0.48, 0.24, 0.07, 'light')]),
  ],
  // The stage: a proscenium with its curtain. The ledges are the rows of seats.
  theater: [
    box(0.8, 0.4, 0, 8.4, 0.2, 3.4, 'accent', [1.4, 2.4, 3.4, 4.4, 5.4, 6.4].map((a) => on('left', a, 0, 0.12, 3.4, 'shade'))),
    box(0.6, 0.6, 0, 1.1, 1.1, 3.4, 'stone', [on('left', 0.35, 0.5, 0.4, 2), on('right', 0.35, 0.5, 0.4, 2)]),
    box(8.3, 0.6, 0, 1.1, 1.1, 3.4, 'stone', [on('left', 0.35, 0.5, 0.4, 2), on('right', 0.35, 0.5, 0.4, 2)]),
    box(1.7, 0.6, 2.9, 0.5, 0.9, 0.5, 'trim'), box(7.8, 0.6, 2.9, 0.5, 0.9, 0.5, 'trim'),
    box(0.4, 0.4, 3.4, 9.2, 1.5, 0.35, 'trim'),
    box(0.7, 0.6, 3.75, 8.6, 1.1, 0.7, 'stone', [on('left', 3.3, 0.2, 2, 0.3, 'accent')]),
    ...crenellate(0.8, 1.35, 4.45, 11, 0.79, 'x'),
    box(4.1, 0.65, 4.45, 1.8, 0.6, 0.8, 'trim'),
    ...finial(5, 0.95, 5.25, 1.6), ...finial(1.15, 0.95, 4.45, 1.2), ...finial(8.85, 0.95, 4.45, 1.2),
    box(2.4, 1.2, 0, 5.2, 1.2, 0.25, 'trim'),
  ],
  // A hoop over a marked court.
  basketball: [
    box(1.2, 0.3, 0, 0.3, 0.3, 2.3, 'trim'),
    box(0.6, 0.6, 1.9, 1.5, 0.12, 1.1, 'trim', [on('left', 0.5, 0.2, 0.5, 0.06, 'accent'), on('left', 0.5, 0.6, 0.5, 0.06, 'accent'), on('left', 0.5, 0.2, 0.06, 0.46, 'accent'), on('left', 0.94, 0.2, 0.06, 0.46, 'accent')]),
    box(1.05, 0.72, 2, 0.6, 0.1, 0.1, 'accent'), box(1.05, 1.22, 2, 0.6, 0.1, 0.1, 'accent'),
    box(1.05, 0.82, 2, 0.1, 0.4, 0.1, 'accent'), box(1.55, 0.82, 2, 0.1, 0.4, 0.1, 'accent'),
    box(5.4, 0.4, 0, 1.2, 0.5, 0.35), box(5.4, 0.4, 0.35, 0.5, 0.5, 0.4, 'accent'),
  ],
  pente: [
    box(0.4, 0.2, 0, 2.6, 1.4, 0.25, 'trim', grid(2.6, 1.4, 4)),
    ...[0, 1, 2, 3, 4].map((i) => box(0.6 + i * 0.46, 0.75, 0.25, 0.3, 0.3, 0.22 + i * 0.16, 'accent')),
  ],
  // The mountain.
  pentePuzzles: [
    box(1.4, 0.1, 0, 2.2, 1.6, 0.7, 'stone', door('left', 0.8, 0.4, 0.4)),
    box(1.7, 0.2, 0.7, 1.6, 1.2, 0.7), box(2, 0.3, 1.4, 1, 0.8, 0.7), box(2.25, 0.4, 2.1, 0.5, 0.4, 0.6, 'trim'),
    box(2.45, 0.55, 2.7, 0.06, 0.06, 0.7, 'accent'), box(2.51, 0.55, 3.1, 0.4, 0.06, 0.28, 'accent'),
  ],
  go: [
    box(1.2, 0.2, 0, 2.2, 1.4, 0.3, 'trim', grid(2.2, 1.4, 5)),
    box(1.5, 0.4, 0.3, 0.3, 0.3, 0.2, 'accent'), box(1.95, 0.4, 0.3, 0.3, 0.3, 0.2, 'trim'), box(1.95, 0.9, 0.3, 0.3, 0.3, 0.2, 'accent'),
    box(2.6, 0.9, 0.3, 0.3, 0.3, 0.2, 'trim'), box(2.6, 0.4, 0.3, 0.3, 0.3, 0.2, 'accent'),
  ],
  // Three lessons, each a step up.
  goLearn: [0, 1, 2].flatMap((i) => [
    box(3.1 - i * 0.95, 0.2, 0, 0.7, 0.7, 0.5 + i * 0.6, 'stone', [on('left', 0.2, 0.12, 0.3, 0.26 + i * 0.3)]),
    box(3.25 - i * 0.95, 0.35, 0.5 + i * 0.6, 0.4, 0.4, 0.2, i % 2 ? 'trim' : 'accent'),
  ]),
  goPuzzles: [
    box(1.6, 0.2, 0, 1.8, 0.3, 1.9, 'trim', [
      ...[0.45, 0.9, 1.35].map((a) => on('left', a - 0.02, 0.1, 0.04, 1.7, 'shade')),
      ...[0.45, 0.95, 1.45].map((b) => on('left', 0.1, b - 0.02, 1.6, 0.04, 'shade')),
      on('left', 0.3, 0.8, 0.3, 0.3, 'accent'), on('left', 0.75, 1.3, 0.3, 0.3, 'accent'), on('left', 1.2, 0.8, 0.3, 0.3, 'accent'),
    ]),
  ],
  // Passing lanes from the inbounder to the rim.
  passAndCut: [
    box(1.2, 0.1, 0, 2.5, 1.2, 0.12, 'trim', [on('top', 0.4, 0.27, 1.7, 0.08, 'accent'), on('top', 0.4, 0.87, 1.7, 0.08, 'accent'), on('top', 1.2, 0.3, 0.08, 0.6, 'accent')]),
    box(1.3, 0.25, 0.12, 0.34, 0.34, 0.8, 'accent'), box(1.3, 0.85, 0.12, 0.34, 0.34, 0.4), box(2.28, 0.25, 0.12, 0.34, 0.34, 0.4),
    box(2.28, 0.85, 0.12, 0.34, 0.34, 0.4), box(3.2, 0.25, 0.12, 0.34, 0.34, 1.3, 'accent'),
  ],
  // Two doors: pick one.
  readAndReact: [
    box(1.2, 0.2, 0, 2.6, 0.7, 1.7, 'stone', [...door('left', 0.35, 0.6, 0.9), ...door('left', 1.65, 0.6, 0.9, 'accent')]),
    box(1.1, 0.1, 1.7, 2.8, 0.9, 0.15, 'trim'),
    ...finial(1.75, 0.55, 1.85), ...finial(3.15, 0.55, 1.85),
  ],
  // Five pieces on a court.
  hardwood: [0.9, 1.5, 0.9, 1.2, 0.7].flatMap((s, i) => {
    const x = 0.5 + i * 0.8
    const lead: Tone = i === 1 ? 'accent' : 'trim'
    return [box(x, 0.3, 0, 0.5, 0.5, 0.18, 'trim'), box(x + 0.1, 0.4, 0.18, 0.3, 0.3, s, i === 1 ? 'accent' : 'stone'), box(x + 0.04, 0.34, 0.18 + s, 0.42, 0.42, 0.26, lead)]
  }),
  // One play, held in a frame.
  moments: [
    box(1.2, 0.3, 0, 0.3, 0.4, 2.2, 'trim'), box(3.4, 0.3, 0, 0.3, 0.4, 2.2, 'trim'), box(1.5, 0.3, 0, 1.9, 0.4, 0.3, 'trim'), box(1.2, 0.3, 2.2, 2.5, 0.4, 0.3, 'trim'),
    box(2.2, 0.38, 0.3, 0.26, 0.26, 0.8), box(2.16, 0.34, 1.1, 0.34, 0.34, 0.34, 'accent'),
  ],
  cloudfall: [
    box(1.9, 0.2, 0, 0.6, 0.6, 0.6, 'trim'), box(2.5, 0.2, 0, 0.6, 0.6, 0.6), box(3.1, 0.2, 0, 0.6, 0.6, 0.6),
    box(3.1, 0.2, 0.6, 0.6, 0.6, 0.6), box(1.9, 0.2, 0.6, 0.6, 0.6, 0.6, 'trim'),
    box(2.5, 0.2, 2, 0.6, 0.6, 0.6, 'accent'), box(1.9, 0.2, 2.6, 0.6, 0.6, 0.6, 'accent'), box(2.5, 0.2, 2.6, 0.6, 0.6, 0.6, 'accent'), box(3.1, 0.2, 2.6, 0.6, 0.6, 0.6, 'accent'),
  ],
  // A wave with its lip thrown forward.
  barrel: [
    ...[2, 1.7, 1.2, 0.8, 0.5].map((h, i) => box(0.4 + i * 0.6, 0.1, 0, 0.6, 0.5, h, 'water')),
    ...[0.7, 0.6, 0.45, 0.3, 0.2].map((h, i) => box(0.4 + i * 0.6, 0.6, 0, 0.6, 0.5, h, 'water')),
    box(0.4, 0.1, 2, 0.6, 0.9, 0.3, 'trim'), box(1, 0.1, 1.7, 0.6, 0.8, 0.26, 'trim'), box(1.6, 0.1, 1.2, 0.6, 0.6, 0.22, 'trim'),
  ],
  // Five stations.
  shootaround: [0.5, 0.8, 1.1, 1.4, 1.8].flatMap((h, i) => [box(0.9 + i * 0.6, 0.2, 0, 0.44, 0.6, h), box(0.96 + i * 0.6, 0.32, h, 0.32, 0.32, 0.28, i === 4 ? 'accent' : 'trim')]),
  tend: [
    box(0.9, 0.1, 0, 2.8, 1.4, 0.24, 'trim', [on('top', 0.15, 0.15, 2.5, 1.1, 'shade')]),
    ...tree(1.4, 0.6, 0.24, 1), ...tree(2.4, 0.6, 0.24, 1.5), box(3, 0.6, 0.24, 0.4, 0.4, 0.3, 'leaf'), box(1.6, 1.05, 0.24, 0.3, 0.3, 0.2, 'leaf'),
  ],
  // A spring that feeds a pool.
  tendWatershed: [
    box(1.2, 0.1, 0, 2.4, 1.4, 0.2, 'trim', [on('top', 0.15, 0.15, 2.1, 1.1, 'water')]),
    box(2.3, 0.2, 0.2, 1.1, 0.6, 1.5, 'stone', [on('left', 0.3, 0, 0.5, 1.5, 'water')]),
    ...tree(3, 0.45, 1.7, 0.8),
  ],
  tendJournal: [
    box(2.2, 0.4, 0, 0.7, 0.6, 0.9), box(1.8, 0.2, 0.9, 1.5, 1, 0.16, 'accent'),
    ...[1.9, 2.58].map((x) => box(x, 0.28, 1.06, 0.62, 0.84, 0.16, 'trim', [0.2, 0.36, 0.52].map((b) => on('top', 0.1, b, 0.42, 0.04, 'shade')))),
  ],
  nanuPikaTd: [
    box(1.7, 0.1, 0, 1.4, 1.3, 1.5, 'stone', [...door('left', 0.45, 0.5, 0.7), on('right', 0.5, 0.8, 0.3, 0.4)]),
    box(1.6, 0, 1.5, 1.6, 1.5, 0.18, 'trim'),
    ...crenellate(1.6, 1.2, 1.68, 3, 0.65, 'x'), ...crenellate(2.9, 0, 1.68, 2, 0.6, 'y'), box(1.6, 0, 1.68, 0.3, 0.3, 0.28, 'trim'),
    box(2.25, 0.6, 1.68, 0.3, 0.3, 0.9, 'accent'),
  ],

  nba: [0.5, 1.1, 0.8, 1.6, 2.1].map((h, i) => box(0.9 + i * 0.55, 0.2, 0, 0.42, 0.5, h, i === 4 ? 'accent' : i % 2 ? 'stone' : 'trim')),
  // A balance.
  tradeMachine: [
    box(1.7, 0.2, 0, 0.9, 0.7, 0.2, 'trim'), box(2.05, 0.45, 0.2, 0.2, 0.2, 1.5), box(0.8, 0.45, 1.7, 2.7, 0.2, 0.16, 'trim'),
    box(1, 0.52, 1.1, 0.06, 0.06, 0.6, 'accent'), box(3.2, 0.52, 1.1, 0.06, 0.06, 0.6, 'accent'),
    box(0.73, 0.25, 0.55, 0.6, 0.6, 0.55, 'accent'), box(2.93, 0.25, 0.8, 0.6, 0.6, 0.3, 'accent'),
  ],
  // A periscope.
  rigReport: [
    box(2.1, 0.1, 0, 0.9, 0.9, 0.3, 'trim'), box(2.3, 0.3, 0.3, 0.5, 0.5, 1.4), box(2.2, 0.2, 1.7, 0.7, 1, 0.7, 'stone', [on('left', 0.12, 0.12, 0.46, 0.46), on('left', 0.24, 0.24, 0.22, 0.22, 'accent')]),
    box(2.15, 0.15, 2.4, 0.8, 1.1, 0.12, 'trim'),
  ],
  // A target.
  nbaAccuracy: [
    box(1.5, 0.3, 0, 0.2, 0.3, 0.5, 'trim'), box(3, 0.3, 0, 0.2, 0.3, 0.5, 'trim'),
    box(1.4, 0.3, 0.5, 1.9, 0.3, 1.9, 'trim', [on('left', 0.2, 0.2, 1.5, 1.5, 'shade'), on('left', 0.45, 0.45, 1, 1, 'light'), on('left', 0.7, 0.7, 0.5, 0.5, 'accent')]),
  ],
  // Two speakers.
  chat: [
    box(0.8, 0.2, 0, 1.1, 0.5, 1.7, 'stone', [0.5, 0.8, 1.1].map((b) => on('left', 0.2, b, 0.7, 0.1, 'light'))), box(1, 0.7, 0, 0.3, 0.2, 0.3, 'trim'),
    box(2.4, 0.2, 0, 1.1, 0.5, 1.2, 'accent', [0.4, 0.7].map((b) => on('left', 0.2, b, 0.7, 0.1, 'light'))), box(3, 0.7, 0, 0.3, 0.2, 0.3, 'trim'),
  ],
  modelArena: [
    box(0.9, 0.2, 0, 0.7, 0.7, 1.7), box(0.8, 0.1, 1.7, 0.9, 0.9, 0.14, 'trim'), box(1, 0.3, 1.84, 0.5, 0.5, 0.5, 'accent'),
    box(2.9, 0.2, 0, 0.7, 0.7, 1.7), box(2.8, 0.1, 1.7, 0.9, 0.9, 0.14, 'trim'), box(3, 0.3, 1.84, 0.5, 0.5, 0.5, 'trim'),
  ],

  // Bronze, silver, gold: the platform's three tiers beside its signpost.
  basketballPlatform: [...signpost(), box(1.9, 0.1, 0, 1.7, 1.3, 0.4), box(2.15, 0.25, 0.4, 1.2, 0.9, 0.4, 'trim'), box(2.4, 0.4, 0.8, 0.7, 0.5, 0.4, 'accent')],
  // A play drawn on a slab.
  basketballTactics: [
    ...signpost(),
    box(2, 0.2, 0, 1.6, 0.25, 1.8, 'trim', [on('left', 0.15, 0.15, 1.3, 1.5, 'shade'), on('left', 0.35, 0.4, 0.2, 0.2, 'accent'), on('left', 1, 1.1, 0.2, 0.2, 'accent'), on('left', 0.45, 0.6, 0.06, 0.6, 'light'), on('left', 0.45, 1.17, 0.5, 0.06, 'light')]),
  ],
  guestbook: [...signpost(), box(2.4, 0.3, 0, 0.6, 0.5, 0.8), box(2, 0.1, 0.8, 1.4, 0.95, 0.14, 'accent'), box(2.1, 0.18, 0.94, 0.57, 0.78, 0.14, 'trim'), box(2.73, 0.18, 0.94, 0.57, 0.78, 0.14, 'trim')],
  // Water, stepping down.
  luminousFlow: [
    ...[2.6, 1.6, 0.8].map((h, i) => box(0.6 + i * 0.9, 0.1, 0, 0.9, 0.7, h, 'stone', [on('left', 0.25, 0, 0.4, h, 'water')])),
    ...finial(1.05, 0.45, 2.6),
    box(0.6, 0.8, 0, 2.7, 0.5, 0.15, 'water'),
  ],
}

/** The ledges themselves, with their openings, copings and baked contact shade. */
function terraces(p: Platform): Part[] {
  const all = ledges(p)
  const drop = p.h / p.floors
  const wraps = p.kind === 'tower' && p.key === 'resume'
  return all.map((l, i) => {
    const decals: Decal[] = []
    const last = i === all.length - 1
    // Top to bottom: a light coping, then openings, then shade where the wall meets the next ledge.
    const wall = (face: 'left' | 'right', length: number, showing: number) => {
      decals.push(on(face, 0, l.h - showing, length, Math.min(0.22, showing * 0.22), 'shade'), on(face, 0, l.h - 0.1, length, 0.1, 'light'))
      if (showing <= 1.5) return
      const n = Math.max(1, Math.round(length / 1.3))
      for (let k = 0; k < n; k++) decals.push(on(face, (length * (k + 0.5)) / n - 0.14, l.h - Math.min(1.45, showing * 0.75), 0.28, 0.62))
    }
    if (wraps) {
      // Odd ledges run down the right side, even ones across the left.
      wall('left', l.w, last || i === all.length - 2 ? l.h : i % 2 ? drop : drop * 2)
      wall('right', l.d, last ? l.h : i % 2 ? drop * 2 : drop)
    } else {
      wall('left', l.w, last ? l.h : drop)
      wall('right', l.d, l.h)
      // The shade a riser throws on the ledge at its foot.
      if (i > 0) decals.push(on('top', 0, 0, l.w, 0.14, 'shade'))
      if (last && l.h >= 0.55) decals.push(...door('left', l.w * 0.2, 0.34, 0.36))
    }
    if (p.key === 'basketball' && i === 0) decals.push(on('top', 2.2, 0.5, 2.6, 0.07, 'accent'), on('top', 2.2, 0.5, 0.07, 2.2, 'accent'), on('top', 4.73, 0.5, 0.07, 2.2, 'accent'), on('top', 2.2, 2.7, 2.6, 0.07, 'accent'))
    if (p.key === 'tendWatershed') decals.push(on('top', 1.4, i ? 0 : 1.5, 0.5, i ? l.d : l.d - 1.5, 'water'), on('left', 1.4, last ? 0 : l.h - drop, 0.5, last ? l.h : drop, 'water'))
    const { x, y, z, w, d, h } = l
    return { x, y, z, w, d, h, tone: 'stone' as const, decals }
  })
}

/** The lantern at the front corner of a platform's top ledge, clear of the paths and of where the character stands. */
function lantern(p: Platform): Part[] {
  const top = ledges(p)[0]
  const [x, y, z] = [top.x + 0.1, top.y + top.d - 0.42, top.z + top.h]
  return [
    box(x + 0.1, y + 0.1, z, 0.12, 0.12, 0.7, 'trim'),
    { ...box(x, y, z + 0.7, 0.32, 0.32, 0.36), lamp: true },
    box(x + 0.06, y + 0.06, z + 1.06, 0.2, 0.2, 0.1, 'trim'),
  ]
}

/** What holds a platform up: a tapering root under anything that floats, fading into the sky. */
function roots(p: Platform): Part[] {
  if (p.kind === 'island') return []
  const big = p.w > 4.5
  const step = big ? 1 : 0.7
  const tones: Tone[] = ['root1', 'root2', 'root3']
  return tones.map((tone, i) => {
    const inset = 0.35 + i * (big ? 0.75 : 0.6)
    return { x: p.x + inset, y: p.y + inset, z: p.z - step * (i + 1), w: p.w - inset * 2, d: p.d - inset * 2, h: step, tone, decals: [] }
  })
}

const ripple = (a: number, b: number, w: number): Decal => on('top', a, b, w, 0.07, 'light')

/** The tools island: one slab with a pool in it, holding its six platforms. */
const ISLAND: Part[] = [
  box(24.6, 4.6, -4.3, 22.8, 16.2, 0.3, 'path', [
    on('top', 0.5, 0.5, 21.8, 15.2, 'water'),
    ripple(6, 6.9, 2.4), ripple(7, 7.3, 1.2), ripple(14.5, 7.2, 2), ripple(19.6, 14.9, 1.6), ripple(2.4, 14.8, 2.6), ripple(12, 15.1, 1.8),
  ]),
  box(25.4, 5.4, -5.1, 21.2, 14.6, 0.8, 'root1'),
  box(27, 7, -5.9, 18, 11.4, 0.8, 'root2'),
  box(29, 9, -6.7, 14, 7.4, 0.8, 'root3'),
]
const ISLANDERS: RouteKey[] = PLATFORMS.filter((p) => p.kind === 'island').map((p) => p.key)

const PATH_TONE: Record<PathPiece['part'], Tone> = { deck: 'path', step: 'path', cap: 'trim', pier: 'root1' }

function build(): Solid[] {
  const out: Solid[] = []
  for (const p of PLATFORMS) {
    const add = (parts: Part[], detail: boolean) => {
      for (const part of parts) out.push({ ...part, chapter: p.chapter, owner: [p.key], detail })
    }
    add(terraces(p), false)
    add(roots(p), true)
    add(lantern(p), true)
    add((LANDMARKS[p.key] ?? []).map((q) => ({ ...q, x: p.x + q.x, y: p.y + q.y, z: p.z + p.h + q.z })), true)
  }
  for (const l of LINKS) {
    for (const { part, ...q } of linkPieces(l)) {
      out.push({ ...q, tone: PATH_TONE[part], decals: [], chapter: platform(l.b).chapter, owner: [l.a, l.b], detail: part === 'pier' || part === 'cap' })
    }
  }
  for (const q of ISLAND) out.push({ ...q, chapter: 'tools', owner: ISLANDERS, detail: q.tone !== 'path' })
  return out
}

let built: Solid[] | null = null
/** Every box in the level. Built once, on first use. */
export const solids = (): Solid[] => (built ??= build())
