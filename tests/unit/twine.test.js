import { describe, expect, it } from 'vitest'
import { twineHeight, twinePixels } from '../../src/scene/textures/twine.js'

describe('twine texture', () => {
  it('tiles around and along the string', () => {
    for (const [u, v] of [
      [0.1, 0.2],
      [0.45, 0.83],
      [0.9, 0.5],
    ]) {
      expect(twineHeight(u + 1, v)).toBeCloseTo(twineHeight(u, v), 6)
      expect(twineHeight(u, v + 1)).toBeCloseTo(twineHeight(u, v), 6)
    }
  })

  it('writes opaque maps with outward normals and darker grooves', () => {
    const size = 16
    const { color, normal } = twinePixels(size)
    expect(color).toHaveLength(size * size * 4)
    const greys = []
    for (let offset = 0; offset < color.length; offset += 4) {
      expect(color[offset + 3]).toBe(255)
      expect(normal[offset + 3]).toBe(255)
      expect(normal[offset + 2]).toBeGreaterThan(127)
      greys.push(color[offset])
    }
    expect(Math.max(...greys) - Math.min(...greys)).toBeGreaterThan(80)
  })
})
