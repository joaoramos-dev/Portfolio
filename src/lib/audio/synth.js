// Building blocks of the synthesized sounds (no audio files are shipped).

/** Mono white noise. */
export function createNoiseBuffer(context, duration = 1) {
  const frameCount = Math.ceil(context.sampleRate * duration)
  const buffer = context.createBuffer(1, frameCount, context.sampleRate)
  const samples = buffer.getChannelData(0)
  for (let index = 0; index < frameCount; index += 1) {
    samples[index] = Math.random() * 2 - 1
  }
  return buffer
}

/** Filtered noise with a fast attack and an exponential tail. */
export function addNoiseBurst(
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

/** Decaying tone whose pitch glides from `from` to `to`. */
export function addTone(context, output, { start, duration, from, to = from, type = 'sine', peak }) {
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
