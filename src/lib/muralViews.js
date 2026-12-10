// Camera views for the mural scroll-through, derived from the paper layout
// (src/data/mural.json). Pure functions over plain arrays, so they run in Node tests.

/**
 * Share of the screen one paper may fill: it must stay clear of the focus panel (bottom
 * left on desktop, along the bottom on narrow screens).
 */
export const PAPER_FILL = { height: 0.66, width: 0.72 }
/** Narrow screens: the paper sits higher, above the panel, and may use more of the width. */
export const COMPACT_PAPER = { maxWidth: 600, fill: { height: 0.5, width: 0.9 }, raise: 0.12 }

/** Centre of a paper's front face in room coordinates, after the mural's wall shift. */
export function paperCenter(board, paper, wallShift) {
  const [u, v] = paper.center
  return [board.frontX + wallShift, board.center[1] + v, board.center[0] - u]
}

/** Width and height of the paper's bounding box after its in-plane roll. */
function rolledSize([width, height], rollDegrees) {
  const angle = (Math.abs(rollDegrees) * Math.PI) / 180
  return [width * Math.cos(angle) + height * Math.sin(angle), width * Math.sin(angle) + height * Math.cos(angle)]
}

/**
 * Straight-on view of one paper: the camera sits in front of the board (+x) at the distance
 * where the paper fills PAPER_FILL of the screen (vertical FOV `fovDegrees`, `aspect` =
 * width / height). On compact screens the view is lowered so the paper appears higher.
 */
export function paperView({ board, paper, wallShift, fovDegrees, aspect, compact = false }) {
  const fill = compact ? COMPACT_PAPER.fill : PAPER_FILL
  const [width, height] = rolledSize(paper.size, paper.roll)
  const tan = Math.tan((fovDegrees * Math.PI) / 360)
  const distance = Math.max(height / (fill.height * 2 * tan), width / (fill.width * 2 * tan * aspect))
  const [x, y, z] = paperCenter(board, paper, wallShift)
  const drop = compact ? COMPACT_PAPER.raise * 2 * tan * distance : 0
  return { position: [x + distance, y - drop, z], target: [x, y - drop, z] }
}

/** Outer size of the cork board with its frame (PinBoard bounds), [width, height] in metres. */
export const BOARD_FRAME_SIZE = [0.74, 0.7]

/**
 * Whole-board view on compact screens, framed like a paper so the full board stays visible
 * above the focus panel. Wider screens keep CAMERA_VIEWS.mural.
 */
export function boardView({ board, wallShift, fovDegrees, aspect }) {
  const frame = { center: [0, 0], size: BOARD_FRAME_SIZE, roll: 0 }
  return paperView({ board, paper: frame, wallShift, fovDegrees, aspect, compact: true })
}
