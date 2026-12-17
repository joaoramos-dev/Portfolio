// Health readout the CRT shows after the visitor leaves (config/intruder.js): a condition and a
// heart trace. No React and no state, like renderTerminal.js.
import { CRT_SCREEN } from '../config/scene.js'
import { drawGlass } from './renderTerminal.js'

const { width: WIDTH, height: HEIGHT } = CRT_SCREEN
const TRACE = { x: 16, y: 34, width: WIDTH - 32, height: 112 }
/** Seconds the trace takes to cross the screen, and the dark gap it leaves ahead of itself. */
const SWEEP_SECONDS = 2.2
const GAP = 0.09

const bump = (phase, centre, width, height) => height * Math.exp(-(((phase - centre) / width) ** 2))

/** One heartbeat (P, QRS and T waves) for a phase of 0..1; baseline 0, peak about 1. */
export function heartbeat(phase) {
  return (
    bump(phase, 0.2, 0.035, 0.13) +
    bump(phase, 0.365, 0.011, -0.16) +
    bump(phase, 0.4, 0.014, 1) +
    bump(phase, 0.437, 0.013, -0.34) +
    bump(phase, 0.64, 0.055, 0.24)
  )
}

/** `time`: seconds since the readout appeared; null draws the whole trace, still. */
export function drawVitals(context, { label, vitals, time }) {
  const { name, color, rate, strength } = vitals
  drawGlass(context)
  context.save()
  context.strokeStyle = 'rgba(121,190,145,.13)'
  context.lineWidth = 1
  context.beginPath()
  for (let x = 0; x <= TRACE.width; x += 18) {
    context.moveTo(TRACE.x + x + 0.5, TRACE.y)
    context.lineTo(TRACE.x + x + 0.5, TRACE.y + TRACE.height)
  }
  for (let y = 0; y <= TRACE.height; y += 16) {
    context.moveTo(TRACE.x, TRACE.y + y + 0.5)
    context.lineTo(TRACE.x + TRACE.width, TRACE.y + y + 0.5)
  }
  context.stroke()

  context.strokeStyle = color
  context.shadowColor = color
  context.shadowBlur = 9
  context.lineWidth = 2
  context.lineJoin = 'round'
  const head = time === null ? 1 : (time / SWEEP_SECONDS) % 1
  const trace = (from, to) => {
    if (to <= from) return
    context.beginPath()
    for (let x = from; x <= to; x += 1 / TRACE.width) {
      const beat = (x * SWEEP_SECONDS * rate) % 1
      const y = TRACE.y + TRACE.height * (0.68 - 0.52 * strength * heartbeat(beat))
      if (x === from) context.moveTo(TRACE.x + x * TRACE.width, y)
      else context.lineTo(TRACE.x + x * TRACE.width, y)
    }
    context.stroke()
  }
  trace(0, head)
  if (time !== null && time > SWEEP_SECONDS) {
    context.globalAlpha = 0.45
    trace(head + GAP, 1)
    context.globalAlpha = 1
  }

  context.fillStyle = color
  context.font = '10px "DM Mono", Consolas, monospace'
  context.fillText(label, TRACE.x, HEIGHT - 66)
  context.font = '40px "DM Mono", Consolas, monospace'
  context.fillText(name, TRACE.x - 2, HEIGHT - 27)
  context.restore()
}
