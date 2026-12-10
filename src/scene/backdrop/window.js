import { BACKDROP_WALL, KEY_LIGHT, WINDOW } from '../../config/scene.js'

/**
 * Invisible boxes that cast the key light's window shadow: a wall at x = WINDOW.planeX with
 * one opening, and horizontal blind slats across that opening. The key light is directional,
 * so the opening is WINDOW.wallBand moved back along the light direction to the window plane.
 * Shared by WindowOccluders.jsx and the lightmap bake (scripts/assets/run_blender.mjs).
 * Returns [{ position: [x, y, z], size: [x, y, z] }] in three.js metres.
 */
export function createWindowOccluders(window = WINDOW, keyLightPosition = KEY_LIGHT.position, wallX = BACKDROP_WALL.position[0]) {
  const { planeX, wallBand, slats, extent, thickness } = window
  const [lx, ly, lz] = keyLightPosition
  const toPlane = (planeX - wallX) / lx
  const [y0, y1] = wallBand.y.map((y) => y + toPlane * ly)
  const [z0, z1] = wallBand.z.map((z) => z + toPlane * lz)
  const box = (yRange, zRange, depth = thickness) => ({
    position: [planeX, (yRange[0] + yRange[1]) / 2, (zRange[0] + zRange[1]) / 2],
    size: [depth, yRange[1] - yRange[0], zRange[1] - zRange[0]],
  })
  const boxes = [
    box([extent.y[0], y0], extent.z),
    box([y1, extent.y[1]], extent.z),
    box([y0, y1], [extent.z[0], z0]),
    box([y0, y1], [z1, extent.z[1]]),
  ]
  for (let y = y1 - slats.pitch / 2; y > y0; y -= slats.pitch) {
    boxes.push(box([y - slats.thickness / 2, y + slats.thickness / 2], [z0, z1], slats.depth))
  }
  return boxes
}
