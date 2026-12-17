import { WINDOW } from '../../config/scene.js'

// The visitor's silhouette (config/intruder.js). Like the passing train, it only darkens the
// street light on the back wall, behind the blind slats. Its outline is drawn on a canvas that
// covers the lit band, seen from the room: right on the canvas is -z on the wall.

/** Side of the square of wall the canvas covers (metres), and its left and bottom edges. */
const AREA = 2.2
const LEFT_Z = WINDOW.wallBand.z[1] + 0.15
const BOTTOM_Y = WINDOW.wallBand.y[0] - 0.05
export const FIGURE_CANVAS_SIZE = 512

/** He stands close to the window, so his shadow is larger than life; the sill hides the legs. */
const SHADOW_SCALE = 1.2
const FEET_Y = -0.5
/** Height the figure grows from when it lunges. */
const CHEST = 1.72

// Outlines as [x, height] from under the hat down to the coat, in metres. Each profile point has
// its counterpart in the front view, so the turn is a blend of the two.
// prettier-ignore
const PROFILE_FRONT = [
  [0.1, 2.06], [0.1, 1.99], [0.135, 1.95], [0.1, 1.915], [0.16, 1.895], [0.165, 1.82],
  [0.2, 1.74], [0.27, 1.6], [0.28, 1.4], [0.25, 1.15], [0.33, 0.8],
]
// prettier-ignore
const PROFILE_BACK = [
  [-0.11, 2.06], [-0.12, 1.99], [-0.12, 1.95], [-0.125, 1.925], [-0.175, 1.91], [-0.19, 1.84],
  [-0.27, 1.76], [-0.32, 1.6], [-0.31, 1.4], [-0.26, 1.15], [-0.36, 0.8],
]
// prettier-ignore
const FRONT_VIEW = [
  [0.1, 2.06], [0.105, 1.99], [0.1, 1.95], [0.1, 1.92], [0.165, 1.905], [0.175, 1.83],
  [0.43, 1.79], [0.5, 1.68], [0.51, 1.4], [0.47, 1.15], [0.52, 0.8],
]
/** Hat: crown with a pinched top, and a wide brim that droops past one pitch of the slats. */
const CROWN = { base: 0.135, top: 0.112, baseY: 2.05, topY: 2.25, dent: 0.012 }
const BRIM = { profile: 0.27, front: 0.31, y: 2.06, droop: 0.05, thickness: 0.062 }

const blend = (from, to, share) => from + (to - from) * share

/** Closed outline of head and coat for a turn of 0 (profile, walking right) to 1 (facing the room). */
export function figureOutline(turn) {
  const side = (points, mirror) =>
    points.map(([x, y], index) => [blend(x, FRONT_VIEW[index][0] * mirror, turn), blend(y, FRONT_VIEW[index][1], turn)])
  return [...side(PROFILE_FRONT, 1), ...side(PROFILE_BACK, -1).reverse()]
}

function drawHat(context, turn) {
  const { base, top, baseY, topY, dent } = CROWN
  context.beginPath()
  context.moveTo(-base, baseY)
  context.lineTo(-top, topY - 0.02)
  context.quadraticCurveTo(-top * 0.8, topY + 0.01, 0, topY - dent)
  context.quadraticCurveTo(top * 0.8, topY + 0.01, top, topY - 0.02)
  context.lineTo(base, baseY)
  context.closePath()
  context.fill()
  const reach = blend(BRIM.profile, BRIM.front, turn)
  context.lineCap = 'round'
  context.lineWidth = BRIM.thickness
  context.beginPath()
  context.moveTo(-reach, BRIM.y - BRIM.droop)
  context.quadraticCurveTo(0, BRIM.y + BRIM.droop, reach, BRIM.y - BRIM.droop)
  context.quadraticCurveTo(0, BRIM.y, -reach, BRIM.y - BRIM.droop)
  context.fill()
  context.stroke()
}

function traceSmooth(context, points) {
  const middle = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
  context.beginPath()
  context.moveTo(...middle(points.at(-1), points[0]))
  points.forEach((point, index) => context.quadraticCurveTo(...point, ...middle(point, points[(index + 1) % points.length])))
  context.closePath()
}

