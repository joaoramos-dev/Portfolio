import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { assetUrl, PRELOADED_MODEL_PATHS } from './src/config/assetManifest.js'
import { getPersonSchema } from './src/data/profile.js'

const ASSET_REVISIONS_FILE = fileURLToPath(new URL('./src/data/assetRevisions.json', import.meta.url))

/** Content hashes from `npm run assets:revisions`; empty (fallback revisions) when absent. */
function readAssetRevisions() {
  try {
    return JSON.parse(readFileSync(ASSET_REVISIONS_FILE, 'utf8'))
  } catch {
    return {}
  }
}

/**
 * Adds to index.html what is generated from src/: the <link rel="preload"> tags for the 3D
 * models (same URLs, revisions included, as src/config/assets.js, so the app reuses the
 * preloaded responses) and the schema.org Person JSON-LD from src/data/profile.js.
 */
function htmlHeadPlugin() {
  let base = '/'
  return {
    name: 'portfolio-html-head',
    configResolved(config) {
      base = config.base
    },
    transformIndexHtml() {
      const revisions = readAssetRevisions()
      const preloads = PRELOADED_MODEL_PATHS.map((path) => ({
        tag: 'link',
        attrs: { rel: 'preload', as: 'fetch', type: 'model/gltf-binary', crossorigin: true, href: assetUrl(path, { base, revisions }) },
        injectTo: 'head',
      }))
      const personSchema = {
        tag: 'script',
        attrs: { type: 'application/ld+json' },
        children: JSON.stringify(getPersonSchema()).replaceAll('<', '\u003c'),
        injectTo: 'head',
      }
      return [...preloads, personSchema]
    },
  }
}

// Packages bundled into the long-cached 'three' and 'vendor' chunks (see codeSplitting).
const THREE_CHUNK_MODULES =
  /[\\/]node_modules[\\/](three|three-stdlib|postprocessing|@react-three|maath|troika-|camera-controls|meshline|stats-gl|detect-gpu)/
const VENDOR_CHUNK_MODULES = /[\\/]node_modules[\\/](react|react-dom|scheduler|gsap)[\\/]/

export default defineConfig({
  base: process.env.VITE_BASE_PATH || '/',
  plugins: [react(), htmlHeadPlugin()],
  build: {
    // The whole page is the 3D scene, so the `three` chunk (~1.25 MB, ~350 KB gzip) is
    // needed up front anyway: lazy-loading the scene would only delay its boot screen.
    // It is a separate, long-cached chunk; raise the warning limit to match it.
    chunkSizeWarningLimit: 1300,
    rolldownOptions: {
      output: {
        // Keep the large, rarely-changing 3D libraries in their own cached chunk.
        // A group also captures its modules' dependencies, so 'vendor' runs first:
        // otherwise React would be pulled into 'three' through @react-three/fiber.
        codeSplitting: {
          groups: [
            { name: 'three', test: THREE_CHUNK_MODULES, priority: 10 },
            { name: 'vendor', test: VENDOR_CHUNK_MODULES, priority: 20 },
          ],
        },
      },
    },
  },
})
