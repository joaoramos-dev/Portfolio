import { describe, expect, it } from 'vitest'
import { createFilament, createLooseContact, filamentTint, sampleSteps } from '../../src/lib/math/filament.js'
import { BOOT_LAMP_SUPPLY, BOOT_TIMELINE, LAMP_FAULT } from '../../src/config/boot.js'

const FRAME = 1 / 60

/** Deterministic random numbers (mulberry32). */
function seededRandom(seed) {
  let state = seed
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Start times of every drop in a supply sampled once per frame. */
function dipTimes(supply) {
  const times = []
  supply.forEach((value, frame) => {
    if (frame > 0 && value < supply[frame - 1]) times.push(frame * FRAME)
  })
  return times
}
const mostDipsInOneSecond = (times) =>
  Math.max(0, ...times.map((start) => times.filter((time) => time >= start && time < start + 1).length))

const bootSupply = Array.from({ length: 120 }, (_, frame) => sampleSteps(BOOT_LAMP_SUPPLY, frame * FRAME))
const contactSupply = (seed, seconds) => {
  const next = createLooseContact(LAMP_FAULT, seededRandom(seed))
  return Array.from({ length: seconds * 60 }, () => next(FRAME))
}

describe('filament', () => {
  it('settles at full light on full supply and at none without supply', () => {
    const filament = createFilament()
    expect(filament.step(1, 5)).toBeCloseTo(1)
    expect(filament.step(0, 5)).toBeCloseTo(0)
  })

  it('heats faster than it cools', () => {
    const temperature = (light) => light ** (1 / 5)
    const heated = temperature(createFilament(0).step(1, 0.05))
    const cooled = 1 - temperature(createFilament(1).step(0, 0.05))
    expect(heated).toBeGreaterThan(cooled)
  })

  it('gives the same light whatever the frame rate', () => {
    const fast = createFilament()
    for (let index = 0; index < 4; index += 1) fast.step(1, 0.01)
    expect(fast.step(1, 0.01)).toBeCloseTo(createFilament().step(1, 0.05))
  })

  it('turns redder as it dims and keeps the baked colour at full power', () => {
    expect(filamentTint(1)).toEqual([1, 1, 1])
    expect(filamentTint(0)).toEqual([0, 0, 0])
    const [red, green, blue] = filamentTint(0.3)
    expect(red).toBeGreaterThan(green)
    expect(green).toBeGreaterThan(blue)
  })
})

describe('lamp supply (config/boot.js)', () => {
  it('the boot flicker is sorted, starts dead and ends fully on before the next step', () => {
    const times = BOOT_LAMP_SUPPLY.map(([time]) => time)
    expect(times).toEqual([...times].sort((a, b) => a - b))
    expect(BOOT_LAMP_SUPPLY[0]).toEqual([0, 0])
    expect(BOOT_LAMP_SUPPLY.at(-1)[1]).toBe(1)
    const start = (name) => BOOT_TIMELINE.find(({ step }) => step === name).at / 1000
    expect(times.at(-1)).toBeLessThan(start('lamp-on') - start('lamp-flicker'))
  })

  it('never dips more than three times in any second', () => {
    expect(mostDipsInOneSecond(dipTimes(bootSupply))).toBeLessThanOrEqual(3)
    for (let seed = 1; seed <= 20; seed += 1) {
      const dips = dipTimes(contactSupply(seed, 300))
      expect(dips.length).toBeGreaterThan(0)
      expect(mostDipsInOneSecond(dips)).toBeLessThanOrEqual(3)
    }
  })

  it('the loose contact is steady almost all the time and stays within 0..1', () => {
    const supply = contactSupply(7, 600)
    expect(supply.filter((value) => value === 1).length / supply.length).toBeGreaterThan(0.95)
    expect(Math.min(...supply)).toBeGreaterThanOrEqual(0)
    expect(Math.max(...supply)).toBe(1)
  })
})
