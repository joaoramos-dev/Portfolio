import { createAssetUrls } from './assetManifest.js'

// Content hashes written by scripts/assets/write_asset_revisions.mjs. Loaded through a glob
// so the app still builds (with the fallback revisions) when the file does not exist.
const revisionModules = import.meta.glob('../data/assetRevisions.json', { eager: true, import: 'default' })
const revisions = Object.values(revisionModules)[0] ?? {}

/** URLs of every runtime asset, resolved against the deploy base path. */
export const ASSET_URLS = createAssetUrls({ base: import.meta.env.BASE_URL, revisions })
