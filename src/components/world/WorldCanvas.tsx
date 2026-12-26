import { useEffect, useRef } from 'react'
import { prefersReducedMotion } from 'src/lib/motion'
import { ROUTES, type RouteKey } from 'src/lib/routes'
import { DURATION, EASING } from 'src/lib/ui/tactile'
import { anchorFor, cameraFor, curve, isCrowded, remaining, STRIP_BELOW, unitFor, type Shift } from 'src/lib/world/camera'
import { CHAPTERS, surfaceFor, type ChapterId } from 'src/lib/world/chapters'
import { drawWorld, stripPoint } from 'src/lib/world/draw'
import type { Vec3 } from 'src/lib/world/iso'
import { platform, standingPoint, walkPoint } from 'src/lib/world/level'
import { pointAlong, walkBetween } from 'src/lib/world/path'
import { advance, LANTERNS, platformAt, roamFrom, roamGraph, roamPoint, steer, type Roamer } from 'src/lib/world/roam'
import { getWorld, light, reveal, setWorld, subscribe, type WorldState } from 'src/lib/world/store'

const ease = curve(EASING.weighted)
const CHAPTER_IDS = Object.keys(CHAPTERS) as ChapterId[]
const HOP = 0.3
/** Walking pace, in grid units a second, and the beat taken on reaching a platform. */
const PACE = 8.5
const REST_MS = 260

type Walk = { points: Vec3[]; start: number; from: RouteKey }

/**
 * The fixed world behind every page. Decoration: the nav and the page carry
 * everything it shows. It draws once per change and asks for a frame only while
 * something is moving. A page with no platform gets no world.
 */
