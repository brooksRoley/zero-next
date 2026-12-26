import { luminance, type RGB } from 'src/lib/contrast'
import type { RouteKey } from 'src/lib/routes'
import { CHAPTERS, type ChapterId } from 'src/lib/world/chapters'
import { isBehind, overlapOnScreen, paintOrder, prismFaces, project, silhouette, type Prism, type Pt, type Vec3 } from 'src/lib/world/iso'
import { PLATFORMS, platform, walkPoint } from 'src/lib/world/level'
import { solids, type Decal, type DecalTone, type Solid, type Tone } from 'src/lib/world/scenery'

// Pure drawing: given a context and a frame, paint it. No timers, no DOM reads.
//
// Page text can sit over any part of the world, so nothing drawn at full size is
// darker than the chapter's shaded face, which chapters.test.ts holds to AA. Doors
// and windows are therefore lit rather than dark. Only the character breaks this,
// where it has a margin to stand in; elsewhere `quiet` holds it to the same rule.

export type Frame = {
  width: number
  height: number
  /** Pixels per grid step. */
  unit: number
  /** The grid point at the centre of the view. */
  camera: Vec3
  /** Where the character stands, in grid units. */
  character: Vec3 | null
  /** The current platform, drawn lit. */
  at: RouteKey | null
  found: readonly RouteKey[]
  /** 'iso' is the world; 'strip' is the flat side view for phones, with points from `stripPoint`. */
  mode: 'iso' | 'strip'
  /** The minimap: no sky, no scenery. */
  mini?: boolean
  /** Mid-pan, how much of each chapter's palette shows. Left out: the current platform's alone. */
  weights?: Partial<Record<ChapterId, number>>
  /** Mid-pan, the platform being left, and how far the light has moved off it (0 to 1). */
  from?: RouteKey | null
  arrived?: number
  /** The page's text can cross the character: draw it in the world's own light tones. */
  quiet?: boolean
  /** Platforms whose lantern is alight. */
  lit?: readonly RouteKey[]
  /** Every lantern is alight, so they all burn wider. */
  won?: boolean
}

// ── Colour ──

const rgb = (hex: string): RGB => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as RGB
const mix = (a: RGB, b: RGB, t: number): RGB => [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * t) as RGB
const css = (c: RGB): string => `rgb(${c.map(Math.round).join(',')})`
const WHITE: RGB = [255, 255, 255]

type Palette = Record<'skyTop' | 'skyBottom' | 'top' | 'left' | 'right' | 'ink' | 'accent' | 'pop' | 'water', RGB>

/** The one warm light in each chapter: lamps, curtains, stones. */
const POP: Record<ChapterId, string> = { home: '#FFA987', resume: '#F8C56C', games: '#FFB385', tools: '#F7B884', posts: '#FFBE82' }
const WATER: Record<ChapterId, string> = { home: '#A5D8D2', resume: '#9FD9DE', games: '#ABCBEB', tools: '#A2D6D0', posts: '#A3CDEB' }
const LEAF = rgb('#A9CFA0')

const PALETTES = Object.fromEntries(
  Object.values(CHAPTERS).map((c) => [
    c.id,
    { skyTop: rgb(c.sky[0]), skyBottom: rgb(c.sky[1]), top: rgb(c.top), left: rgb(c.left), right: rgb(c.right), ink: rgb(c.ink), accent: rgb(c.accent), pop: rgb(POP[c.id]), water: rgb(WATER[c.id]) },
  ]),
) as Record<ChapterId, Palette>

const PALETTE_KEYS = Object.keys(PALETTES.home) as (keyof Palette)[]

function blend(weights: Partial<Record<ChapterId, number>>): Palette {
  const out = Object.fromEntries(PALETTE_KEYS.map((k) => [k, [0, 0, 0]])) as unknown as Palette
  const total = Object.values(weights).reduce((a, b) => a + b, 0) || 1
  for (const [id, w] of Object.entries(weights) as [ChapterId, number][]) {
    for (const k of PALETTE_KEYS) for (let i = 0; i < 3; i++) out[k][i] += (PALETTES[id][k][i] * w) / total
  }
  return out
}

