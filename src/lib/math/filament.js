// An incandescent bulb on a loose contact. The supply voltage jumps; the filament does not: it
// heats quickly, cools more slowly and turns redder as it dims. Pure: safe to unit-test in Node.

const HEAT_SECONDS = 0.045
const COOL_SECONDS = 0.11
// Light grows much faster than the filament's temperature (light ~ voltage ^ 2.5 once settled).
const TEMPERATURE_EXPONENT = 0.5
const LIGHT_EXPONENT = 5
// Planck's law around 2700 K: green and blue fall faster than red when the filament cools.
const GREEN_EXPONENT = 1.11
const BLUE_EXPONENT = 1.31

/** Bulb with thermal inertia: step(supply 0..1, seconds) returns the light it gives (0..1). */
export function createFilament(supply = 0) {
  let temperature = supply ** TEMPERATURE_EXPONENT
  return {
    step(voltage, seconds) {
      const target = voltage ** TEMPERATURE_EXPONENT
      const inertia = target > temperature ? HEAT_SECONDS : COOL_SECONDS
      temperature = target + (temperature - target) * Math.exp(-seconds / inertia)
      return temperature ** LIGHT_EXPONENT
    },
  }
}

/** Colour of the lamp's light relative to full power, as [r, g, b] multipliers. */
export const filamentTint = (light) => [light, light ** GREEN_EXPONENT, light ** BLUE_EXPONENT]

/** Value of [time, value] steps at `time`: each value holds until the next step. */
export function sampleSteps(steps, time) {
  let value = steps[0][1]
  for (const [start, next] of steps) {
    if (time < start) break
    value = next
  }
  return value
}

/**
 * Supply of a loose contact: long steady stretches broken by a short burst of dips, at random.
 * `fault` is LAMP_FAULT (config/boot.js). Returns next(seconds) -> supply 0..1.
 */
export function createLooseContact(fault, random = Math.random) {
  const between = ([low, high]) => low + (high - low) * random()
  let dipsLeft = 0
  let supply = 1
  let remaining = between(fault.firstCalm)
  return (seconds) => {
    remaining -= seconds
    if (remaining > 0) return supply
    if (supply < 1) {
      supply = 1
      remaining = between(dipsLeft > 0 ? fault.gap : fault.calm)
      return supply
    }
    if (dipsLeft === 0) dipsLeft = 1 + Math.floor(random() * fault.maxDips)
    dipsLeft -= 1
    // The contact now and then opens completely; the other dips are brownouts.
    const opens = random() < fault.openChance
    supply = opens ? 0 : between(fault.supply)
    remaining = between(opens ? fault.open : fault.dip)
    return supply
  }
}
