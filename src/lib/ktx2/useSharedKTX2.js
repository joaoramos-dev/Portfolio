import { useEffect } from 'react'
import { useThree } from '@react-three/fiber'
import { preload, suspend } from 'suspend-react'
import { getKTX2Loader } from './sharedLoader.js'

function loadTexture(url) {
  return new Promise((resolve, reject) => getKTX2Loader().load(url, resolve, undefined, reject))
}

// Optional textures resolve to null on failure (logged once per URL) instead of rejecting,
// so a missing lightmap degrades the lighting rather than the whole subtree.
function loadTextures(urls, optional) {
  return Promise.all(
    urls.map((url) => {
      const load = loadTexture(url)
      return optional
        ? load.catch((error) => {
            console.warn(`[ktx2] optional texture failed to load: ${url}`, error)
            return null
          })
        : load
    }),
  )
}

const cacheKey = (urls, optional) => ['shared-ktx2', optional ? 'optional' : 'required', ...urls]

/** Starts an optional single-texture load; shares its result with useSharedKTX2(url, { optional: true }). */
export function preloadOptionalSharedKTX2(url) {
  preload(() => loadTextures([url], true), cacheKey([url], true))
}

/**
 * Suspends until the KTX2 texture(s) are decoded by the shared loader. Unlike drei's
 * useKTX2 this never constructs another KTX2Loader, so the scene keeps one worker pool.
 * Accepts one URL or an array; with `optional`, failed textures come back as null.
 * Textures stay cached (and owned) by the suspend cache: callers must not dispose them.
 */
export function useSharedKTX2(input, { optional = false } = {}) {
  const gl = useThree((state) => state.gl)
  const urls = Array.isArray(input) ? input : [input]
  const textures = suspend(() => loadTextures(urls, optional), cacheKey(urls, optional))
  // Same upload workaround drei's useKTX2 applies (three.js#22696): push the
  // compressed textures to the GPU immediately instead of on first render.
  useEffect(() => {
    textures.forEach((texture) => {
      if (texture) gl.initTexture(texture)
    })
  }, [gl, textures])
  return Array.isArray(input) ? textures : textures[0]
}