type Paint = {
  top: Record<Tone, string>
  left: Record<Tone, string>
  right: Record<Tone, string>
  decal: Record<Decal['face'], Record<DecalTone, string>>
}

/** How far everything but the current platform recedes into the sky. */
const RECEDE = 0.36

/** Every colour one platform can use. `mute` is how far it has receded, 0 to 1. */
function paintFor(world: Palette, own: Palette, mute: number): Paint {
  const sky = mix(world.skyTop, world.skyBottom, 0.6)
  const floor = luminance(world.right)
  const out = (c: RGB): string => {
    let safe = mix(c, sky, mute)
    for (let i = 0; i < 12 && luminance(safe.map(Math.round) as RGB) < floor; i++) safe = mix(safe, WHITE, 0.06)
    return css(safe)
  }
  const top = mix(world.top, own.top, 0.5)
  const left = mix(world.left, own.left, 0.5)
  const right = mix(world.right, own.right, 0.5)
  const { pop, water } = world
  const faces = (t: RGB, l: RGB, r: RGB): [RGB, RGB, RGB] => [t, l, r]
  const root = (fade: number) => faces(mix(left, world.skyBottom, fade), mix(left, world.skyBottom, fade), mix(right, world.skyBottom, fade))
  const tones: Record<Tone, [RGB, RGB, RGB]> = {
    stone: faces(top, left, right),
    trim: faces(mix(top, WHITE, 0.6), mix(left, top, 0.45), mix(right, top, 0.25)),
    path: faces(mix(top, left, 0.22), left, right),
    accent: faces(mix(pop, WHITE, 0.4), pop, mix(pop, right, 0.45)),
    leaf: faces(mix(LEAF, WHITE, 0.45), LEAF, mix(LEAF, right, 0.4)),
    water: faces(mix(water, WHITE, 0.35), water, mix(water, right, 0.4)),
    root1: root(0.22),
    root2: root(0.5),
    root3: root(0.76),
  }
  const pick = (i: number) => Object.fromEntries(Object.entries(tones).map(([k, v]) => [k, out(v[i])])) as Record<Tone, string>
  const decal = (face: RGB, shade: RGB, dark: RGB): Record<DecalTone, string> => ({
    shade: out(shade), dark: out(dark), light: out(mix(face, WHITE, 0.45)), accent: out(pop), water: out(mix(water, WHITE, 0.15)),
  })
  return {
    top: pick(0), left: pick(1), right: pick(2),
    decal: { top: decal(top, mix(top, left, 0.55), left), left: decal(left, mix(left, right, 0.6), right), right: decal(right, right, mix(right, top, 0.6)) },
  }
}

/** The minimap is small and never behind text, so it can use the darker end. */
function miniPaint(own: Palette, here: boolean, lantern = false): Paint {
  const plain = mix(own.left, own.right, 0.5)
  const [t, l, r] = here ? [own.pop, own.accent, mix(own.accent, own.ink, 0.5)] : [lantern ? mix(own.pop, WHITE, 0.35) : plain, mix(own.right, own.ink, 0.3), mix(own.right, own.ink, 0.45)]
  const all = (c: RGB) => ({ stone: css(c), trim: css(c), accent: css(c), leaf: css(c), root1: css(c), root2: css(c), root3: css(c) })
  const way = css(mix(own.right, own.ink, 0.25))
  const pool = css(mix(own.top, own.water, 0.35))
  const face = (c: RGB): Record<Tone, string> => ({ ...all(c), path: way, water: pool })
  const none = { dark: '', shade: '', light: '', accent: '', water: '' }
  return { top: face(t), left: face(l), right: face(r), decal: { top: none, left: none, right: none } }
}

// ── Geometry, worked out once ──

type Shape = Prism & {
  solid: Solid
  outline: number[]
  topFace: number[]
  rightFace: number[]
  decals: { points: number[]; face: Decal['face']; tone: DecalTone }[]
  bounds: [left: number, top: number, right: number, bottom: number]
}

const flat = (points: Pt[]) => points.flatMap((p) => [p.x, p.y])

