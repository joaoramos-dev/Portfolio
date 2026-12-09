/**
 * Samples a piecewise-linear curve given as [time, value] pairs sorted by time.
 * Times after the last key hold the last value. Pure: safe to unit-test in Node.
 */
export function sampleKeyframes(keys, time) {
  for (let index = 1; index < keys.length; index += 1) {
    const [endTime, endValue] = keys[index]
    if (time > endTime) continue
    const [startTime, startValue] = keys[index - 1]
    const progress = (time - startTime) / (endTime - startTime)
    return startValue + (endValue - startValue) * progress
  }
  return keys[keys.length - 1][1]
}
