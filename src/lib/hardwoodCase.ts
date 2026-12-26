// The words on /games/hardwood. The page leads with how and why to play
// (Brooks, 2026-12-25: "a better explainer about how and why to play rather
// than how it's built"); the build notes sit at the bottom for whoever wants them.
//
// Every rule below comes from BballTactics `client/game/economy.js`,
// `howToPlay.js` and `schemes.json` at the commit in public/hardwood/SOURCE_COMMIT.txt.
// Re-check them when public/hardwood/ is rebuilt. The sizes are checked against
// the shipped files by __tests__/hardwoodCase.test.ts, so a rebuild that changes
// them fails until this file is updated.

export const SOURCE = {
  game: 'https://github.com/brooksRoley/BballTactics',
  engine: 'https://github.com/brooksRoley/shared-core',
  launcher: 'https://github.com/brooksRoley/BballTactics/tree/main/launcher',
  backend: 'https://github.com/brooksRoley/zero-next/tree/main/src/pages/api/bball',
} as const

export type Layer = { name: string; stack: string; body: string; source: string }

export const LAYERS: Layer[] = [
  {
    name: 'Simulation',
    stack: 'C++17 → WebAssembly (Emscripten, embind)',
    body: 'Movement, shot odds under a contest, team bonuses and the round itself run here. The shop and economy are JavaScript, in the client.',
    source: SOURCE.engine,
  },
  {
    name: 'Client',
    stack: 'Vue 3 · PixiJS 8 · Vite',
    body: 'Vue runs the shop, the board and the menus. PixiJS draws the court every frame from the engine’s state.',
    source: SOURCE.game,
  },
  {
    name: 'Ghost boards',
    stack: 'Next.js API routes · Postgres',
    body: 'The teams you play are boards other people saved, or a built-in team when a round has none yet. This site’s /api/bball routes store them and hand you one each round.',
    source: SOURCE.backend,
  },
  {
    name: 'Launcher',
    stack: 'Electron · React · TypeScript',
    body: 'A desktop app that installs, patches and rolls back the game. It downloads only the pieces of a file that changed, checks each one, and picks up where it left off if an update is cut short.',
    source: SOURCE.launcher,
  },
]

/** Bytes, raw and gzipped (gzip -9), measured from public/hardwood/ on 2026-12-19 (BballTactics b26045d). */
export type Measure = { label: string; file: string; raw: number; gzip: number; note: string }

export const BUNDLE: Measure[] = [
  { label: 'C++ engine', file: 'engine.wasm', raw: 241_070, gzip: 91_095, note: 'The whole simulation.' },
  { label: 'Engine glue', file: 'engine.js', raw: 90_452, gzip: 24_282, note: 'Emscripten’s loader and the embind bindings.' },
  { label: 'Game client', file: 'assets/index-IQKcP2LU.js', raw: 583_581, gzip: 198_525, note: 'Vue, PixiJS core and the game UI.' },
  { label: 'WebGL renderer', file: 'assets/WebGLRenderer-pLq7bsRf.js', raw: 72_238, gzip: 19_619, note: 'Split out: loaded only when PixiJS picks WebGL. The WebGPU and Canvas renderers are separate chunks too.' },
]

export const LAUNCHER_UPDATE = {
  changedKB: 16,
  totalMB: 1.07,
  note: 'Measured on a test run of the real game. A bad chunk boundary once turned that into 160 KB, and a test now catches it.',
}

export const NOT_MEASURED = 'frame time on a mid-range phone, and how long until you can first click.'

/** Your first run, in the order you'll do it. */
export const FIRST_RUN: [string, string][] = [
  ['Press Run It', 'Your first round is guided. Coach Miller walks you through the shop and the court.'],
  ['Buy players', 'The shop shows five each round. Tap one to buy it. You start with 10 gold, and a reroll costs 2.'],
  ['Put them on the court', 'Drag or tap them onto the 5×5 grid. You get three spots at first, four in round 3 and all five from round 5. Where they stand is where they start.'],
  ['Call the play', 'Pick an offense and lock in. Then you get a look at the team you’re playing and pick a defense for them.'],
  ['Watch it play out', 'Your players run the game on their own. Win and you move on. Lose and it costs 8 to 20 of your 100 HP, depending on how badly.'],
]

/** Small things that change how you play. */
export const TIPS: string[] = [
  'Gold you don’t spend earns interest: 1 for every 10 you hold, up to 5 a round. Win or loss streaks pay extra too.',
  'Three copies of the same player merge into a two-star version with much better stats.',
  'Two players from the same NBA team get a bonus. So do three good shooters on the floor together.',
  'Selling a player gives back everything you paid, so trying things out is cheap.',
]

/** The other ways in, from the game's own menu. */
export const MODES: [string, string][] = [
  ['Shootaround', 'Pick any five and watch them scrimmage. No HP, no gold, nothing to lose.'],
  ['Film Room', 'Coach Miller’s daily tactics puzzles, for practicing reads without risking a run.'],
  ['Full Court', 'The same players, live, and you control one. On a computer: right-click to move, left-click to pass, Space to shoot, Q W E R for abilities. On a phone: tap to move, tap a teammate to pass.'],
]

export const kb = (bytes: number) => `${Math.round(bytes / 1000)} KB`
