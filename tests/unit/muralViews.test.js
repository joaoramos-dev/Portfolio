import { describe, expect, it } from 'vitest'
import MURAL from '../../src/data/mural.json'
import { MURAL_WALL_SHIFT, CAMERA_FOV } from '../../src/config/scene.js'
import {
  BOARD_FILL,
  BOARD_FRAME_SIZE,
  COMPACT_PAPER,
  PAPER_FILL,
  PAPER_RAISE,
  boardView,
  paperCenter,
  paperView,
} from '../../src/lib/muralViews.js'

/** Share of the screen height and width the paper covers from `view`. */
function coverage(paper, view, aspect) {
  const distance = view.position[0] - view.target[0]
  const visibleHeight = 2 * distance * Math.tan((CAMERA_FOV * Math.PI) / 360)
  return { height: paper.size[1] / visibleHeight, width: paper.size[0] / (visibleHeight * aspect) }
}

describe('mural paper views', () => {
  it('maps layout coordinates onto the shifted board (u to the viewer right = -z)', () => {
    const paper = { center: [0.1, -0.05] }
    expect(paperCenter(MURAL.board, paper, MURAL_WALL_SHIFT)).toEqual([
      MURAL.board.frontX + MURAL_WALL_SHIFT,
      MURAL.board.center[1] - 0.05,
      MURAL.board.center[0] - 0.1,
    ])
  })

  it('frames every paper straight on, as large as the HUD allows', () => {
    for (const aspect of [16 / 9, 4 / 3, 390 / 844]) {
      for (const paper of MURAL.papers) {
        const view = paperView({
          board: MURAL.board,
          paper,
          wallShift: MURAL_WALL_SHIFT,
          fovDegrees: CAMERA_FOV,
          aspect,
          compact: aspect < 1,
        })
        expect(view.position[1]).toBeCloseTo(view.target[1])
        expect(view.position[2]).toBeCloseTo(view.target[2])
        const { height, width } = coverage(paper, view, aspect)
        expect(height, paper.id).toBeLessThanOrEqual(PAPER_FILL.height + 1e-6)
        expect(Math.max(height / PAPER_FILL.height, width / (aspect < 1 ? 0.9 : PAPER_FILL.width)), paper.id).toBeGreaterThan(0.85)
        // Always in front of the board and beyond the near clip plane.
        expect(view.position[0] - view.target[0]).toBeGreaterThan(0.15)
      }
    }
  })

  it('raises each paper above the screen centre, clear of the bottom HUD', () => {
    const aspect = 16 / 9
    const paper = MURAL.papers[0]
    const view = paperView({ board: MURAL.board, paper, wallShift: MURAL_WALL_SHIFT, fovDegrees: CAMERA_FOV, aspect })
    const distance = view.position[0] - view.target[0]
    const visibleHeight = 2 * distance * Math.tan((CAMERA_FOV * Math.PI) / 360)
    const centre = paperCenter(MURAL.board, paper, MURAL_WALL_SHIFT)
    expect((centre[1] - view.target[1]) / visibleHeight).toBeCloseTo(PAPER_RAISE)
  })

  it('shows the whole board inside its fill, on a phone and on a desktop', () => {
    for (const [aspect, compact, { fill }] of [
      [390 / 844, true, COMPACT_PAPER],
      [16 / 9, false, BOARD_FILL],
    ]) {
      const view = boardView({ board: MURAL.board, wallShift: MURAL_WALL_SHIFT, fovDegrees: CAMERA_FOV, aspect, compact })
      const { height, width } = coverage({ size: BOARD_FRAME_SIZE }, view, aspect)
      expect(width).toBeLessThanOrEqual(fill.width + 1e-6)
      expect(height).toBeLessThanOrEqual(fill.height + 1e-6)
      expect(Math.max(width / fill.width, height / fill.height)).toBeCloseTo(1)
    }
  })
})