/** Sleeve and fist hanging from the shoulder; `angle` swings it forward (radians). */
function drawArm(context, shoulderX, angle) {
  const shoulder = [shoulderX, 1.6]
  const elbow = [shoulder[0] + Math.sin(angle) * 0.36, shoulder[1] - Math.cos(angle) * 0.36]
  const bend = angle + 0.3
  const fist = [elbow[0] + Math.sin(bend) * 0.36, elbow[1] - Math.cos(bend) * 0.36]
  context.lineCap = 'round'
  context.lineJoin = 'round'
  context.lineWidth = 0.17
  context.beginPath()
  context.moveTo(...shoulder)
  context.lineTo(...elbow)
  context.lineTo(...fist)
  context.stroke()
}

/** Draws the pose (figurePose) as an opaque shape on a transparent canvas. */
export function drawFigure(context, { z, swing, sink, turn, scale }) {
  const pixels = FIGURE_CANVAS_SIZE / AREA
  context.setTransform(1, 0, 0, 1, 0, 0)
  context.clearRect(0, 0, FIGURE_CANVAS_SIZE, FIGURE_CANVAS_SIZE)
  context.fillStyle = '#000'
  context.strokeStyle = '#000'
  const size = SHADOW_SCALE * scale * pixels
  const chestY = FEET_Y + SHADOW_SCALE * (CHEST - 0.02 * sink)
  context.setTransform(size, 0, 0, -size, (LEFT_Z - z) * pixels, FIGURE_CANVAS_SIZE - (chestY - BOTTOM_Y) * pixels)
  context.rotate(-0.012 * sink)
  context.translate(0, -CHEST)
  traceSmooth(context, figureOutline(turn))
  context.fill()
  drawHat(context, turn)
  if (turn < 1) {
    const reach = 0.42 * swing * (1 - turn)
    drawArm(context, blend(0, 0.3, turn), reach)
    drawArm(context, blend(0, -0.3, turn), -reach)
  }
}

const figureMap = { value: null }
const figureOn = { value: 0 }

/** Shows the canvas texture on the wall; null takes the figure away. */
export function setFigureTexture(texture) {
  figureMap.value = texture
  figureOn.value = texture ? 1 : 0
}

const glsl = (value) => value.toFixed(4)
const PENUMBRA = 0.011

const FRAGMENT_PARS = `
uniform sampler2D figureMap;
uniform float figureOn;
float figureShadow() {
\tvec2 point = vec2( ${glsl(LEFT_Z)} - vWallPoint.x, vWallPoint.y - ${glsl(BOTTOM_Y)} ) / ${glsl(AREA)};
\tif ( figureOn == 0.0 || point.x < 0.0 || point.x > 1.0 || point.y < 0.0 || point.y > 1.0 ) return 0.0;
\t// Nine taps soften the outline like the light's penumbra.
\tfloat cover = 0.0;
\tfor ( int i = - 1; i <= 1; i ++ ) for ( int j = - 1; j <= 1; j ++ )
\t\tcover += textureLod( figureMap, point + vec2( float( i ), float( j ) ) * ${glsl(PENUMBRA / AREA)}, 0.0 ).a;
\treturn cover / 9.0 * 0.97;
}`

const TRAIN_LINE = 'directLight.color *= 1.0 - trainShadow();'

/** Adds the figure to a wall shader already patched by the passing train (Wall.jsx). */
export const WINDOW_FIGURE_PATCH = {
  key: 'window-figure',
  apply(shader) {
    shader.uniforms.figureMap = figureMap
    shader.uniforms.figureOn = figureOn
    shader.fragmentShader = shader.fragmentShader
      .replace('varying vec2 vWallPoint;', `varying vec2 vWallPoint;${FRAGMENT_PARS}`)
      .replace(TRAIN_LINE, `${TRAIN_LINE}\n\t\tdirectLight.color *= 1.0 - figureShadow();`)
  },
}
