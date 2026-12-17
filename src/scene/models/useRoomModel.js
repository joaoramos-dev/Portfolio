import { useEffect, useMemo } from 'react'
import { useThree } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import { ASSET_URLS } from '../../config/assets.js'
import { MURAL_WALL_SHIFT } from '../../config/scene.js'
import { withSharedKTX2 } from '../../lib/ktx2/sharedLoader.js'
import { ROOM_GLOW_PATCH } from '../../lib/lightmap/registry.js'
import { disposeMaterials, mapMaterials, tuneMaterialTextures } from './materials.js'

const BULB_PARTS = ['Portfolio_Lamp_Bulb_Base', 'Portfolio_Lamp_Bulb_Glass', 'Portfolio_Lamp_Filament']
const COMPUTER_PARTS = ['Computer', 'Monitor', 'Keyboard', 'Computer_Mouse']
const isBulbPart = (name) => name.startsWith('Portfolio_Lamp_Bulb_') || name === 'Portfolio_Lamp_Filament'
/**
 * Room objects replaced by dedicated assets: the lamp (useLampModel) and the CRT
 * (useCrtModel). They stay in the room GLB because those assets borrow their materials.
 */
const REPLACED_OBJECTS = ['Lamp01', 'Monitor', 'Computer', ...BULB_PARTS]

/**
 * The room GLB (desk, chair, props, mural board) with per-mount material copies, so the
 * tweaks below never touch useGLTF's cached materials.
 */
export function useRoomModel() {
  const { scene } = useGLTF(ASSET_URLS.models.room, undefined, undefined, withSharedKTX2)
  const gl = useThree((state) => state.gl)
  const room = useMemo(() => {
    const clone = scene.clone(true)
    const anisotropy = Math.min(16, gl.capabilities.getMaxAnisotropy())
    const ownedMaterials = []
    clone.traverse((node) => {
      if (!node.isMesh) return
      const isMonitor = node.name === 'Monitor'
      node.castShadow = !isBulbPart(node.name)
      node.receiveShadow = !isBulbPart(node.name) && !isMonitor
      const materials = mapMaterials(node, (material) => material.clone())
      ownedMaterials.push(...materials)
      for (const material of materials) {
        // The CRT asset borrows this material; its normal map does not match the CRT's UVs.
        if (isMonitor && material.normalMap) {
          material.normalMap = null
          material.needsUpdate = true
        }
        // Warm glow so the cork board reads under the dim room light.
        if (node.name === 'PinBoard') {
          material.emissive?.set('#6b3c17')
          material.emissiveIntensity = 0.26
          material.userData.shaderPatch = ROOM_GLOW_PATCH
          material.needsUpdate = true
        }
        // The folding-table frame is powder-coated steel: paint is a dielectric, so it takes
        // the baked light (the source asset marks it as bare metal with no textures).
        if (material.name === 'M_Table_2048') {
          material.metalness = 0
          material.roughness = 0.55
          material.color.set('#d6ccb8')
        }
        // Aged beige plastic for the computer set.
        if (COMPUTER_PARTS.includes(node.name) && material.name === 'M_Computer_2048') {
          material.color.set('#d3b993')
        }
        tuneMaterialTextures(material, anisotropy)
      }
    })
    clone.getObjectByName('PinBoard').position.x += MURAL_WALL_SHIFT
    for (const name of REPLACED_OBJECTS) {
      const object = clone.getObjectByName(name)
      if (object) object.visible = false
    }
    clone.userData.ownedMaterials = ownedMaterials
    return clone
  }, [scene, gl])
  useEffect(() => () => disposeMaterials(room.userData.ownedMaterials), [room])
  return room
}

/** Downloads the room model as soon as the KTX2 loader can decode it (see scene/renderer.js). */
useRoomModel.preload = () => useGLTF.preload(ASSET_URLS.models.room, undefined, undefined, withSharedKTX2)