function decalPoints(s: Solid, { face, a, b, w, h }: Decal): number[] {
  const at = (i: number, j: number): Pt =>
    project(face === 'top' ? { x: s.x + i, y: s.y + j, z: s.z + s.h } : face === 'left' ? { x: s.x + i, y: s.y + s.d, z: s.z + j } : { x: s.x + s.w, y: s.y + i, z: s.z + j })
  return flat([at(a, b), at(a + w, b), at(a + w, b + h), at(a, b + h)])
}

let shapes: Shape[] | null = null

/** Every box in painting order, far to near, in grid-sized screen units. */
function scene(): Shape[] {
  if (shapes) return shapes
  const all = solids()
  shapes = paintOrder(all).map((i) => {
    const s = all[i]
    const outline = flat(silhouette(s))
    const faces = prismFaces(s)
    const xs = outline.filter((_, k) => k % 2 === 0)
    const ys = outline.filter((_, k) => k % 2 === 1)
    return {
      x: s.x, y: s.y, z: s.z, w: s.w, d: s.d, h: s.h,
      solid: s,
      outline,
      topFace: flat(faces.top),
      rightFace: flat(faces.right),
      decals: s.decals.map((d) => ({ points: decalPoints(s, d), face: d.face, tone: d.tone })),
      bounds: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)],
    }
  })
  return shapes
}

const HIDDEN = new Set(PLATFORMS.filter((p) => p.hidden).map((p) => p.key))
const shown = (owner: readonly RouteKey[], found: readonly RouteKey[]) => owner.every((k) => !HIDDEN.has(k) || found.includes(k))

// ── The character ──

const CREAM = '#FFF8EA'
const CREAM_SHADE = '#EBD9C0'

type WalkerLook = {
  /** A few pixels tall: outline and shape only. */
  mini?: boolean
  /** Page text can cross it: nothing darker than the shaded face, like the world itself. */
  quiet?: boolean
  /** Seen square-on, so no shadow lying on the ledge. */
  flat?: boolean
}

/**
 * The walker: a traveller in a cream bell of a cloak and a wide flat hat, with a
 * scarf in the chapter's accent and a lamp on a staff. `u` is a grid step in
 * pixels; feet at (x, y).
 */
