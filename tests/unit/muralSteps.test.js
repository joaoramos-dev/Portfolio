import { describe, expect, it } from 'vitest'
import { BOARD_STEP, createWheelGesture, keyStep, nextStep, previousStep, swipeDirection } from '../../src/lib/muralSteps.js'

describe('mural steps', () => {
  it('cycles board → papers → board when scrolling down', () => {
    const seen = []
    let step = BOARD_STEP
    for (let i = 0; i < 12; i += 1) {
      step = nextStep(step, 10)
      seen.push(step)
    }
    expect(seen).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, BOARD_STEP, 0])
  })

  it('goes back paper by paper, from the first paper to the board, and from the board to the last', () => {
    expect(previousStep(3, 10)).toBe(2)
    expect(previousStep(0, 10)).toBe(BOARD_STEP)
    expect(previousStep(BOARD_STEP, 10)).toBe(9)
  })

  it('maps navigation keys', () => {
    expect(keyStep('ArrowDown', BOARD_STEP, 10)).toBe(0)
    expect(keyStep('PageUp', 0, 10)).toBe(BOARD_STEP)
    expect(keyStep('Home', 6, 10)).toBe(0)
    expect(keyStep('End', 2, 10)).toBe(9)
    expect(keyStep('Enter', 2, 10)).toBeNull()
  })
})

describe('createWheelGesture', () => {
  it('fires once for a mouse wheel notch', () => {
    const gesture = createWheelGesture()
    expect(gesture.feed(100, 0, 0)).toBe(1)
  })

  it('fires once for a whole trackpad flick, momentum included', () => {
    const gesture = createWheelGesture()
    const steps = []
    // 60 events, 16 ms apart, decaying from 30 px to ~1 px.
    for (let i = 0; i < 60; i += 1) steps.push(gesture.feed(30 * 0.94 ** i, 0, i * 16))
    expect(steps.filter(Boolean)).toEqual([1])
  })

  it('fires again after the wheel has been quiet', () => {
    const gesture = createWheelGesture({ idleMs: 220 })
    expect(gesture.feed(-120, 0, 0)).toBe(-1)
    expect(gesture.feed(-120, 0, 100)).toBe(0)
    expect(gesture.feed(-120, 0, 400)).toBe(-1)
  })

  it('ignores tiny accidental scrolls and scales line-mode deltas', () => {
    const gesture = createWheelGesture()
    expect(gesture.feed(5, 0, 0)).toBe(0)
    gesture.reset()
    expect(gesture.feed(3, 1, 0)).toBe(1)
  })
})

describe('swipeDirection', () => {
  it('treats a finger moving up as scrolling down', () => {
    expect(swipeDirection(500, 380)).toBe(1)
    expect(swipeDirection(300, 420)).toBe(-1)
    expect(swipeDirection(300, 320)).toBe(0)
  })
})
