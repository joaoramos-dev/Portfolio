// Easter egg: clicking the Resident Evil 2 print brings a visitor to the window. The lamp dies,
// heavy steps come closer, a tall silhouette in a hat stops behind the blinds, looks in and
// lunges; then the light returns and the CRT shows a health readout. Pure data and functions:
// safe to import in Node. Every time is in seconds since the click.

/** Phases in order, with their start time. After END_SECONDS the room is back to normal. */
export const INTRUDER_TIMELINE = [
  { phase: 'fault', at: 0 },
  { phase: 'dark', at: 1.7 },
  { phase: 'stare', at: 8.5 },
  { phase: 'strike', at: 10.4 },
  { phase: 'return', at: 11.8 },
  { phase: 'vitals', at: 13.4 },
]
export const VITALS_SECONDS = 5.4
export const END_SECONDS = INTRUDER_TIMELINE.at(-1).at + VITALS_SECONDS

/** The camera is on the window and the visitor has not left yet. */
export const isIntruderOutside = (phase) => ['fault', 'dark', 'stare', 'strike'].includes(phase)
/** The lamp follows LAMP_SUPPLY instead of its usual loose contact. */
export const isLampHaunted = (phase) => isIntruderOutside(phase) || phase === 'return'
/** The CRT loses power with the lamp and comes back with the readout. */
export const isCrtDead = (phase) => isLampHaunted(phase) && phase !== 'fault'

/**
 * Voltage the lamp gets, as [seconds, value held] (see BOOT_LAMP_SUPPLY in boot.js). Never more
 * than three dips in any second (WCAG 2.3.1, three flashes).
 */
export const LAMP_SUPPLY = [
  [0, 1],
  [0.35, 0.3],
  [0.46, 1],
  [0.85, 0],
  [1, 0.9],
  [1.4, 0.45],
  [1.7, 0],
  [11.95, 0.85],
  [12.1, 0],
  [12.5, 1],
]

/** Baked room light and street light through the blinds that each phase settles at. */
export const HAUNTED_LIGHT = {
  fault: { room: 1, street: 1 },
  dark: { room: 0.06, street: 0.9 },
  stare: { room: 0.06, street: 0.9 },
  strike: { room: 0, street: 0 },
  return: { room: 1, street: 1 },
}

/** Moments a boot hits the ground. The first ones are still out of sight. */
export const FOOTSTEPS = [2.9, 3.9, 4.9, 5.9, 6.9, 7.9]
/** Seconds each foot travels before it lands. */
const SWING_SECONDS = 0.62

/** The figure's path on the wall (z, metres) and the moments of its moves. */
const WALK = { from: 4.78, to: 3.12 }
const TURN = [8.9, 9.6]
const LUNGE = [10.4, 10.62]
const LUNGE_SCALE = 9

const smoothstep = (from, to, value) => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)))
  return t * t * (3 - 2 * t)
}

/**
 * The silhouette at a moment: z on the wall, `swing` of the arms (-1..1), `sink` of the body as
 * the weight lands (0..1), `turn` of the head and shoulders (0 = profile, 1 = facing the room)
 * and `scale`.
 */
export function figurePose(time) {
  const stride = (WALK.to - WALK.from) / FOOTSTEPS.length
  let walked = 0
  let swing = -1
  let sink = 0
  FOOTSTEPS.forEach((landing, index) => {
    const step = smoothstep(landing - SWING_SECONDS, landing, time)
    walked += step
    swing += (index % 2 === 0 ? 2 : -2) * step
    if (time > landing) sink = Math.exp(-(time - landing) / 0.16)
  })
  // The arms come to rest once he stops.
  const last = FOOTSTEPS.at(-1)
  swing *= 1 - smoothstep(last, last + 0.8, time)
  const lunge = Math.min(1, Math.max(0, (time - LUNGE[0]) / (LUNGE[1] - LUNGE[0])))
  return {
    z: WALK.from + stride * walked,
    swing,
    sink,
    turn: smoothstep(TURN[0], TURN[1], time),
    scale: 1 + (LUNGE_SCALE - 1) * lunge * lunge,
  }
}

/** How close the nth step sounds (0 = far away, 1 = right outside). */
export const stepCloseness = (index) => (index + 1) / FOOTSTEPS.length

/** Camera shake (share of the picture's height, decaying) per step and for the lunge; slow zoom in. */
const SHAKE = { step: 0.0035, strike: 0.022, decay: 0.14 }
const ZOOM = 0.1

export const creepZoom = (time) => 1 + ZOOM * smoothstep(2, LUNGE[0], time)

export function shakeAt(time) {
  const ring = (since, size, decay) => (since < 0 ? 0 : size * Math.exp(-since / decay) * Math.sin(since * 55))
  const steps = FOOTSTEPS.reduce(
    (sum, landing, index) => sum + ring(time - landing, SHAKE.step * stepCloseness(index) ** 2, SHAKE.decay),
    0,
  )
  return steps + ring(time - LUNGE[1], SHAKE.strike, SHAKE.decay * 1.6)
}

/** Readout on the CRT: [seconds since it appeared, condition]. Beats per second and trace colour. */
export const VITALS = [
  [0, { name: 'DANGER', color: '#e2543f', rate: 2.1, strength: 0.55 }],
  [2.1, { name: 'CAUTION', color: '#dfa23c', rate: 1.5, strength: 0.8 }],
  [3.6, { name: 'FINE', color: '#7fd08a', rate: 1.05, strength: 1 }],
]