function drawWalker(ctx: CanvasRenderingContext2D, x: number, y: number, u: number, look: Palette, { mini, quiet, flat }: WalkerLook): void {
  const ink = css(quiet ? look.right : look.ink)
  const accent = css(quiet ? look.pop : look.accent)
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(u, u)
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  if (mini) {
    const parts = [
      () => {
        ctx.moveTo(-0.42, 0)
        ctx.lineTo(0.42, 0)
        ctx.lineTo(0, -1.35)
        ctx.closePath()
      },
      () => ctx.arc(0, -1.25, 0.3, 0, Math.PI * 2),
    ]
    ctx.strokeStyle = ink
    ctx.fillStyle = CREAM
    ctx.lineWidth = 0.4
    for (const paint of ['stroke', 'fill'] as const) {
      for (const part of parts) {
        ctx.beginPath()
        part()
        ctx[paint]()
      }
    }
    ctx.restore()
    return
  }
  if (!flat) {
    ctx.beginPath()
    for (const [i, j] of [[-0.3, -0.3], [0.3, -0.3], [0.3, 0.3], [-0.3, 0.3]]) {
      const p = project({ x: i, y: j, z: 0 })
      ctx.lineTo(p.x, p.y)
    }
    ctx.closePath()
    ctx.fillStyle = css(quiet ? look.right : mix(look.right, look.ink, 0.28))
    ctx.fill()
  }
  const cloak = () => {
    ctx.beginPath()
    ctx.moveTo(-0.34, 0.02)
    ctx.quadraticCurveTo(-0.2, -0.36, -0.11, -0.8)
    ctx.lineTo(0.11, -0.8)
    ctx.quadraticCurveTo(0.2, -0.36, 0.34, 0.02)
    ctx.quadraticCurveTo(0, 0.16, -0.34, 0.02)
    ctx.closePath()
  }
  const head = () => {
    ctx.beginPath()
    ctx.arc(0, -0.96, 0.17, 0, Math.PI * 2)
  }
  const hat = () => {
    ctx.beginPath()
    ctx.ellipse(0, -1.06, 0.36, 0.085, 0, 0, Math.PI * 2)
    ctx.moveTo(0.17, -1.08)
    ctx.lineTo(0.14, -1.25)
    ctx.quadraticCurveTo(0, -1.31, -0.14, -1.25)
    ctx.lineTo(-0.17, -1.08)
    ctx.closePath()
  }
  // One outline behind the whole figure, so it reads against any sky.
  ctx.strokeStyle = ink
  ctx.lineWidth = 0.1
  for (const part of [cloak, head, hat]) {
    part()
    ctx.stroke()
  }
  // The staff and its lamp.
  ctx.beginPath()
  ctx.moveTo(0.44, 0.04)
  ctx.lineTo(0.44, -0.82)
  ctx.lineTo(0.56, -0.82)
  ctx.lineWidth = 0.05
  ctx.stroke()
  ctx.beginPath()
  ctx.rect(0.49, -0.8, 0.14, 0.18)
  ctx.fillStyle = css(look.pop)
  ctx.fill()
  ctx.lineWidth = 0.03
  ctx.stroke()

  cloak()
  ctx.fillStyle = CREAM
  ctx.fill()
  // The side away from the light.
  ctx.beginPath()
  ctx.moveTo(0.06, 0.088)
  ctx.quadraticCurveTo(0.08, -0.36, 0.04, -0.8)
  ctx.lineTo(0.11, -0.8)
  ctx.quadraticCurveTo(0.2, -0.36, 0.34, 0.02)
  ctx.quadraticCurveTo(0.2, 0.08, 0.06, 0.088)
  ctx.fillStyle = CREAM_SHADE
  ctx.fill()
  head()
  ctx.fill()
  // The scarf, with its tail.
  ctx.beginPath()
  ctx.moveTo(-0.15, -0.86)
  ctx.quadraticCurveTo(0, -0.77, 0.15, -0.86)
  ctx.lineTo(0.16, -0.72)
  ctx.quadraticCurveTo(0, -0.63, -0.13, -0.71)
  ctx.lineTo(-0.46, -0.52)
  ctx.lineTo(-0.42, -0.7)
  ctx.closePath()
  ctx.fillStyle = accent
  ctx.fill()
  hat()
  ctx.fillStyle = CREAM
  ctx.fill()
  // The hat's band.
  ctx.beginPath()
  ctx.moveTo(-0.165, -1.11)
  ctx.quadraticCurveTo(0, -1.05, 0.165, -1.11)
  ctx.lineTo(0.155, -1.17)
  ctx.quadraticCurveTo(0, -1.11, -0.155, -1.17)
  ctx.closePath()
  ctx.fillStyle = accent
  ctx.fill()
  ctx.restore()
}

const WALKER = { w: 0.5, d: 0.5, h: 1.35 }
const STEP = 0.9

// ── The world ──

function drawSky(ctx: CanvasRenderingContext2D, { width, height }: Frame, look: Palette): void {
  const sky = ctx.createLinearGradient(0, 0, 0, height)
  sky.addColorStop(0, css(look.skyTop))
  sky.addColorStop(1, css(look.skyBottom))
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, width, height)
  // A pale sun, low contrast on purpose: text crosses it.
  const r = Math.min(width, height) * 0.24
  ctx.fillStyle = css(mix(look.skyTop, WHITE, 0.42))
  ctx.beginPath()
  ctx.arc(width * 0.78, height * 0.34, r, 0, Math.PI * 2)
  ctx.fill()
}

const chapterOf = (key: RouteKey | null): ChapterId => (key ? platform(key).chapter : 'home')

/** How far each platform has receded, and the paints that go with it. One set per frame. */
function painter(frame: Frame, look: Palette): (s: Solid) => Paint {
  const { at, from, mini } = frame
  const arrived = frame.arrived ?? 1
  const cache = new Map<string, Paint>()
  return (s) => {
    const lit = (key: RouteKey | null | undefined) => (key && s.owner.includes(key) ? (s.owner.length > 1 ? 0.4 : 1) : 0)
    const light = lit(at) * arrived + lit(from) * (1 - arrived)
    const mute = at ? RECEDE * (1 - Math.min(1, light)) : 0
    const lantern = !!mini && s.owner.length === 1 && !!frame.lit?.includes(s.owner[0])
    const id = `${s.chapter}|${mini ? `${s.owner.length === 1 && lit(at)}|${lantern}` : mute}`
    let paint = cache.get(id)
    if (!paint) {
      paint = mini ? miniPaint(PALETTES[s.chapter], s.owner.length === 1 && lit(at) === 1, lantern) : paintFor(look, PALETTES[s.chapter], mute)
      cache.set(id, paint)
    }
    return paint
  }
}

