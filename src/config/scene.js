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

/**
 * The desk lamp's light. Its diffuse light is baked (SPOT in scripts/blender/bake_lightmap.py,
 * same values); this copy only adds its reflection on glossy materials, which a lightmap
 * cannot hold (lib/lightmap/shaderPatch.js).
 */
export const DESK_LAMP_LIGHT = {
  position: [0.178, 1.6746, 1.7442],
  target: [0.15, 0.95, 1.32],
  intensity: 24,
  angle: 0.88,
  penumbra: 0.9,
  distance: 3.2,
  color: '#ffb85f',
}

/** Centre of the bulb's filament: it lights the inside of the shade (lib/lightmap/shaderPatch.js). */
export const LAMP_FILAMENT_POSITION = [0.183, 1.634, 1.722]

/**
 * The cork board (room model node PinBoard, back face at x = -0.123) and its case cards are
 * moved this far along x so the board hangs on the wall (BACKDROP_WALL, x = -0.225) with a
 * 1 mm mounting gap. Applied in useRoomModel/useMuralPropsModel and in the lightmap bake.
 */
export const MURAL_WALL_SHIFT = -0.101
const shiftX = ([x, y, z]) => [x + MURAL_WALL_SHIFT, y, z]

/** Strength of the studio reflections at full room power. */
export const ENVIRONMENT_INTENSITY = 0.12

// --- Camera -------------------------------------------------------------------------------

export const CAMERA_FOV = 34
export const CAMERA_CLIP = { near: 0.1, far: 40 }

export const CAMERA_VIEWS = {
  overview: { position: [3.15, 1.75, 1.15], target: [0.18, 0.88, 1.16] },
  computer: { position: [1.65, 1.2, 0.93], target: CRT_SCREEN_CENTER },
  mural: { position: shiftX([1.15, 1.35, 1.47]), target: shiftX([-0.12, 1.31, 1.46]) },
  photo: { position: [0.5, 0.87, 1.19], target: [-0.034, 0.82, 1.116] },
  // Only for the easter egg behind the poster (config/intruder.js); not in the HUD.
  window: { position: [2.35, 1.5, 2.45], target: [-0.225, 1.56, 2.97] },
}

/** Narrow screens get a wider, farther overview so the whole desk stays in frame. */
export const COMPACT_OVERVIEW = {
  maxWidth: 600,
  fov: 72,
  view: { position: [5.2, 2.4, 1.15], target: CAMERA_VIEWS.overview.target },
}

/** Upright screens step back from the window, up to this many times the distance, to fit it. */
export const WINDOW_VIEW_FIT = { aspect: 1.25, maxPullBack: 1.75 }

/** Focus views in the bottom HUD's order, left to right (SceneNav). */
export const FOCUS_TARGETS = ['mural', 'photo', 'computer']

/**
 * Slow push-in while the room lights up. The camera starts `pullBack` farther from the overview's
 * target and `lift` metres higher, and settles on the overview.
 */
export const CAMERA_OPENING = { pullBack: 0.07, lift: 0.05, duration: 8, ease: 'sine.out' }

export const CAMERA_TWEEN = { duration: 1.9, ease: 'power3.inOut' }
/** Hotspots stay disabled until the camera tween has settled (tween + a short margin). */
export const CAMERA_SETTLE_MS = CAMERA_TWEEN.duration * 1000 + 150

/** Camera move between two mural steps (whole board or one paper); shorter than a focus change. */
export const MURAL_STEP_TWEEN = { duration: 0.9, ease: 'power2.inOut' }
/** Mural input stays paused until the step tween has settled. */
export const MURAL_STEP_SETTLE_MS = MURAL_STEP_TWEEN.duration * 1000 + 80

// --- Effects ------------------------------------------------------------------------------

/** Raymarched smoke plumes: the cigarette in the ashtray and the coffee mug. */
export const SMOKE_EMITTERS = [
  { id: 'cigarette', position: [-0.034, 0.819, 1.436], rise: 0.36, width: 0.15, opacity: 0.72, color: '#c2beb8', fillDuration: 7 },
  { id: 'coffee', position: [0.49, 0.78, 1.61], opacity: 0.62, fillDuration: 8.5, startDelay: 0.65 },
]

// --- Backdrop -----------------------------------------------------------------------------

