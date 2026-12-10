import { describe, expect, it } from 'vitest'
import { IVY, createIvyLayout } from '../../src/scene/backdrop/ivy.js'

describe('createIvyLayout', () => {
  const layout = createIvyLayout()

  it('is deterministic for a given seed', () => {
    expect(createIvyLayout()).toEqual(layout)
    expect(createIvyLayout({ ...IVY, seed: IVY.seed + 1 })).not.toEqual(layout)
  })

  it('hangs every vine from the ceiling, downwards, inside its span', () => {
    expect(layout.vines).toHaveLength(IVY.vineCount)
    for (const vine of layout.vines) {
      expect(vine[0][1]).toBe(IVY.ceilingY)
      for (let index = 1; index < vine.length; index += 1) expect(vine[index][1]).toBeLessThan(vine[index - 1][1])
      expect(vine[0][2]).toBeGreaterThanOrEqual(IVY.zRange[0])
      expect(vine[0][2]).toBeLessThanOrEqual(IVY.zRange[1])
    }
  })

  it('keeps stems and leaves in front of the wall and leaves below the visible limit', () => {
    for (const [x] of layout.vines.flat()) expect(x).toBeGreaterThan(IVY.wallX)
    expect(layout.leaves.length).toBeGreaterThan(100)
    for (const leaf of layout.leaves) {
      expect(leaf.position[0]).toBeGreaterThan(IVY.wallX)
      expect(leaf.position[1]).toBeLessThanOrEqual(IVY.leafTopY)
      expect(leaf.size).toBeGreaterThanOrEqual(IVY.leafSize[0])
      expect(leaf.size).toBeLessThanOrEqual(IVY.leafSize[1])
      expect(IVY.leafColors).toContain(leaf.color)
    }
  })
})
