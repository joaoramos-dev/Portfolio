import { FOOTSTEPS, INTRUDER_TIMELINE, LAMP_SUPPLY, stepCloseness } from '../../config/intruder.js'
import { addNoiseBurst, addTone, createNoiseBuffer } from './synth.js'

const startOf = (name) => INTRUDER_TIMELINE.find(({ phase }) => phase === name).at

/** Impulse response of an empty concrete stairwell: noise that decays and loses its highs. */
function createReverb(context, seconds = 1.9) {
  const length = Math.ceil(context.sampleRate * seconds)
  const impulse = context.createBuffer(2, length, context.sampleRate)
  for (let channel = 0; channel < 2; channel += 1) {
    const samples = impulse.getChannelData(channel)
    let smooth = 0
    for (let index = 0; index < length; index += 1) {
      const age = index / length
      smooth += (Math.random() * 2 - 1 - smooth) * (0.5 - 0.42 * age)
      samples[index] = smooth * (1 - age) ** 3.2
    }
  }
  const reverb = context.createConvolver()
  reverb.buffer = impulse
  return reverb
}

/** A heavy boot: the heel's thud, then the sole rolling onto the ground with a little grit. */
function addFootstep(context, output, noise, start, closeness) {
  const level = 0.1 + 0.75 * closeness ** 1.7
  addTone(context, output, { start, duration: 0.42, from: 82, to: 34, peak: level })
  addNoiseBurst(context, output, noise, {
    start,
    duration: 0.17,
    frequency: 180 + 520 * closeness,
    endFrequency: 90,
    type: 'lowpass',
    peak: level * 0.8,
    q: 0.5,
    attack: 0.004,
  })
  addNoiseBurst(context, output, noise, {
    start: start + 0.13,
    duration: 0.13,
    frequency: 420 + 700 * closeness,
    endFrequency: 260,
    peak: level * 0.22,
    q: 0.6,
    attack: 0.03,
  })
}

/** Low, beating drone that swells from the blackout until the lunge cuts it off. */
function addDrone(context, output, from, until) {
  const filter = context.createBiquadFilter()
  const envelope = context.createGain()
  filter.type = 'lowpass'
  filter.frequency.setValueAtTime(70, from)
  filter.frequency.exponentialRampToValueAtTime(190, until)
  envelope.gain.setValueAtTime(0.0001, from)
  envelope.gain.exponentialRampToValueAtTime(0.16, until)
  envelope.gain.setTargetAtTime(0.0001, until, 0.02)
  filter.connect(envelope).connect(output)
  for (const frequency of [41, 43.6, 58.1]) {
    const oscillator = context.createOscillator()
    oscillator.type = 'sawtooth'
    oscillator.frequency.value = frequency
    oscillator.connect(filter)
    oscillator.start(from)
    oscillator.stop(until + 0.2)
  }
}

/** The lunge: something very heavy hits the window frame and the blinds rattle. */
function addStrike(context, output, noise, start) {
  addTone(context, output, { start, duration: 1.5, from: 96, to: 27, peak: 0.95 })
  addTone(context, output, { start, duration: 0.5, from: 190, to: 60, type: 'triangle', peak: 0.4 })
  addNoiseBurst(context, output, noise, {
    start,
    duration: 0.6,
    frequency: 2400,
    endFrequency: 110,
    type: 'lowpass',
    peak: 0.85,
    q: 0.4,
    attack: 0.003,
  })
  for (let index = 0; index < 7; index += 1) {
    addNoiseBurst(context, output, noise, {
      start: start + 0.05 + index * 0.075,
      duration: 0.06,
      frequency: 2300 + (index % 3) * 520,
      peak: 0.2 * 0.72 ** index,
      q: 7,
      attack: 0.003,
    })
  }
}

/**
 * Plays the easter egg's whole soundtrack, synthesized and scheduled on one audio clock.
 * Returns a function that fades it out early. Silent when the browser has no audio.
 */
export function playIntruderSound() {
  const AudioContext = window.AudioContext || window.webkitAudioContext
  if (!AudioContext) return () => {}
  let context
  try {
    context = new AudioContext()
  } catch {
    return () => {}
  }
  void context.resume().catch(() => {})

  const start = context.currentTime + 0.02
  const master = context.createGain()
  master.gain.value = 0.8
  const compressor = context.createDynamicsCompressor()
  compressor.threshold.value = -16
  compressor.ratio.value = 5
  compressor.attack.value = 0.003
  compressor.release.value = 0.2
  // The compressor adds make-up gain: this keeps the strike, the loudest moment, below clipping.
  const output = context.createGain()
  output.gain.value = 0.6
  master.connect(compressor).connect(output).connect(context.destination)
  // Everything outside the window also goes through the stairwell.
  const outside = context.createGain()
  const wet = context.createGain()
  wet.gain.value = 0.55
  outside.connect(master)
  outside.connect(createReverb(context)).connect(wet).connect(master)
  const noise = createNoiseBuffer(context, 2)

  // The lamp's contact crackles each time the voltage changes.
  LAMP_SUPPLY.slice(1).forEach(([time]) =>
    addNoiseBurst(context, master, noise, { start: start + time, duration: 0.05, frequency: 3200, endFrequency: 1100, peak: 0.1, q: 0.8 }),
  )
  // The CRT and the lamp lose power.
  addTone(context, master, { start: start + startOf('dark'), duration: 0.7, from: 150, to: 38, peak: 0.16 })
  addDrone(context, master, start + startOf('dark'), start + startOf('strike'))
  FOOTSTEPS.forEach((time, index) => addFootstep(context, outside, noise, start + time, stepCloseness(index)))
  // He breathes out as he turns to the room.
  addNoiseBurst(context, outside, noise, {
    start: start + startOf('stare') + 0.45,
    duration: 1.25,
    frequency: 520,
    endFrequency: 210,
    peak: 0.2,
    q: 1.6,
    attack: 0.42,
  })
  addStrike(context, outside, noise, start + startOf('strike') + 0.16)

  let closed = false
  const close = () => {
    if (closed) return
    closed = true
    void context.close().catch(() => {})
  }
  const timer = window.setTimeout(close, (startOf('vitals') + 2) * 1000)
  return () => {
    if (closed) return
    window.clearTimeout(timer)
    master.gain.setTargetAtTime(0.0001, context.currentTime, 0.06)
    window.setTimeout(close, 400)
  }
}