/**
 * Back wall plane (three.js units, metres), shared by Wall.jsx, the wall texture baker and the
 * Blender lightmap bake. Wide enough that ultrawide screens (21:9) never see past its edges.
 */
export const BACKDROP_WALL = { position: [-0.225, 1.42, 1.4], size: [6, 2.9] }

const WALL_X = BACKDROP_WALL.position[0]

/**
 * Baseboard flush against the wall: a 16 mm skirt board with a 22 mm cap on top. Kept thin
 * (as real ones are) so the desk's back legs stand in front of it, never inside it.
 * size: [depth (x), height (y)]; center: [x, y]; both run the full wall length.
 */
export const BACKDROP_BASEBOARD = {
  length: BACKDROP_WALL.size[0] + 0.05,
  skirt: { size: [0.016, 0.3], center: [WALL_X + 0.008, 0.18] },
  rail: { size: [0.022, 0.035], center: [WALL_X + 0.011, 0.33] },
}

/**
 * The window the key light comes through (WindowOccluders.jsx and the lightmap bake). An
 * invisible wall at x = planeX, between the light and the room, blocks the key light except
 * through an opening with blind slats. The opening is placed (src/scene/backdrop/window.js)
 * so the light lands on wallBand of the back wall: a narrow strip at the far left of the view.
 */
export const WINDOW = {
  planeX: 1.6,
  wallBand: { y: [0.8, 2.95], z: [2.45, 3.9] },
  slats: { pitch: 0.09, thickness: 0.045, depth: 0.02 },
  extent: { y: [-3, 9], z: [-7, 12] },
  thickness: 0.05,
}

/**
 * Elevated metro train that now and then passes outside the window and shades the striped light
 * (src/scene/backdrop/passingTrain.js). Sizes are the shadow's, in metres on the back wall, at
 * 1:4 of a real train: 18 m cars, 2.75 m high, windows every 1.75 m, at about 60 km/h.
 * blur: how far the shadow smears along the track (the eye's persistence plus the penumbra).
 * glass: light that still gets through two rows of windows.
 * The windows pass faster than three times a second, so blur and glass must keep their contrast
 * low (photosensitivity; see WINDOW_FLICKER and its test).
 */
export const PASSING_TRAIN = {
  cars: 5,
  speed: 4.2,
  firstWait: [9, 14],
  wait: [35, 70],
  car: { floor: 1.06, roof: 1.75, gap: 0.12, endWall: 0.2, windows: 9 },
  window: { pitch: 0.44, width: 0.31, y: [1.375, 1.62] },
  blur: 0.22,
  softness: 0.02,
  glass: 0.75,
  darkness: 0.94,
}
/**
 * Framed print on the wall, left of the desk lamp: centre and print size in three.js metres.
 * printSize matches the 1024 x 1132 px print of scripts/assets/compose_poster.mjs.
 * ambient: emissive tint standing in for the baked light the wall gets there (Poster.jsx).
 */
export const BACKDROP_POSTER = { center: [WALL_X, 1.47, 2.27], printSize: [0.3, 0.332], frameWidth: 0.02, depth: 0.022, ambient: '#5a4330' }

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
/** Fixed pixel ratio of the lite mode (WebGL rendered in software, see lib/webgl.js). */
export const LITE_DPR = 0.75
/** Key light intensity in lite mode: no shadow map, so a dim unshadowed fill instead. */
export const LITE_KEY_INTENSITY = 0.8

/**
 * The realtime key light: street light through the window (WINDOW), aimed at the origin.
 * Every other light is baked into the lightmaps. Its direction must stay (3.5, 3.2, 3.4), the
 * realtime sun of scripts/blender/bake_lightmap.py; it sits 3x that far out so the window wall
 * (x = WINDOW.planeX) is inside its shadow camera.
 */
export const KEY_LIGHT = {
  name: 'KeyLight',
  position: [10.5, 9.6, 10.2],
  intensity: 20,
  color: '#ffa15a',
  shadow: {
    mapSize: 2048,
    camera: { near: 0.5, far: 30, left: -5, right: 5, top: 5, bottom: -3 },
    bias: -0.00015,
    // three 0.187 dropped PCFSoftShadowMap; PCFShadowMap (Canvas shadows="percentage") honours this radius
    // (in texels), unlike PCFSoft, which ignored it. 1.5 matches the old blind-stripe softness.
    radius: 1.5,
  },
}
