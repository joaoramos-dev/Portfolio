import { describe, expect, it } from 'vitest'
import { remapScreenUv, rotateAroundY, screenUvToPixel } from '../../src/lib/math/crt.js'

const expectPoint = (actual, expected) => actual.forEach((value, index) => expect(value).toBeCloseTo(expected[index], 10))

describe('rotateAroundY', () => {
  it('is the identity for a zero yaw', () => {
    expectPoint(rotateAroundY([1.5, 2, -3], [0.2, 0.4], 0), [1.5, 2, -3])
  })

  it('leaves the pivot itself (and the height) unchanged', () => {
    expectPoint(rotateAroundY([0.2, 7, 0.4], [0.2, 0.4], 1.234), [0.2, 7, 0.4])
  })

  it('turns +X into -Z for a quarter turn (right-handed, Y up)', () => {
    expectPoint(rotateAroundY([1, 0, 0], [0, 0], Math.PI / 2), [0, 0, -1])
    expectPoint(rotateAroundY([0, 0, 1], [0, 0], Math.PI / 2), [1, 0, 0])
  })

  it('preserves the distance to the pivot', () => {
    const [x, , z] = rotateAroundY([3, 0, 4], [1, 1], 0.7)
    expect(Math.hypot(x - 1, z - 1)).toBeCloseTo(Math.hypot(2, 3), 10)
  })
})

describe('screenUvToPixel', () => {
  it('maps UV (origin bottom-left) to canvas pixels (origin top-left)', () => {
    const size = { width: 400, height: 300 }
    expect(screenUvToPixel({ x: 0, y: 1 }, size)).toEqual({ x: 0, y: 0 })
    expect(screenUvToPixel({ x: 1, y: 0 }, size)).toEqual({ x: 400, y: 300 })
    expect(screenUvToPixel({ x: 0.25, y: 0.5 }, size)).toEqual({ x: 100, y: 150 })
  })
})

describe('remapScreenUv', () => {
  const bounds = { minU: 0.2, maxU: 0.6, minV: 0.1, maxV: 0.5 }

  it('maps the screen corners to 0..1 with V pointing down', () => {
    expect(remapScreenUv(0.2, 0.5, bounds)).toEqual([0, 0])
    expect(remapScreenUv(0.6, 0.1, bounds)).toEqual([1, 1])
    const [u, v] = remapScreenUv(0.4, 0.3, bounds)
    expect(u).toBeCloseTo(0.5)
    expect(v).toBeCloseTo(0.5)
  })

  it('clamps UVs outside the screen area', () => {
    expect(remapScreenUv(-1, 2, bounds)).toEqual([0, 0])
    expect(remapScreenUv(5, -5, bounds)).toEqual([1, 1])
  })
})
