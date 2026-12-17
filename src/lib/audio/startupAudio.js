function createNoiseBuffer(context, duration = 1) {
  const frameCount = Math.ceil(context.sampleRate * duration)
  const buffer = context.createBuffer(1, frameCount, context.sampleRate)
  const samples = buffer.getChannelData(0)
  for (let index = 0; index < frameCount; index += 1) {
    samples[index] = Math.random() * 2 - 1
  }
  return buffer
}

function addNoiseBurst(
  context,
  output,
  buffer,
  { start, duration, frequency, endFrequency = frequency, type = 'bandpass', peak, q = 0.7, attack = 0.008 },
) {
  const source = context.createBufferSource()
  const filter = context.createBiquadFilter()
  const envelope = context.createGain()
  source.buffer = buffer
  filter.type = type
  filter.Q.value = q
  filter.frequency.setValueAtTime(frequency, start)
  if (endFrequency !== frequency) {
    filter.frequency.exponentialRampToValueAtTime(endFrequency, start + duration)
  }
  envelope.gain.setValueAtTime(0.0001, start)
  envelope.gain.exponentialRampToValueAtTime(peak, start + Math.min(attack, duration * 0.35))
  envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration)
  source.connect(filter).connect(envelope).connect(output)
  source.start(start)
  source.stop(start + duration + 0.01)
}

function addTone(context, output, { start, duration, from, to = from, type = 'sine', peak }) {
  const oscillator = context.createOscillator()
  const envelope = context.createGain()
  oscillator.type = type
  oscillator.frequency.setValueAtTime(from, start)
  if (to !== from) oscillator.frequency.exponentialRampToValueAtTime(to, start + duration * 0.72)
  envelope.gain.setValueAtTime(0.0001, start)
  envelope.gain.exponentialRampToValueAtTime(peak, start + 0.012)
  envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration)
  oscillator.connect(envelope).connect(output)
  oscillator.start(start)
  oscillator.stop(start + duration + 0.01)
}

let prepared = null

/** Opens the audio device early: it can block the main thread for over 100 ms. */
export function prepareStartupSound() {
  const AudioContext = window.AudioContext || window.webkitAudioContext
  if (!AudioContext || prepared) return
  try {
    prepared = new AudioContext()
  } catch {
    prepared = null
  }
}

export async function playStartupSound() {
  if (typeof window === 'undefined') return false

  prepareStartupSound()
  const context = prepared
  prepared = null
  if (!context) return false
  try {
    const resumed = await Promise.race([
      context.resume().then(
        () => context.state === 'running',
        () => false,
      ),
      new Promise((resolve) => window.setTimeout(() => resolve(false), 120)),
    ])
    if (!resumed || context.state !== 'running') {
      context.close()
      return false
    }
  } catch {
    context.close()
    return false
  }

  const start = context.currentTime + 0.02
  const master = context.createGain()
  master.gain.setValueAtTime(0.72, start)
  master.gain.setValueAtTime(0.72, start + 3.7)
  master.gain.exponentialRampToValueAtTime(0.0001, start + 4.6)
  const compressor = context.createDynamicsCompressor()
  compressor.threshold.value = -20
  compressor.knee.value = 12
  compressor.ratio.value = 4
  compressor.attack.value = 0.004
  compressor.release.value = 0.18
  master.connect(compressor).connect(context.destination)

  const noise = createNoiseBuffer(context, 1)

  // A short, slightly doubled mechanical breaker click.
  addNoiseBurst(context, master, noise, { start, duration: 0.045, frequency: 1850, endFrequency: 850, peak: 0.28, q: 0.55 })
  addNoiseBurst(context, master, noise, {
    start: start + 0.052,
    duration: 0.055,
    frequency: 420,
    endFrequency: 180,
    type: 'lowpass',
    peak: 0.12,
    q: 0.45,
  })

  // The transformer comes up with a low electrical hum and a restrained buzz.
  const humStart = start + 0.74
  const humEnd = start + 4.08
  for (const [frequency, type, peak] of [
    [60, 'sine', 0.035],
    [120, 'triangle', 0.008],
  ]) {
    const oscillator = context.createOscillator()
    const envelope = context.createGain()
    const filter = context.createBiquadFilter()
    oscillator.type = type
    oscillator.frequency.value = frequency
    filter.type = 'lowpass'
    filter.frequency.value = 420
    envelope.gain.setValueAtTime(0.0001, humStart)
    envelope.gain.exponentialRampToValueAtTime(peak, humStart + 0.34)
    envelope.gain.setValueAtTime(peak, humEnd - 0.24)
    envelope.gain.exponentialRampToValueAtTime(0.0001, humEnd)
    oscillator.connect(filter).connect(envelope).connect(master)
    oscillator.start(humStart)
    oscillator.stop(humEnd + 0.01)
  }
  addNoiseBurst(context, master, noise, {
    start: humStart,
    duration: 0.9,
    frequency: 620,
    endFrequency: 280,
    type: 'lowpass',
    peak: 0.045,
    q: 0.45,
  })

  // CRT power-on: a low degauss thump followed by a brief, filtered static fizz.
  const crtStart = start + 2.95
  addTone(context, master, { start: crtStart, duration: 0.48, from: 115, to: 48, type: 'sine', peak: 0.12 })
  addNoiseBurst(context, master, noise, {
    start: crtStart + 0.015,
    duration: 0.72,
    frequency: 2600,
    endFrequency: 620,
    peak: 0.045,
    q: 0.42,
    attack: 0.055,
  })

  window.setTimeout(() => context.close(), 5000)
  return true
}
