// One KTX2Loader (and one Basis transcoder worker pool) for the whole scene: the room GLB's
// compressed textures, the lightmaps and the floor/wall textures all decode through it.
//
// Lifetime is reference counted: the scene holds a reference while mounted and every
// in-flight decode holds one until it settles, so the worker pool is only torn down once
// nothing can still be using it. The release is deferred so React StrictMode's dev-only
// unmount/remount (or a quick remount) reuses the loader instead of rebuilding it.
import { KTX2Loader } from 'three-stdlib'
import { ASSET_URLS } from '../../config/assets.js'

const WORKER_LIMIT = 2
const DISPOSE_DELAY_MS = 1000

let loader = null
let references = 0
let disposeTimer = 0

function disposeIfUnused() {
  disposeTimer = 0
  if (references > 0 || !loader) return
  loader.dispose()
  loader = null
}

/** Takes a reference on the shared loader; returns the (idempotent) release function. */
export function retainKTX2Loader() {
  references += 1
  window.clearTimeout(disposeTimer)
  disposeTimer = 0
  let released = false
  return () => {
    if (released) return
    released = true
    references -= 1
    if (references === 0) disposeTimer = window.setTimeout(disposeIfUnused, DISPOSE_DELAY_MS)
  }
}

/** KTX2Loader whose loads (including those issued by GLTFLoader) hold a reference while decoding. */
class TrackedKTX2Loader extends KTX2Loader {
  load(url, onLoad, onProgress, onError) {
    const release = retainKTX2Loader()
    try {
      super.load(
        url,
        (texture) => {
          release()
          onLoad?.(texture)
        },
        onProgress,
        (error) => {
          release()
          onError?.(error)
        },
      )
    } catch (error) {
      release()
      throw error
    }
  }
}

/**
 * The shared loader, created on first use. It can only decode after
 * initKTX2Support(renderer) has run (see scene/renderer.js).
 */
export function getKTX2Loader() {
  if (!loader) loader = new TrackedKTX2Loader().setTranscoderPath(ASSET_URLS.basisTranscoder).setWorkerLimit(WORKER_LIMIT)
  return loader
}

/** Detects the GPU's compressed-texture formats; must run before the first decode. */
export function initKTX2Support(renderer) {
  getKTX2Loader().detectSupport(renderer)
}

/**
 * GLTFLoader extension hook for models with KHR_texture_basisu. Pass this same function to
 * both useGLTF and useGLTF.preload so they share drei's loader cache key.
 */
export const withSharedKTX2 = (gltfLoader) => gltfLoader.setKTX2Loader(getKTX2Loader())
