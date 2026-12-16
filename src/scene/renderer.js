import { ACESFilmicToneMapping, SRGBColorSpace } from 'three'
import { ASSET_URLS } from '../config/assets.js'
import { initKTX2Support } from '../lib/ktx2/sharedLoader.js'
import { preloadOptionalSharedKTX2 } from '../lib/ktx2/useSharedKTX2.js'
import { useRoomModel } from './models/useRoomModel.js'
import { useWallPlantModel } from './models/useWallPlantModel.js'

/**
 * One-time renderer setup, run from the Canvas onCreated callback: colour management, and
 * the KTX2 format detection that every compressed-texture download waits for. The lightmaps
 * and the models with KTX2 textures (room, wall plant) start downloading as soon as it has run.
 */
export function initRenderer(gl) {
  gl.outputColorSpace = SRGBColorSpace
  gl.toneMapping = ACESFilmicToneMapping
  gl.toneMappingExposure = 1
  initKTX2Support(gl)
  Object.values(ASSET_URLS.lightmaps).forEach(preloadOptionalSharedKTX2)
  useRoomModel.preload()
  useWallPlantModel.preload()
}