function drawIso(ctx: CanvasRenderingContext2D, frame: Frame, look: Palette): void {
  const { width, height, unit: u, camera, character, found, mini } = frame
  const c = project(camera, u)
  const ox = width / 2 - c.x
  const oy = height / 2 - c.y
  const paintOf = painter(frame, look)

  const fill = (points: number[], style: string) => {
    ctx.fillStyle = style
    ctx.beginPath()
    ctx.moveTo(points[0] * u + ox, points[1] * u + oy)
    for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i] * u + ox, points[i + 1] * u + oy)
    ctx.closePath()
    ctx.fill()
  }
  const alight = (s: Shape) => !!s.solid.lamp && !!frame.lit?.includes(s.solid.owner[0])
  const draw = (s: Shape) => {
    const tone = alight(s) ? 'accent' : s.solid.tone
    const paint = paintOf(s.solid)
    // The whole outline first, in the left face's colour, so no sky shows through the joins.
    fill(s.outline, paint.left[tone])
    fill(s.topFace, paint.top[tone])
    fill(s.rightFace, paint.right[tone])
    if (mini) return
    for (const d of s.decals) fill(d.points, paint.decal[d.face][d.tone])
  }

  const visible = scene().filter(({ solid, bounds: [l, t, r, b] }) =>
    !(mini && solid.detail) && shown(solid.owner, found) &&
    r * u + ox > 0 && l * u + ox < width && b * u + oy > 0 && t * u + oy < height)
  visible.forEach(draw)
  if (!mini) {
    // Two flat rings of light, no blur. They only lighten, so text over them stays readable.
    ctx.fillStyle = 'rgba(255,244,214,0.3)'
    for (const s of visible.filter(alight)) {
      const [l, t, r, b] = s.bounds
      for (const size of frame.won ? [0.55, 0.95, 1.6] : [0.55, 0.95]) {
        ctx.beginPath()
        ctx.arc(((l + r) / 2) * u + ox, ((t + b) / 2) * u + oy, size * u, 0, Math.PI * 2)
        ctx.fill()
      }
    }
  }
  if (!character) return

  const foot = project(character, u)
  const [x, y] = [foot.x + ox, foot.y + oy]
  drawWalker(ctx, x, y, mini ? Math.max(u, 7) : u, look, { mini, quiet: frame.quiet })
  if (mini) return
  // On the move the walker can pass behind something: paint that back over it.
  const body = { x: character.x - WALKER.w / 2, y: character.y - WALKER.d / 2, z: character.z, ...WALKER }
  // Not the step it is climbing onto, though: a ledge barely above the feet hides nobody.
  const infront = visible.filter((s) => s.z + s.h > character.z + STEP && overlapOnScreen(s, body) && !isBehind(s, body))
  if (!infront.length) return
  ctx.save()
  ctx.beginPath()
  ctx.rect(x - u, y - u * 1.6, u * 2, u * 2)
  ctx.clip()
  infront.forEach(draw)
  ctx.restore()
}

// ── The strip: the same level seen square-on, in a row, for phones ──

const STRIP_GAP = 3.4
const STRIP_AT = (() => {
  let x = 0
  // Hidden platforms go last, so finding one moves nothing else.
  return new Map([...PLATFORMS].sort((a, b) => Number(!!a.hidden) - Number(!!b.hidden)).map((p, i) => {
    const at = { x, z: [0, 0.6, 0.25][i % 3] }
    x += p.w + STRIP_GAP
    return [p.key, at]
  }))
})()

/** A place on the strip: x along it, z above its ground. The strip's version of `walkPoint`. */
export function stripPoint(key: RouteKey, progress = 0): Vec3 {
  const p = platform(key)
  const at = STRIP_AT.get(key) as { x: number; z: number }
  const w = walkPoint(p, progress)
  return { x: at.x + w.x - p.x, y: 0, z: at.z + w.z - p.z }
}

