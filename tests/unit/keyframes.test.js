import { describe, expect, it } from 'vitest'
import { sampleKeyframes } from '../../src/lib/math/keyframes.js'
import { BOOT_LAMP_KEYS, LAMP_CYCLE_SECONDS, LAMP_FLICKER_KEYS } from '../../src/config/boot.js'

const KEYS = [
  [0, 0],
  [1, 10],
  [3, 30],
]

describe('sampleKeyframes', () => {
  it('returns the exact value at every key', () => {
    for (const [time, value] of KEYS) expect(sampleKeyframes(KEYS, time)).toBe(value)
  })

  it('interpolates linearly between neighbouring keys', () => {
    expect(sampleKeyframes(KEYS, 0.5)).toBeCloseTo(5)
    expect(sampleKeyframes(KEYS, 2)).toBeCloseTo(20)
    expect(sampleKeyframes(KEYS, 2.75)).toBeCloseTo(27.5)
  })

  it('holds the last value after the last key', () => {
    expect(sampleKeyframes(KEYS, 3.0001)).toBe(30)
    expect(sampleKeyframes(KEYS, 1e9)).toBe(30)
  })

  it('handles a step (two keys at the same value) without drifting', () => {
    const steps = [
      [0, 1],
      [1, 1],
      [2, 0],
    ]
    expect(sampleKeyframes(steps, 0.5)).toBe(1)
    expect(sampleKeyframes(steps, 1.5)).toBeCloseTo(0.5)
  })
})

describe('lamp curves (config/boot.js)', () => {
  const sortedByTime = (keys) => keys.every(([time], index) => index === 0 || time >= keys[index - 1][0])
  const sampleGrid = (keys, end) => Array.from({ length: 401 }, (_, index) => sampleKeyframes(keys, (end * index) / 400))

  it.each([
    ['BOOT_LAMP_KEYS', BOOT_LAMP_KEYS],
    ['LAMP_FLICKER_KEYS', LAMP_FLICKER_KEYS],
  ])('%s is sorted by time and stays within 0..1', (_name, keys) => {
    expect(sortedByTime(keys)).toBe(true)
    const end = keys[keys.length - 1][0]
    for (const value of sampleGrid(keys, end)) {
      expect(value).toBeGreaterThanOrEqual(0)
      expect(value).toBeLessThanOrEqual(1)
    }
  })

  it('boot flicker ends fully on', () => {
    expect(sampleKeyframes(BOOT_LAMP_KEYS, 10)).toBe(1)
  })

  it('idle flicker loops seamlessly (same value at both ends of the cycle)', () => {
    expect(LAMP_FLICKER_KEYS[LAMP_FLICKER_KEYS.length - 1][0]).toBe(LAMP_CYCLE_SECONDS)
    expect(sampleKeyframes(LAMP_FLICKER_KEYS, LAMP_CYCLE_SECONDS)).toBe(sampleKeyframes(LAMP_FLICKER_KEYS, 0))
  })
})
