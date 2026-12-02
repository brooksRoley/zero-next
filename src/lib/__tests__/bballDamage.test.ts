import { describe, expect, it } from 'vitest'
import { MAX_LOSS_DAMAGE, MIN_LOSS_DAMAGE, lossDamage } from 'src/lib/bballDamage'

describe('lossDamage (Hardwood HP per lost round)', () => {
  it('scales with the margin: 8 for one point, 2 more per point, capped at 20', () => {
    expect(lossDamage(1, false)).toBe(8)
    expect(lossDamage(2, false)).toBe(10)
    expect(lossDamage(4, false)).toBe(14)
    expect(lossDamage(6, false)).toBe(18)
    expect(lossDamage(7, false)).toBe(MAX_LOSS_DAMAGE)
    expect(lossDamage(99, false)).toBe(MAX_LOSS_DAMAGE)
  })

  it('charges the minimum for an overtime loss or a tie that counts as a loss', () => {
    expect(lossDamage(3, true)).toBe(MIN_LOSS_DAMAGE)
    expect(lossDamage(0, false)).toBe(MIN_LOSS_DAMAGE)
    expect(lossDamage(-4, false)).toBe(MIN_LOSS_DAMAGE)
  })

  it('falls back to the old flat 20 when an older client sends no margin', () => {
    expect(lossDamage(undefined, undefined)).toBe(20)
    expect(lossDamage('5', false)).toBe(20)
    expect(lossDamage(2.5, false)).toBe(20)
  })
})

// Exploit ceiling. `margin` and `overtime` are reported by the client, so a
// forged request can pick whichever the server charges least. These tests pin
// down how much a forger gains, so changing the damage numbers is a visible,
// deliberate trade rather than an accident.
// The run constants live in api/bball/run/start.ts (health 100) and
// api/bball/match/resolve.ts (MAX_ROUNDS 10); they are mirrored here.
describe('lossDamage exploit ceiling (client-reported margin)', () => {
  const START_HEALTH = 100
  const MAX_ROUNDS = 10

  // Every kind of value a hostile client could put in the JSON body.
  const hostile: unknown[] = [
    undefined, null, NaN, Infinity, -Infinity, -1e9, -1, 0, 1, 1.5, 7, 1e9,
    Number.MAX_SAFE_INTEGER, Number.MIN_SAFE_INTEGER, '', '1', '0', 'overtime',
    true, false, [], [1], {}, { margin: 1 },
  ]

  it('never charges less than the minimum or more than the cap, for any input', () => {
    for (const margin of hostile) {
      for (const overtime of hostile) {
        const d = lossDamage(margin, overtime)
        expect(Number.isInteger(d)).toBe(true)
        expect(d).toBeGreaterThanOrEqual(MIN_LOSS_DAMAGE)
        expect(d).toBeLessThanOrEqual(MAX_LOSS_DAMAGE)
      }
    }
  })

  it('only the literal boolean true counts as overtime', () => {
    expect(lossDamage(50, 'true')).toBe(MAX_LOSS_DAMAGE)
    expect(lossDamage(50, 1)).toBe(MAX_LOSS_DAMAGE)
    expect(lossDamage(50, [true])).toBe(MAX_LOSS_DAMAGE)
    expect(lossDamage(50, true)).toBe(MIN_LOSS_DAMAGE)
  })

  it('a forger who reports the cheapest loss every round pays the minimum, and no less', () => {
    const forged = Array.from({ length: MAX_ROUNDS }, () => lossDamage(1, true))
    expect(forged.every((d) => d === MIN_LOSS_DAMAGE)).toBe(true)
    // Known ceiling: losing all 10 rounds with forged margins costs 80 of 100
    // HP, so the run survives. An honest worst case (20 a loss) dies in 5.
    const forgedHealth = START_HEALTH - forged.reduce((a, b) => a + b, 0)
    expect(forgedHealth).toBe(20)
    expect(forgedHealth).toBeGreaterThan(0)
  })

  it('an honest worst-case run (no margin, or a blowout) ends in exactly five losses', () => {
    let health = START_HEALTH
    let losses = 0
    while (health > 0) {
      health -= lossDamage(99, false)
      losses++
    }
    expect(losses).toBe(5)
    expect(lossDamage(undefined, undefined)).toBe(MAX_LOSS_DAMAGE)
  })

  it('the forger-versus-honest gap is bounded by the cap minus the minimum per round', () => {
    const gapPerRound = MAX_LOSS_DAMAGE - MIN_LOSS_DAMAGE
    expect(gapPerRound).toBe(12)
    expect(gapPerRound * MAX_ROUNDS).toBe(120)
  })
})