function drawStrip(ctx: CanvasRenderingContext2D, frame: Frame, look: Palette): void {
  const { width, height, unit: u, camera, character, found } = frame
  const paintOf = painter(frame, look)
  const ground = height / 2 + camera.z * u
  const rect = (x: number, z: number, w: number, h: number, style: string, drift = 1) => {
    const left = (x - camera.x * drift) * u + width / 2
    if (left > width || left + w * u < 0) return
    ctx.fillStyle = style
    ctx.fillRect(left, ground - (z + h) * u, w * u, h * u)
  }

  // Two far layers, drifting slower: towers, then an arcade.
  const far = css(mix(look.skyBottom, look.left, 0.3))
  const middle = css(mix(look.skyBottom, look.left, 0.62))
  const across = width / u
  const eachVisible = (drift: number, every: number, fn: (i: number, x: number) => void) => {
    const mid = camera.x * drift
    for (let i = Math.floor((mid - across) / every); i <= Math.ceil((mid + across) / every); i++) fn(i, i * every)
  }
  eachVisible(0.2, 5, (i, x) => {
    const h = 9 + (((i * 7) % 5) + 5) % 5
    rect(x, -8, 2.2, h + 8, far, 0.2)
    rect(x + 0.4, h, 1.4, 1, far, 0.2)
    rect(x + 0.9, h + 1, 0.4, 0.9, far, 0.2)
  })
  eachVisible(0.5, 3, (_, x) => {
    rect(x, 3.6, 3.05, 0.5, middle, 0.5)
    rect(x, -8, 0.7, 11.6, middle, 0.5)
    rect(x + 0.7, 3.1, 0.35, 0.5, middle, 0.5)
    rect(x + 2.65, 3.1, 0.35, 0.5, middle, 0.5)
  })

  const keys = [...STRIP_AT.keys()].filter((k) => shown([k], found))
  keys.forEach((key, i) => {
    const p = platform(key)
    const at = STRIP_AT.get(key) as { x: number; z: number }
    const mine = elevation(key)
    const next = keys[i + 1]
    if (next) {
      // The bridge on to the next one.
      const paint = paintOf({ ...mine[0], owner: [key, next] })
      const x = at.x + p.w
      rect(x, 0.1, STRIP_GAP, 0.26, paint.left.trim)
      rect(x, -0.08, STRIP_GAP, 0.18, paint.left.path)
      rect(x + STRIP_GAP / 2 - 0.4, -0.3, 0.8, 0.22, paint.left.path)
      rect(x + STRIP_GAP / 2 - 0.2, -4, 0.4, 3.7, paint.left.root1)
    }
    for (const s of mine) {
      const paint = paintOf(s)
      const x = at.x + s.x - p.x
      const z = at.z + s.z - p.z
      rect(x, z, s.w, s.h, paint.left[s.tone])
      for (const d of s.decals) if (d.face === 'left') rect(x + d.a, z + d.b, d.w, d.h, paint.decal.left[d.tone])
    }
  })
  if (character) drawWalker(ctx, (character.x - camera.x) * u + width / 2, ground - character.z * u, u, look, { quiet: frame.quiet, flat: true })
}

const ELEVATIONS = new Map<RouteKey, Solid[]>()
/** One platform's boxes from back to front. */
function elevation(key: RouteKey): Solid[] {
  let mine = ELEVATIONS.get(key)
  if (!mine) {
    mine = solids().filter((s) => s.owner.length === 1 && s.owner[0] === key).sort((a, b) => a.y + a.d - (b.y + b.d))
    ELEVATIONS.set(key, mine)
  }
  return mine
}

export function drawWorld(ctx: CanvasRenderingContext2D, frame: Frame): void {
  ctx.clearRect(0, 0, frame.width, frame.height)
  const look = blend(frame.weights ?? { [chapterOf(frame.at)]: 1 })
  if (!frame.mini) drawSky(ctx, frame, look)
  if (frame.mode === 'strip') drawStrip(ctx, frame, look)
  else drawIso(ctx, frame, look)
}
