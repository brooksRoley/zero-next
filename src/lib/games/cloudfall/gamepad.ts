/**
 * Cloudfall on a game controller (the Gamepad API's "standard" layout). One table says which
 * button does what; the legend a player reads is built from the same table, so a binding can't
 * work without being listed or be listed without working (`gamepad.test.ts`).
 */
import type { Action, LegendGroup } from './controls'

export type PadCommand = Action | 'pause' | 'restart' | 'start'

export type PadButton = { label: string; command: PadCommand }

/** Standard-mapping button index → what it does. */
export const PAD_BUTTONS: Record<number, PadButton> = {
  0: { label: 'A', command: 'hard' },
  1: { label: 'B', command: 'rotateBack' },
  2: { label: 'X', command: 'rotate' },
  3: { label: 'Y', command: 'hold' },
  4: { label: 'LB', command: 'hold' },
  5: { label: 'RB', command: 'rotate' },
  8: { label: 'Back', command: 'restart' },
  9: { label: 'Start', command: 'pause' },
  12: { label: 'D-pad ↑', command: 'rotate' },
  13: { label: 'D-pad ↓', command: 'soft' },
  14: { label: 'D-pad ←', command: 'left' },
  15: { label: 'D-pad →', command: 'right' },
}

/** The left stick works as a D-pad past this deflection (0 to 1). */
export const STICK_DEADZONE = 0.5

/** Left stick directions, as the same commands the D-pad gives. */
export const STICK_LABELS = { left: 'Stick ←', right: 'Stick →', down: 'Stick ↓' } as const

export type PadSnapshot = { buttons: readonly boolean[]; axes: readonly number[] }

/** Every input held right now, as `id → command`. Ids are stable between frames, so a diff finds presses. */
export function heldPadInputs(pad: PadSnapshot): Map<string, PadCommand> {
  const held = new Map<string, PadCommand>()
  for (const [index, { command }] of Object.entries(PAD_BUTTONS)) {
    if (pad.buttons[Number(index)]) held.set(`pad:b${index}`, command)
  }
  const x = pad.axes[0] ?? 0
  const y = pad.axes[1] ?? 0
  if (x <= -STICK_DEADZONE) held.set('pad:stick-left', 'left')
  if (x >= STICK_DEADZONE) held.set('pad:stick-right', 'right')
  if (y >= STICK_DEADZONE) held.set('pad:stick-down', 'soft')
  return held
}

export type PadDiff = { pressed: [string, PadCommand][]; released: string[] }

/** What changed between two frames. A held button is neither pressed nor released again. */
export function diffPadInputs(prev: ReadonlyMap<string, PadCommand>, next: ReadonlyMap<string, PadCommand>): PadDiff {
  const pressed: [string, PadCommand][] = []
  const released: string[] = []
  for (const [id, command] of next) if (!prev.has(id)) pressed.push([id, command])
  for (const id of prev.keys()) if (!next.has(id)) released.push(id)
  return { pressed, released }
}

const DOES: Record<PadCommand, string> = {
  left: 'Move',
  right: 'Move',
  rotate: 'Turn',
  rotateBack: 'Turn back',
  soft: 'Fall faster',
  hard: 'Drop to bottom',
  hold: 'Hold piece',
  pause: 'Pause',
  restart: 'Start over',
  start: 'Start',
}

/** The controller key, built from the table above. */
export function padLegend(): LegendGroup[] {
  const rows = new Map<string, string[]>()
  for (const { label, command } of Object.values(PAD_BUTTONS)) {
    const does = command === 'start' ? 'Start' : DOES[command]
    rows.set(does, [...(rows.get(does) ?? []), label])
  }
  const stick = ['left', 'right', 'down'] as const
  rows.set('Move', [...(rows.get('Move') ?? []), STICK_LABELS[stick[0]], STICK_LABELS[stick[1]]])
  rows.set('Fall faster', [...(rows.get('Fall faster') ?? []), STICK_LABELS[stick[2]]])
  const play = ['Move', 'Turn', 'Turn back', 'Fall faster', 'Drop to bottom', 'Hold piece']
  const game = ['Pause', 'Start over']
  const pick = (names: string[]) => names.filter((n) => rows.has(n)).map((n) => ({ keys: rows.get(n)!, does: n }))
  return [
    { title: 'Controller: play', rows: pick(play) },
    { title: 'Controller: game', rows: [{ keys: ['A'], does: 'Start' }, ...pick(game)] },
  ]
}
