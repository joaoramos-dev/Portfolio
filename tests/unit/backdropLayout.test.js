import { describe, expect, it } from 'vitest'
import { BACKDROP_BASEBOARD, BACKDROP_WALL, MURAL_WALL_SHIFT } from '../../src/config/scene.js'

// Measured from public/models/web/desk_room_web.glb (world-space bounds).
const PIN_BOARD_BACK_X = -0.123
const TABLE_BACK_X = -0.218
const TABLE_BACK_LEG_X = -0.189

describe('backdrop layout', () => {
  const wallX = BACKDROP_WALL.position[0]

  it('hangs the cork board on the wall with a small mounting gap', () => {
    const gap = PIN_BOARD_BACK_X + MURAL_WALL_SHIFT - wallX
    expect(gap).toBeGreaterThan(0)
    expect(gap).toBeLessThan(0.003)
  })

  it('keeps the desk in front of the wall and its back legs in front of the baseboard', () => {
    expect(TABLE_BACK_X).toBeGreaterThan(wallX)
    for (const part of [BACKDROP_BASEBOARD.skirt, BACKDROP_BASEBOARD.rail]) {
      const front = part.center[0] + part.size[0] / 2
      expect(front).toBeLessThan(TABLE_BACK_LEG_X)
      expect(part.center[0] - part.size[0] / 2).toBeCloseTo(wallX, 5)
    }
  })
})
