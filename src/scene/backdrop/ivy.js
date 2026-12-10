import { BACKDROP_WALL } from '../../config/scene.js'

/**
 * Procedural layout of the ivy hanging from the top-right corner of the wall. Pure and
 * seeded, so the plant is identical on every load and can be unit tested without three.js.
 *
 * Coordinates are world metres. The wall is the plane x = IVY.wallX; the camera looks at it
 * from +x, and more negative z is further right on screen.
 */

export const IVY = {
  seed: 9137,
  wallX: BACKDROP_WALL.position[0],
  ceilingY: 2.86,
  /** Horizontal span (z) where vines start under the ceiling. */
  zRange: [-0.42, 0.24],
  vineCount: 14,
  /** Vine length in metres, before the random per-vine factor. */
  lengthRange: [1.0, 1.65],
  /** Leaves only grow below this height: above it the wall is out of the camera's view. */
  leafTopY: 2.25,
  segmentLength: 0.03,
  leafSpacing: 0.034,
  leafSize: [0.04, 0.078],
  leafColors: ['#4a5c2c', '#566a33', '#63763b', '#47592a', '#6f7f42', '#3d4e25'],
}

function createRandom(seed) {
  let state = seed >>> 0
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0
    return state / 4294967296
  }
}

const lerp = (a, b, t) => a + (b - a) * t

/**
 * Returns `{ vines, leaves }`: each vine is a list of [x, y, z] points from the ceiling down;
 * each leaf has a position, an in-plane angle (0 = tip up, PI = tip down), an outward tilt,
 * a size in metres and a colour from IVY.leafColors.
 */
export function createIvyLayout(config = IVY) {
  const random = createRandom(config.seed)
  const vines = []
  const leaves = []

  for (let vineIndex = 0; vineIndex < config.vineCount; vineIndex += 1) {
    // Spread the starts evenly with jitter; longer vines near the corner (right).
    const spread = (vineIndex + random() * 0.8) / config.vineCount
    let z = lerp(config.zRange[1], config.zRange[0], spread)
    const lengthFactor = 0.35 + 0.65 * spread * (0.6 + random() * 0.4)
    const length = lerp(config.lengthRange[0], config.lengthRange[1], lengthFactor)
    const steps = Math.max(4, Math.round(length / config.segmentLength))
    let drift = (random() - 0.5) * 0.4
    let y = config.ceilingY
    let x = config.wallX + 0.012 + random() * 0.01
    const points = [[x, y, z]]

    for (let step = 1; step <= steps; step += 1) {
      drift = drift * 0.85 + (random() - 0.5) * 0.35
      y -= config.segmentLength * (0.92 + random() * 0.08)
      z += drift * config.segmentLength
      // Vines hug the wall but bulge out slightly where they hang free.
      x = config.wallX + 0.012 + Math.sin((step / steps) * Math.PI) * 0.025 + random() * 0.006
      points.push([x, y, z])
    }
    vines.push(points)

    // Leaves alternate sides along the vine; denser and larger where they first appear.
    let distance = random() * config.leafSpacing
    let side = random() < 0.5 ? -1 : 1
    while (distance < length) {
      const t = distance / length
      const index = Math.min(points.length - 1, Math.round(t * steps))
      const [px, py, pz] = points[index]
      if (py > config.leafTopY) {
        distance += config.leafSpacing
        continue
      }
      side = -side
      const size = lerp(config.leafSize[1], config.leafSize[0], t * 0.7 + random() * 0.3)
      leaves.push({
        position: [px + 0.004 + random() * 0.03, py - random() * 0.02, pz + side * (0.018 + random() * 0.035)],
        angle: Math.PI + side * (0.3 + random() * 1.1),
        tilt: 0.15 + random() * 0.8,
        size,
        color: config.leafColors[Math.floor(random() * config.leafColors.length)],
      })
      distance += config.leafSpacing * (0.7 + random() * 0.6) * (py > config.leafTopY - 0.35 ? 0.6 : 1)
    }
  }

  return { vines, leaves }
}
