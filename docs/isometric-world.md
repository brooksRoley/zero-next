# The isometric world

Design note, 2026-12-25. Brooks's brief: turn brooksroley.com into a Monument Valley-style isometric
platformer, where the sitemap is a level you walk through. The canvas is the world; the DOM on top of it is
the content. This note translates that brief to this codebase. Where the two disagreed, the decision is here.

## Decisions

| # | The brief said | We do | Why |
|---|---|---|---|
| 1 | PixiJS, and also "no WebGL" | Canvas 2D, no new dependency | PixiJS 8 draws through WebGL or WebGPU. A few hundred flat quads redrawn only while moving don't need it. |
| 2 | Edges at 30°, 120°, 90°; `rotateX(60deg) rotateZ(45deg)` | One projection in `src/lib/world/iso.ts`: edges at 30°, 150° and 90° | That CSS transform gives 26.6° edges, not 30°, and 120° isn't an isometric axis. A test measures every edge. |
| 3 | `/projects/*`, `/tools/*`, `/posts/*` | Chapters follow what a page *is*, from `src/lib/routes.ts` | There is no `/projects`, and most `/posts/*` pages are games. |
| 4 | Never a dark hue | Reading pages go light. Games and app tools keep their dark interior as a **stage** set into the world | Their boards and colours are tuned and contrast-tested on the house dark. Repainting some 25 games is a different project. |
| 5 | No rounded corners, only 30° edges | Strict for everything the canvas draws and for the depth faces of cards. Text panels keep a level, square front face | Slanted body text can't be read. |
| 6 | Replace the nav bar | Quick links stay visible beside the minimap, in the same order | A recruiter must reach the resume in one click. The map adds to that and never stands in front of it. |
| 7 | 200–300ms walk, camera pan | Hop uses `DURATION.ui` (250ms), pan uses `DURATION.enter` (500ms) with `EASING.weighted` | House motion tokens; `motionTokens.test.ts` allows no others. |
| 8 | Statically exportable | Every page stays prerendered as it is; the canvas mounts on the client | The site has API routes and a proxy, so a literal static export was never possible. |
| 9 | Content unchanged | No copy edits. The home page keeps its zones and words; they become floors of one structure | |
| 10 | Optional sound | Left out | Optional in the brief, and nobody has asked to hear it. |

**What this replaces.** The home page's drawn sea and its day/night toggle (2026-12-01) go: a night theme
breaks "never dark". Open PR 134 adds a zone to that sea and would need a rewrite after this merges.

## Shape

    _app.tsx
      WorldProvider      route + scroll → worldStore; sets data-chapter and data-surface
        WorldCanvas      fixed, behind everything, aria-hidden; one draw when still
        WorldNav         the real <nav>: quick links, minimap, level select
        .world-content   the page

- **Surfaces** (`surfaceFor`): `page` (light, the world shows through), `stage` (dark interior framed by the
  world), `plain` (login, admin and unfinished pages: no world, exactly as before).
- **Colour.** Tailwind's `ink` and `brass` read CSS variables. On a `page` surface the chapter swaps the ramp, so
  `text-ink-100` becomes dark text on a light ground without editing each file. Off it, values are unchanged.
- **Level** (`level.ts`). Every internal route has exactly one platform. A test fails when a new route has none.
- **State** (`store.ts`). A tiny external store. Scroll progress never re-renders React.

## Non-negotiables

1. WCAG AA for every text colour against the lightest and darkest ground it can sit on, by test.
2. Tab and Enter reach every destination. Canvas and character are `aria-hidden`. Escape closes the level select
   and returns focus.
3. No animation frame is requested while nothing moves. Reduced motion: no hop, no pan, the end state at once.
4. The character is on a platform and visible (in the world or the minimap) on every `page` and `stage` route.
5. Hidden platforms are extras. Nothing a visitor needs is ever behind one.
6. Without JavaScript, every page still reads and links.
7. All existing guards stay green. A test may change only where it pins something decided above, and says so.

## Walking, and the lanterns (2026-12-25, after Brooks played it)

Left or Right on a reading page sets the page aside and hands the arrows to the character (`roam.ts` is the
rules, `WorldWalk.tsx` the controls, `WorldCanvas.tsx` the motion). Up and Down keep scrolling until then, and
pages with their own keys (games, tools) never lose them: there, and on phones, a walk starts from "Walk it" in the map.

- **The game.** Every platform has a lantern. Reaching it lights it, for good, in this browser. All 31 open the
  hidden path. It is an excuse to see the whole site, so there is no timer, score or way to lose.
- **Steering.** The character can't leave the paths. A held arrow follows bends; it only chooses at junctions,
  where each platform's arrows are shared out so that every exit has its own. The opposite arrow always goes back. `roam.test.ts`
  proves every lantern can be reached one arrow at a time: testing with diagonals once hid a corner nobody could leave.
- **Measured** as the game `lanterns` (`game_start` at the first new lantern, `game_end` with the number lit). A walk that lights nothing
  new is not counted.

## Phases

1. Visual system: tokens, chapters, overlay, vignette, `IsoCard`.
2. Platformer layer: level, canvas, character, camera, HUD, level select.
3. Scroll as traversal: page progress moves the character down its platform's floors.
4. Polish: hidden platforms, the phone strip.

## Ownership while building

| Expert | Files |
|---|---|
| Colour and surfaces | `tailwind.config.js`, `globals.css`, `chapters.ts`, `IsoCard.tsx`, `ART_DIRECTION.md` |
| Level and renderer | `iso.ts`, `level.ts`, `draw.ts`, `WorldCanvas.tsx` |
| Navigation and access | `store.ts`, `WorldProvider.tsx`, `WorldNav.tsx`, `_app.tsx`, `NavHeader.jsx` |
| Home | `index.tsx`, `deepDive.ts`, `DepthGauge.tsx` |
| Pages | resume, work, contact, basketball, theater, case studies, 404 |

## Before it can merge

- Brooks looks at it on a laptop and a phone. Whether it helps or hurts a one-minute recruiter visit is his call.
- Lighthouse on `/` and `/resume` is no worse than main.
