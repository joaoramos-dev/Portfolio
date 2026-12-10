import { describe, expect, it } from 'vitest'
import { BACKDROP_WALL, KEY_LIGHT, WINDOW } from '../../src/config/scene.js'
import { createWindowOccluders } from '../../src/scene/backdrop/window.js'

const wallX = BACKDROP_WALL.position[0]
const [lx, ly, lz] = KEY_LIGHT.position

/** Where a ray from the key light through point p hits the back wall (three.js y, z). */
const onWall = ([x, y, z]) => {
  const t = (x - wallX) / lx
  return [y - t * ly, z - t * lz]
}

describe('window occluders', () => {
  const boxes = createWindowOccluders()
  const slats = boxes.slice(4)

  it('opens the window exactly onto WINDOW.wallBand', () => {
    const [bottom, top, right, left] = boxes
    const [openBottom] = onWall([WINDOW.planeX, bottom.position[1] + bottom.size[1] / 2, 0])
    expect(openBottom).toBeCloseTo(WINDOW.wallBand.y[0], 5)
    expect(onWall([WINDOW.planeX, top.position[1] - top.size[1] / 2, 0])[0]).toBeCloseTo(WINDOW.wallBand.y[1], 5)
    expect(onWall([WINDOW.planeX, 0, right.position[2] + right.size[2] / 2])[1]).toBeCloseTo(WINDOW.wallBand.z[0], 5)
    expect(onWall([WINDOW.planeX, 0, left.position[2] - left.size[2] / 2])[1]).toBeCloseTo(WINDOW.wallBand.z[1], 5)
  })

  it('fills the opening with thin slats that leave gaps', () => {
    const expected = Math.floor((WINDOW.wallBand.y[1] - WINDOW.wallBand.y[0]) / WINDOW.slats.pitch)
    expect(slats.length).toBeGreaterThanOrEqual(expected)
    for (const slat of slats) {
      expect(slat.size[1]).toBeLessThan(WINDOW.slats.pitch)
      expect(slat.position[0]).toBe(WINDOW.planeX)
    }
  })

  it('keeps the window between the key light and the room', () => {
    expect(WINDOW.planeX).toBeLessThan(lx)
    expect(WINDOW.planeX).toBeGreaterThan(1.46) // in front of the chair, the nearest prop to the light
  })
})
