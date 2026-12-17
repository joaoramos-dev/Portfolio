// Runtime assets served from public/, as paths relative to the site base.
// Pure module (no Vite or browser APIs): vite.config.js imports it to emit the
// <link rel="preload"> tags, and src/config/assets.js turns it into the URLs the app loads.

/** Web copies built by `npm run optimize:models` (KTX2 room and plant textures, WebP + meshopt for the rest). */
export const MODEL_PATHS = {
  room: 'models/web/desk_room_web.glb',
  crt: 'models/web/crt_alinhado.glb',
  muralProps: 'models/web/mural_case_props.glb',
  lamp: 'models/web/desk_lamp_realistic.glb',
  wallPlant: 'models/web/wall_plant.glb',
}

/**
 * Baked lighting (scripts/blender/bake_lightmap.py -> npm run encode:lightmaps).
 * Room atlases hold every baked light except the lamp; the *Lamp atlases hold the desk-lamp
 * spot only, so it can flicker independently (see src/lib/lightmap/registry.js).
 */
export const LIGHTMAP_PATHS = {
  props: 'textures/lightmap/lightmap_props.ktx2',
  backdrop: 'textures/lightmap/lightmap_backdrop.ktx2',
  propsLamp: 'textures/lightmap/lightmap_props_lamp.ktx2',
  backdropLamp: 'textures/lightmap/lightmap_backdrop_lamp.ktx2',
}

/** Floor material: KTX2 (ETC1S diffuse + UASTC roughness/normal) from `npm run encode:textures`. */
export const FLOOR_TEXTURE_PATHS = {
  albedo: 'textures/wood_table_001/wood_table_001_diff_1k.ktx2',
  roughness: 'textures/wood_table_001/wood_table_001_rough_1k.ktx2',
  normal: 'textures/wood_table_001/wood_table_001_nor_gl_1k.ktx2',
}

/** Wall material baked offline by `npm run bake:wall`. */
export const WALL_TEXTURE_PATHS = {
  albedo: 'textures/backdrop_wall/wall_albedo.ktx2',
  roughness: 'textures/backdrop_wall/wall_roughness.ktx2',
  normal: 'textures/backdrop_wall/wall_normal.ktx2',
  poster: 'textures/backdrop_wall/poster_re2.ktx2',
}

/** Basis transcoder (copied from three/examples) used by the shared KTX2Loader. */
export const BASIS_TRANSCODER_PATH = 'basis/'

/** Public repositories list written by scripts/sync_github_projects.mjs. */
export const PROJECTS_DATA_PATH = 'data/projects.json'

/** Size of every model, texture and decoder file the scene downloads, for the loading line (a unit test keeps it true). */
export const SCENE_DOWNLOAD_BYTES = 13_600_000

/** Models preloaded from index.html so their download starts in parallel with the JS bundle. */
export const PRELOADED_MODEL_PATHS = [MODEL_PATHS.room, MODEL_PATHS.crt, MODEL_PATHS.muralProps, MODEL_PATHS.lamp, MODEL_PATHS.wallPlant]

// Manual cache-busting revisions, used only for assets missing from
// src/data/assetRevisions.json (content hashes written by `npm run assets:revisions`).
const MODEL_FALLBACK_REVISION = 'web-ktx2-20261209-2'
const LIGHTMAP_FALLBACK_REVISION = 'lm-20261209-3'
const FALLBACK_REVISIONS = {
  ...Object.fromEntries(Object.values(MODEL_PATHS).map((path) => [path, MODEL_FALLBACK_REVISION])),
  ...Object.fromEntries(Object.values(LIGHTMAP_PATHS).map((path) => [path, LIGHTMAP_FALLBACK_REVISION])),
}

/**
 * Absolute URL of a public asset with its cache-busting revision.
 * `revisions` maps public paths to content hashes; unknown paths use the fallback revision.
 */
export function assetUrl(path, { base = '/', revisions = {} } = {}) {
  const revision = revisions[path] ?? FALLBACK_REVISIONS[path]
  return revision ? `${base}${path}?v=${encodeURIComponent(revision)}` : `${base}${path}`
}

const mapValues = (object, transform) => Object.fromEntries(Object.entries(object).map(([key, value]) => [key, transform(value)]))

/** Every runtime asset URL, grouped like the path tables above. */
export function createAssetUrls({ base = '/', revisions = {} } = {}) {
  const url = (path) => assetUrl(path, { base, revisions })
  return {
    models: mapValues(MODEL_PATHS, url),
    lightmaps: mapValues(LIGHTMAP_PATHS, url),
    floorTextures: mapValues(FLOOR_TEXTURE_PATHS, url),
    wallTextures: mapValues(WALL_TEXTURE_PATHS, url),
    basisTranscoder: `${base}${BASIS_TRANSCODER_PATH}`,
    projectsData: `${base}${PROJECTS_DATA_PATH}`,
  }
}
