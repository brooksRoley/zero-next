import { describe, expect, it } from 'vitest'
import { PAD_BUTTONS, STICK_DEADZONE, STICK_LABELS, diffPadInputs, heldPadInputs, padLegend } from '../gamepad'

const pad = (pressed: number[] = [], axes: number[] = [0, 0]) => ({
  buttons: Array.from({ length: 17 }, (_, i) => pressed.includes(i)),
  axes,
})

describe('Cloudfall gamepad bindings', () => {
  it('maps the D-pad and face buttons to the actions the keyboard has', () => {
    expect([...heldPadInputs(pad([14])).values()]).toEqual(['left'])
    expect([...heldPadInputs(pad([15])).values()]).toEqual(['right'])
    expect([...heldPadInputs(pad([13])).values()]).toEqual(['soft'])
    expect([...heldPadInputs(pad([0])).values()]).toEqual(['hard'])
    expect([...heldPadInputs(pad([9])).values()]).toEqual(['pause'])
  })

  it('treats the left stick as a D-pad only past the deadzone', () => {
    expect(heldPadInputs(pad([], [STICK_DEADZONE - 0.01, 0])).size).toBe(0)
    expect([...heldPadInputs(pad([], [-STICK_DEADZONE, 0])).values()]).toEqual(['left'])
    expect([...heldPadInputs(pad([], [0, 0.9])).values()]).toEqual(['soft'])
    expect(heldPadInputs(pad([], [0, -0.9])).size).toBe(0) // up on the stick does not turn: too easy to brush
  })

  it('reports a press once while held and a release once on letting go', () => {
    const none = heldPadInputs(pad())
    const down = heldPadInputs(pad([14]))
    expect(diffPadInputs(none, down).pressed).toEqual([['pad:b14', 'left']])
    expect(diffPadInputs(down, down)).toEqual({ pressed: [], released: [] })
    expect(diffPadInputs(down, none).released).toEqual(['pad:b14'])
  })

  it('lists every bound button in the legend, and lists nothing unbound', () => {
    const listed = padLegend().flatMap((g) => g.rows.flatMap((r) => r.keys))
    const live = [...Object.values(PAD_BUTTONS).map((b) => b.label), ...Object.values(STICK_LABELS), 'A']
    for (const label of live) expect(listed, `"${label}" works but is not in the legend`).toContain(label)
    for (const label of listed) expect(live, `"${label}" is in the legend but does nothing`).toContain(label)
  })

  it('gives every legend row at least one button', () => {
    for (const g of padLegend()) for (const r of g.rows) expect(r.keys.length).toBeGreaterThan(0)
  })
})