export default function WorldCanvas() {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext?.('2d')
    if (!canvas || !ctx) return

    let raf = 0
    let last: WorldState = getWorld()
    let shifts: Shift[] = []
    let walk: Walk | null = null
    let [width, height] = [0, 0]
    // Arrow-key walking: where the character is, when it last moved, when it may
    // move on, and when it last left the ground.
    let roamer: Roamer | null = null
    let stepped = 0
    let resting = 0
    let hopped = -Infinity
    let shown: number[] = []
    let lastNear: RouteKey = 'home'
    let drawn: Roamer | null = null

    // Walking always uses the full world: the strip has no paths to steer on.
    const strip = () => width < STRIP_BELOW && !roamer
    const unitNow = () => (roamer ? Math.max(26, unitFor(width, height)) : unitFor(width, height))

    const stand = (key: RouteKey, progress: number): Vec3 =>
      strip() ? stripPoint(key, progress) : (prefersReducedMotion() ? standingPoint : walkPoint)(platform(key), progress)

    /** Camera, then palette, for the character at rest on a platform. */
    const target = (key: RouteKey, progress: number): number[] => {
      if (roamer) {
        const camera = cameraFor(roamPoint(roamGraph(last.found), roamer), { x: width / 2, y: height * 0.5 }, width, height, unitNow())
        return [camera.x, camera.y, camera.z, ...CHAPTER_IDS.map((id) => Number(platform(key).chapter === id))]
      }
      const anchor = anchorFor(width, height, surfaceFor(ROUTES[key].href), progress)
      const unit = unitFor(width, height)
      const point = stand(key, progress)
      const camera = strip()
        ? { x: point.x + (width / 2 - anchor.x) / unit, y: 0, z: (anchor.y - height / 2) / unit }
        : cameraFor(point, anchor, width, height, unit)
      return [camera.x, camera.y, camera.z, ...CHAPTER_IDS.map((id) => Number(platform(key).chapter === id))]
    }

    const walker = (key: RouteKey, progress: number, now: number): Vec3 => {
      const t = walk ? (now - walk.start) / DURATION.ui : 1
      if (!walk || t >= 1) return stand(key, progress)
      const p = pointAlong(walk.points, ease(t))
      return { ...p, z: p.z + Math.abs(Math.sin(t * Math.PI * 3)) * HOP }
    }

    /** Puts what is on screen now at the start of a new pan. */
    const panFrom = (from: number[], to: number[], now: number) => {
      shifts = from.length && !prefersReducedMotion() ? [{ delta: to.map((n, i) => from[i] - n), start: now }] : []
    }

    const reach = (key: RouteKey) => {
      light(key)
      const { lit } = getWorld()
      if (LANTERNS.every((k) => lit.includes(k))) reveal('luminousFlow')
    }

    /** One frame of walking. The store hears about it only when the platform underfoot changes. */
    const stroll = (now: number) => {
      if (!roamer) return
      const { heading, found, near } = last
      const graph = roamGraph(found)
      // A frame's clock can read a little earlier than the key press or resize before it.
      const dt = Math.max(1, Math.min(50, now - stepped)) / 1000
      stepped = now
      if ((!heading.x && !heading.y) || now < resting) return
      let went = advance(graph, roamer, heading, PACE * dt)
      if (prefersReducedMotion()) {
        // No travel to watch: straight to the next platform, one per key press.
        for (let i = 0; i < 400 && went.moved && !went.arrived; i++) went = advance(graph, went.roamer, heading, 1)
        resting = Infinity
      }
      const was = near ?? lastNear
      roamer = went.roamer
      const under = platformAt(graph, roamer)
      if (under) {
        if (platform(under).chapter !== platform(was).chapter) {
          const cam = target(under, 0)
          shifts = [...shifts, { delta: cam.map((n, i) => (i < 3 ? 0 : Number(platform(was).chapter === CHAPTER_IDS[i - 3]) - n)), start: now }]
        }
        lastNear = under
      }
      if (went.arrived && went.arrived !== was && !prefersReducedMotion()) resting = now + REST_MS
      if (under !== near) {
        setWorld({ near: under })
        if (under) reach(under)
      }
    }

    const draw = (now: number) => {
      raf = 0
      stroll(now)
      const { progress, found, lit } = last
      const at = roamer ? lastNear : last.at
      if (!at) return
      shifts = shifts.filter((s) => now - s.start < DURATION.enter)
      if (walk && now - walk.start >= DURATION.enter) walk = null
      const base = target(at, progress)
      const unit = unitNow()
      const surface = surfaceFor(ROUTES[at].href)
      shown = remaining(shifts, now, DURATION.enter, ease, base.length).map((n, i) => n + base[i])
      const [x, y, z, ...mix] = shown
      const up = (now - hopped) / DURATION.enter
      const body = roamer ? roamPoint(roamGraph(found), roamer) : walker(at, progress, now)
      const striding = !!roamer && !!(last.heading.x || last.heading.y) && now >= resting
      drawWorld(ctx, {
        width,
        height,
        unit,
        camera: { x, y, z },
        character: up < 1 ? { ...body, z: body.z + Math.sin(up * Math.PI) * 1.1 } : striding ? { ...body, z: body.z + Math.abs(Math.sin(now / 90)) * 0.1 } : body,
        at,
        found,
        mode: strip() ? 'strip' : 'iso',
        weights: Object.fromEntries(CHAPTER_IDS.map((id, i) => [id, mix[i]])),
        from: walk?.from,
        arrived: walk ? ease((now - walk.start) / DURATION.enter) : 1,
        lit,
        won: LANTERNS.every((k) => lit.includes(k)),
        quiet: !roamer && isCrowded(width, unit, anchorFor(width, height, surface, progress), surface),
      })
      // Held at a dead end, there is nothing to draw until the arrows change.
      const waiting = now < resting && resting !== Infinity && !!(last.heading.x || last.heading.y)
      const still = !!roamer && striding && drawn === roamer
      drawn = roamer
      if (shifts.length || walk || up < 1 || waiting || (striding && !still)) schedule()
    }

    const schedule = () => {
      if (!raf && !document.hidden) raf = requestAnimationFrame(draw)
    }

    const settle = () => {
      shifts = []
      walk = null
    }

    const travel = (from: RouteKey, to: RouteKey, before: WorldState, after: WorldState) => {
      const now = performance.now()
      const start = walker(from, before.progress, now)
      const [was, is] = [target(from, before.progress), target(to, after.progress)]
      shifts = [...shifts, { delta: was.map((n, i) => n - is[i]), start: now }]
      const way = strip() ? [stripPoint(to)] : walkBetween(from, to, after.found).slice(1)
      walk = { points: [start, ...way], start: now, from }
    }

    const onWorld = () => {
      const [before, after] = [last, getWorld()]
      last = after
      const now = performance.now()
      if (after.walking !== before.walking) {
        const flat = strip()
        const from = roamer && roamPoint(roamGraph(before.found), roamer)
        settle()
        roamer = after.walking && after.at ? roamFrom(roamGraph(after.found), after.at) : null
        if (roamer && after.at) {
          lastNear = after.at
          stepped = now
          resting = 0
          reach(after.at)
        }
        if (after.at) {
          if (flat === strip()) panFrom(shown, target(after.at, after.progress), now)
          // Went in at the platform they walked to: the last few steps are a walk too.
          const home = stand(after.at, after.progress)
          if (from && !strip() && lastNear === after.at && !prefersReducedMotion()) walk = { points: [from, home], start: now, from: after.at }
          schedule()
        }
        return
      }
      if (roamer) {
        if (after.heading !== before.heading) {
          stepped = now
          if (prefersReducedMotion()) resting = 0
          if (after.heading.x || after.heading.y) roamer = steer(roamGraph(after.found), roamer, after.heading)
          drawn = null
        }
        if (after.hops !== before.hops && now - hopped > DURATION.enter && !prefersReducedMotion()) hopped = now
        // The page under a walk can change (they pressed Enter); the walk ends itself after that.
        schedule()
        return
      }
      if (after.lit !== before.lit && after.at === before.at) return schedule()
      if (after.at !== before.at) {
        if (before.at && after.at && !prefersReducedMotion()) travel(before.at, after.at, before, after)
        else settle()
        if (!after.at) {
          cancelAnimationFrame(raf)
          raf = 0
          ctx.clearRect(0, 0, width, height)
          return
        }
      } else if (after.progress === before.progress && after.found === before.found) return
      if (after.at) schedule()
    }

    const measure = () => {
      const [w, h] = [canvas.clientWidth || window.innerWidth, canvas.clientHeight || window.innerHeight]
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const [pw, ph] = [Math.round(w * dpr), Math.round(h * dpr)]
      if (w === width && h === height && canvas.width === pw && canvas.height === ph) return
      // Crossing between the strip and the world changes what the camera's numbers mean.
      if (w < STRIP_BELOW !== strip()) settle()
      ;[width, height] = [w, h]
      ;[canvas.width, canvas.height] = [pw, ph]
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      if (last.at) {
        // Resizing cleared the canvas, so paint now rather than flash.
        cancelAnimationFrame(raf)
        draw(performance.now())
      }
    }

    const onVisibility = () => {
      if (document.hidden) {
        cancelAnimationFrame(raf)
        raf = 0
      } else if (last.at) schedule()
    }

    measure()
    const unsubscribe = subscribe(onWorld)
    window.addEventListener('resize', measure)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      cancelAnimationFrame(raf)
      unsubscribe()
      window.removeEventListener('resize', measure)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [])

  return <canvas ref={ref} aria-hidden="true" className="world-canvas" />
}
