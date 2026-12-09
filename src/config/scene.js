// Static layout of the 3D scene: camera views, interaction volumes, emitters and render limits.
// World units are metres (Y up); the desk faces +X, the wall stands at x = -0.2.
import { rotateAroundY } from '../lib/math/crt.js'

// --- CRT monitor placement ----------------------------------------------------------------

/** The CRT asset is turned by this yaw (radians) around CRT_PIVOT ([x, z]) on the desk. */
export const CRT_YAW = -0.2688
export const CRT_PIVOT = [0.08, 0.476]
export const rotateCrtPoint = (point) => rotateAroundY(point, CRT_PIVOT, CRT_YAW)

/** Centre of the CRT glass in world space (anchor of the hidden terminal <input>). */
export const CRT_SCREEN_CENTER = rotateCrtPoint([0.32, 1.244, 0.4945])
export const CRT_SCREEN_ROTATION = [0, Math.PI / 2 + CRT_YAW, 0]

/**
 * The terminal is drawn on a canvas of `width` x `height` CSS pixels (rendered at `scale`x),
 * mapped onto the part of the monitor mesh whose UVs fall inside `uvBounds`.
 */
export const CRT_SCREEN = {
  width: 302,
  height: 245,
  scale: 2,
  uvBounds: { minU: 0.331, maxU: 0.488, minV: 0.329, maxV: 0.436 },
  /** Offset along the glass normal that keeps the screen overlay above the monitor surface. */
  surfaceOffset: 0.0015,
}

/** Keeps the hidden terminal <input> above every other drei <Html> layer. */
export const TERMINAL_HTML_Z_INDEX_RANGE = [16777271, 0]

/** The lamp asset is pushed this far back so its base sits fully on the table. */
export const LAMP_TABLE_INSET = 0.09

// --- Camera -------------------------------------------------------------------------------

export const CAMERA_FOV = 34
export const CAMERA_CLIP = { near: 0.1, far: 40 }

export const CAMERA_VIEWS = {
  overview: { position: [3.15, 1.75, 1.15], target: [0.18, 0.88, 1.16] },
  computer: { position: [1.65, 1.2, 0.93], target: CRT_SCREEN_CENTER },
  mural: { position: [1.15, 1.35, 1.47], target: [-0.12, 1.31, 1.46] },
  photo: { position: [0.5, 0.87, 1.19], target: [-0.034, 0.82, 1.116] },
}

/** Narrow screens get a wider, farther overview so the whole desk stays in frame. */
export const COMPACT_OVERVIEW = {
  maxWidth: 600,
  fov: 72,
  view: { position: [5.2, 2.4, 1.15], target: CAMERA_VIEWS.overview.target },
}

/** Focusable views (every camera view except the overview). */
export const FOCUS_TARGETS = Object.keys(CAMERA_VIEWS).filter((key) => key !== 'overview')

export const CAMERA_TWEEN = { duration: 1.9, ease: 'power3.inOut' }
/** Hotspots stay disabled until the camera tween has settled (tween + a short margin). */
export const CAMERA_SETTLE_MS = CAMERA_TWEEN.duration * 1000 + 150

// --- Interaction --------------------------------------------------------------------------

/** Invisible boxes that make the focusable objects clickable from the overview. */
export const HOTSPOTS = [
  { focus: 'computer', position: [0.08, 1.12, 0.476], size: [0.7, 0.74, 0.72] },
  { focus: 'mural', position: [-0.12, 1.31, 1.38], size: [0.09, 0.62, 0.82] },
  { focus: 'photo', position: [-0.03, 0.82, 1.12], size: [0.24, 0.27, 0.14] },
]

// --- Effects ------------------------------------------------------------------------------

/** Raymarched smoke plumes: the cigarette in the ashtray and the coffee mug. */
export const SMOKE_EMITTERS = [
  { id: 'cigarette', position: [-0.034, 0.819, 1.436], rise: 0.36, width: 0.15, opacity: 0.72, color: '#c2beb8', fillDuration: 7 },
  { id: 'coffee', position: [0.49, 0.78, 1.61], opacity: 0.62, fillDuration: 8.5, startDelay: 0.65 },
]

// --- Backdrop -----------------------------------------------------------------------------

/** Climbing plant on the wall: stem control points and leaves (size = [width, height]). */
export const WALL_PLANT = {
  stem: [
    [-0.147, 2.92, -0.24],
    [-0.146, 2.42, -0.13],
    [-0.145, 1.88, 0.1],
    [-0.144, 1.3, 0.04],
  ],
  leafX: -0.139,
  leaves: [
    { y: 2.77, z: -0.2, angle: -0.98, size: [0.12, 0.2], color: '#424a28' },
    { y: 2.68, z: -0.06, angle: 0.9, size: [0.13, 0.23], color: '#515a32' },
    { y: 2.56, z: -0.24, angle: -1.08, size: [0.14, 0.22], color: '#5b6135' },
    { y: 2.45, z: -0.03, angle: 0.82, size: [0.11, 0.19], color: '#384326' },
    { y: 2.33, z: -0.17, angle: -0.92, size: [0.15, 0.24], color: '#62673a' },
    { y: 2.21, z: 0.04, angle: 0.98, size: [0.12, 0.21], color: '#454e2b' },
    { y: 2.1, z: -0.1, angle: -1.12, size: [0.14, 0.23], color: '#515a31' },
    { y: 1.98, z: 0.13, angle: 0.88, size: [0.12, 0.2], color: '#63673b' },
    { y: 1.86, z: -0.03, angle: -0.94, size: [0.15, 0.24], color: '#404a29' },
    { y: 1.74, z: 0.2, angle: 1.04, size: [0.13, 0.22], color: '#596136' },
    { y: 1.62, z: 0.01, angle: -1.02, size: [0.14, 0.22], color: '#4b542e' },
    { y: 1.5, z: 0.19, angle: 0.96, size: [0.11, 0.19], color: '#62683b' },
    { y: 1.39, z: 0.04, angle: -0.9, size: [0.13, 0.2], color: '#454d2b' },
  ],
}

// --- Rendering ----------------------------------------------------------------------------

export const BACKGROUND_COLOR = '#100b08'
export const FOG = { color: BACKGROUND_COLOR, near: 8, far: 18 }

/**
 * Pixel-ratio range for adaptive resolution. Never render below CSS resolution: adaptive
 * scaling only trims supersampling, so weak GPUs stay sharp instead of dropping to 0.75.
 */
export const MAX_DPR = typeof window === 'undefined' ? 1 : Math.min(Math.max(window.devicePixelRatio || 1, 1), 1.25)
export const MIN_DPR = 1
export const DPR_STEP = 0.25

/**
 * The realtime key light (warm window light). Every other light is baked into the lightmaps;
 * this one stays realtime for the metal highlights and the slat/desk shadows.
 */
export const KEY_LIGHT = {
  position: [3.5, 3.2, 3.4],
  intensity: 0.72,
  color: '#ffbd78',
  shadow: {
    mapSize: 1024,
    camera: { near: 0.1, far: 12, left: -4, right: 4, top: 4, bottom: -2 },
    bias: -0.00015,
    radius: 3,
  },
}
