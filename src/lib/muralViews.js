// Camera views for the mural scroll-through, derived from the paper layout
// (src/data/mural.json). Pure functions over plain arrays, so they run in Node tests.

/**
 * Share of the screen one paper may fill, and how far above the screen centre it sits (as a
 * share of the screen height): the bottom of the screen belongs to the HUD and the scroll cue.
 */
export const PAPER_FILL = { height: 0.62, width: 0.72 }
export const PAPER_RAISE = 0.09
/**
 * Narrow screens: the paper sits higher still and may use more of the width. A paper wider than
 * `panAspect` (width / height) would come out too small to read there, so it is read in two
 * stops, left then right, each showing `panShare` of its width (the halves overlap a little).
 */
export const COMPACT_PAPER = { maxWidth: 600, fill: { height: 0.5, width: 0.9 }, raise: 0.12, panAspect: 2, panShare: 0.56 }
/** Whole board on wider screens, framed the same way. */
export const BOARD_FILL = { fill: { height: 0.7, width: 0.8 }, raise: 0.1 }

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

/** Whether a paper is read in two stops on a narrow screen (see COMPACT_PAPER). */
export function isPannedPaper(paper) {
  const [width, height] = rolledSize(paper.size, paper.roll)
  return width / height > COMPACT_PAPER.panAspect
}

/**
 * The stops of the mural scroll-through, in order: one per paper, or two (part 0 = left half,
 * part 1 = right half) for a wide paper on a narrow screen. `paper` is the index in `papers`.
 */
export function muralStops(papers, compact) {
  return papers.flatMap((paper, index) =>
    compact && isPannedPaper(paper)
      ? [
          { paper: index, part: 0 },
          { paper: index, part: 1 },
        ]
      : [{ paper: index, part: null }],
  )
}

/**
 * Straight-on view of one paper: the camera sits in front of the board (+x) at the distance
 * where the paper fills `frame.fill` of the screen (vertical FOV `fovDegrees`, `aspect` =
 * width / height), lowered so the paper appears `frame.raise` above the screen centre.
 * With `part` (0 or 1) it frames only the left or right `panShare` of the paper.
 */
export function paperView({ board, paper, wallShift, fovDegrees, aspect, compact = false, frame, part = null }) {
  const { fill, raise } = frame || (compact ? COMPACT_PAPER : { fill: PAPER_FILL, raise: PAPER_RAISE })
  const [paperWidth, height] = rolledSize(paper.size, paper.roll)
  const width = part === null ? paperWidth : paperWidth * COMPACT_PAPER.panShare
  // Screen right is +u, i.e. -z (see paperCenter).
  const shift = part === null ? 0 : ((paperWidth - width) / 2) * (part === 0 ? 1 : -1)
  const tan = Math.tan((fovDegrees * Math.PI) / 360)
  const distance = Math.max(height / (fill.height * 2 * tan), width / (fill.width * 2 * tan * aspect))
  const [x, y, centerZ] = paperCenter(board, paper, wallShift)
  const z = centerZ + shift
  const drop = raise * 2 * tan * distance
  return { position: [x + distance, y - drop, z], target: [x, y - drop, z] }
}

/** Outer size of the cork board with its frame (PinBoard bounds), [width, height] in metres. */
export const BOARD_FRAME_SIZE = [0.74, 0.7]

/** Whole-board view, framed like a paper so the full board stays visible above the HUD. */
export function boardView({ board, wallShift, fovDegrees, aspect, compact = false }) {
  const outline = { center: [0, 0], size: BOARD_FRAME_SIZE, roll: 0 }
  return paperView({ board, paper: outline, wallShift, fovDegrees, aspect, frame: compact ? COMPACT_PAPER : BOARD_FILL })
}
