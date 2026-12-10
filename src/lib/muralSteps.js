// Scroll-through of the mural papers. Pure functions, no React or DOM, so they can be
// unit-tested in Node. A step is -1 (the whole board) or a paper index 0..count-1; both
// directions cycle through the board: board → 0 → … → count-1 → board → 0.

export const BOARD_STEP = -1

/** Step after `step` when scrolling down. */
export function nextStep(step, count) {
  return step >= count - 1 ? BOARD_STEP : step + 1
}

/** Step before `step` when scrolling up. */
export function previousStep(step, count) {
  return step <= BOARD_STEP ? count - 1 : step - 1
}

const LINE_HEIGHT_PX = 16
const PAGE_HEIGHT_PX = 800

/**
 * Turns a stream of wheel events into discrete steps: one per gesture. A trackpad flick
 * fires dozens of small events (plus momentum), a mouse wheel notch one large event. The
 * deltas are summed until they pass `threshold` pixels, which fires one step; after that
 * the gesture is spent until the wheel has been quiet for `idleMs`.
 *
 * feed(deltaY, deltaMode, timeMs) returns +1 (down), -1 (up) or 0.
 */
export function createWheelGesture({ threshold = 40, idleMs = 220 } = {}) {
  let sum = 0
  let spent = false
  let lastTime = -Infinity
  return {
    feed(deltaY, deltaMode, time) {
      if (time - lastTime > idleMs) {
        sum = 0
        spent = false
      }
      lastTime = time
      if (spent) return 0
      const scale = deltaMode === 1 ? LINE_HEIGHT_PX : deltaMode === 2 ? PAGE_HEIGHT_PX : 1
      sum += deltaY * scale
      if (Math.abs(sum) < threshold) return 0
      spent = true
      return Math.sign(sum)
    },
    /** Forget the current gesture (e.g. when the mural loses focus). */
    reset() {
      sum = 0
      spent = false
      lastTime = -Infinity
    },
  }
}

/** Direction of a vertical swipe: +1 when the finger moved up (scroll down), -1 down, 0 too short. */
export function swipeDirection(startY, endY, minDistance = 40) {
  const distance = startY - endY
  return Math.abs(distance) < minDistance ? 0 : Math.sign(distance)
}

/** Step change for a key, or null when the key does not navigate the mural. */
export function keyStep(key, step, count) {
  switch (key) {
    case 'ArrowDown':
    case 'PageDown':
      return nextStep(step, count)
    case 'ArrowUp':
    case 'PageUp':
      return previousStep(step, count)
    case 'Home':
      return 0
    case 'End':
      return count - 1
    default:
      return null
  }
}
