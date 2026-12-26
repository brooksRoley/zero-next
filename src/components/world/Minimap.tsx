import { useEffect, useRef } from 'react'
import type { RouteKey } from 'src/lib/routes'
import { drawWorld } from 'src/lib/world/draw'
import { prismFaces, project, type Pt, type Vec3 } from 'src/lib/world/iso'
import { isHidden, platform, PLATFORMS, standingPoint, type Platform } from 'src/lib/world/level'
import { getWorld, useWorld } from 'src/lib/world/store'

// Still pictures of the world: the minimap in the nav bar and the map in the
// level select. Decoration only (aria-hidden); every destination is a link
// elsewhere. Each redraws when the character changes platform or floor, or a
// hidden platform is found, and never on a timer.

const DPR = 2

type View = { camera: Vec3; unit: number }

/** The platforms a visitor may see: everything that isn't hidden, plus what they found. */
export function visiblePlatforms(found: readonly RouteKey[]): Platform[] {
  return PLATFORMS.filter((p) => !p.hidden || found.includes(p.key))
}

const outline = (p: Platform): Pt[] => {
  const { top, left, right } = prismFaces(p)
  // Round the silhouette: far corner, right shoulder, right foot, near foot, left foot, left shoulder.
  return [top[0], top[1], right[3], right[2], left[3], top[3]]
}

/** The view that fits every visible platform into a picture of this size. */
export function overview(platforms: readonly Platform[], width: number, height: number): View {
  const points = platforms.flatMap(outline)
  const xs = points.map((p) => p.x)
  const ys = points.map((p) => p.y)
  const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  // Room for the character's head and the platform edges.
  const unit = Math.min(width / (right - left + 4), height / (bottom - top + 4))
  // The ground-level grid point that projects to the middle: iso.ts, inverted at z = 0.
  const across = (left + right) / Math.sqrt(3)
  const down = top + bottom
  return { camera: { x: (down + across) / 2, y: (down - across) / 2, z: 0 }, unit }
}

/** A platform's silhouette inside a picture, as percentages, for the level select's pointer targets. */
export function hotspot(p: Platform, view: View, width: number, height: number) {
  const centre = project(view.camera, view.unit)
  const points = outline(p).map((q) => ({
    x: width / 2 + q.x * view.unit - centre.x,
    y: height / 2 + q.y * view.unit - centre.y,
  }))
  const x = Math.min(...points.map((q) => q.x))
  const y = Math.min(...points.map((q) => q.y))
  const w = Math.max(...points.map((q) => q.x)) - x
  const h = Math.max(...points.map((q) => q.y)) - y
  const pct = (n: number, of: number) => `${((n / of) * 100).toFixed(2)}%`
  return {
    left: pct(x, width),
    top: pct(y, height),
    width: pct(w, width),
    height: pct(h, height),
    clipPath: `polygon(${points.map((q) => `${pct(q.x - x, w)} ${pct(q.y - y, h)}`).join(', ')})`,
  }
}

type Props = {
  width: number
  height: number
  /** Given: draw this view. Left out: follow the character. */
  view?: View
  className?: string
}

export default function Minimap({ width, height, view, className = '' }: Props) {
  const ref = useRef<HTMLCanvasElement>(null)
  // On a walk, the last platform reached; otherwise the page they are on.
  const page = useWorld((s) => s.at)
  const walking = useWorld((s) => s.walking)
  const near = useWorld((s) => s.near)
  const passed = useRef<RouteKey | null>(null)
  passed.current = walking ? near ?? passed.current : null
  const at = passed.current ?? page
  const lit = useWorld((s) => s.lit)
  const found = useWorld((s) => s.found)
  // The height of the ledge the character stands on: changes per floor, not per scroll frame.
  const ledge = useWorld((s) => (s.at ? standingPoint(platform(s.at), s.progress).z : 0))

  useEffect(() => {
    const ctx = ref.current?.getContext('2d')
    if (!ctx) return
    const character = at ? standingPoint(platform(at), at === page && !walking ? getWorld().progress : 0) : null
    const fit = view ?? overview(visiblePlatforms(found), width, height)
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0)
    drawWorld(ctx, {
      width,
      height,
      // Following: close enough to tell one platform from the next.
      unit: view ? fit.unit : Math.max(fit.unit, 2.2),
      camera: view ? fit.camera : (character ?? fit.camera),
      character,
      at,
      lit,
      found: found.filter(isHidden),
      mode: 'iso',
      mini: true,
    })
  }, [at, page, walking, lit, found, ledge, view, width, height])

  return <canvas ref={ref} aria-hidden="true" width={width * DPR} height={height * DPR} className={className} />
}
