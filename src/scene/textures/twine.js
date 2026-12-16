import { DataTexture, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RepeatWrapping, RGBAFormat } from 'three'

// Surface of the red string on the mural: three cotton plies twisted together. The string mesh
// (add_thread in scripts/blender/create_mural_case_props.py) runs u once around the string and
// v once per twist, so one tile of this texture wraps it without a seam.

const PLIES = 3
/** Size of one tile on the string, in millimetres: its circumference and one full twist. */
const TILE_MM = [3.77, 4.5]
/** Height difference between the top of a ply and the groove beside it. */
const GROOVE_MM = 0.2
const FIBRE_MM = 0.018

/** Height of the surface in millimetres at (u, v); periodic in both directions. */
export function twineHeight(u, v) {
  const phase = PLIES * (u + v)
  const across = 2 * (phase - Math.floor(phase)) - 1
  const ply = Math.sqrt(1 - across * across * 0.96)
  // Cotton fibres run almost along the string, against the twist of the plies.
  const fibres = Math.cos(2 * Math.PI * (11 * u - 2 * v)) + 0.6 * Math.cos(2 * Math.PI * (17 * u - 5 * v) + 1.3)
  return GROOVE_MM * ply + FIBRE_MM * fibres
}

/** RGBA pixels of the two maps: `color` (a grey multiplier, dark in the grooves) and `normal`. */
export function twinePixels(size) {
  const color = new Uint8Array(size * size * 4)
  const normal = new Uint8Array(size * size * 4)
  const step = 1 / size
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x + 0.5) * step
      const v = (y + 0.5) * step
      const slopeU = (twineHeight(u + step, v) - twineHeight(u - step, v)) / (2 * step * TILE_MM[0])
      const slopeV = (twineHeight(u, v + step) - twineHeight(u, v - step)) / (2 * step * TILE_MM[1])
      const length = Math.hypot(slopeU, slopeV, 1)
      const offset = (y * size + x) * 4
      normal[offset] = Math.round((-slopeU / length) * 127.5 + 127.5)
      normal[offset + 1] = Math.round((-slopeV / length) * 127.5 + 127.5)
      normal[offset + 2] = Math.round((1 / length) * 127.5 + 127.5)
      normal[offset + 3] = 255
      const lit = Math.min(1, Math.max(0, twineHeight(u, v) / GROOVE_MM))
      color.fill(Math.round(255 * (0.3 + 0.7 * lit)), offset, offset + 3)
      color[offset + 3] = 255
    }
  }
  return { color, normal }
}

/** `{ map, normalMap }` for the string's material. The caller disposes them. */
export function createTwineTextures(anisotropy = 1, size = 64) {
  const pixels = twinePixels(size)
  const toTexture = (data) => {
    const texture = new DataTexture(data, size, size, RGBAFormat)
    texture.wrapS = texture.wrapT = RepeatWrapping
    texture.magFilter = LinearFilter
    texture.minFilter = LinearMipmapLinearFilter
    texture.generateMipmaps = true
    texture.anisotropy = anisotropy
    texture.colorSpace = NoColorSpace
    texture.needsUpdate = true
    return texture
  }
  return { map: toTexture(pixels.color), normalMap: toTexture(pixels.normal) }
}
