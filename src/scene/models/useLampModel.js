import { useEffect, useMemo } from 'react'
import { useGLTF } from '@react-three/drei'
import { ASSET_URLS } from '../../config/assets.js'
import { LAMP_TABLE_INSET } from '../../config/scene.js'
import { disposeMaterials, mapMaterials } from './materials.js'

const UNSHADOWED_PARTS = ['Portfolio_Lamp_Bulb_Glass', 'Portfolio_Lamp_Filament']
/**
 * The bulb glass sits inside the shade and no camera view shows it (hiding it changes no
 * pixel), but its transmission material makes three render the whole scene a second time
 * every frame (152 -> 88 draw calls). It stays in the GLB for a future close-up.
 */
const HIDDEN_PARTS = ['Portfolio_Lamp_Bulb_Glass']

const SHADE = 'Lamp_Shade001'

/**
 * The articulated desk lamp. Like the CRT it borrows the room's materials by mesh name,
 * except the bulb base (brushed metal) and the shade (lit from inside by the bulb), which get
 * their own copies, so this hook never mutates materials owned by useRoomModel.
 */
export function useLampModel(room) {
  const { scene } = useGLTF(ASSET_URLS.models.lamp)
  const lamp = useMemo(() => {
    const clone = scene.clone(true)
    clone.position.z -= LAMP_TABLE_INSET
    const ownedMaterials = []
    clone.traverse((node) => {
      if (!node.isMesh) return
      if (HIDDEN_PARTS.includes(node.name)) node.visible = false
      const source = room.getObjectByName(node.name)
      if (source?.isMesh && source.material) {
        node.material = source.material
        if (node.name === SHADE) {
          ownedMaterials.push(
            ...mapMaterials(node, (material) => {
              const copy = material.clone()
              copy.userData.lampShade = true
              return copy
            }),
          )
        }
        if (node.name === 'Portfolio_Lamp_Bulb_Base') {
          ownedMaterials.push(
            ...mapMaterials(node, (material) => {
              const copy = material.clone()
              copy.metalness = 1
              copy.roughness = Math.max(copy.roughness, 0.28)
              return copy
            }),
          )
        }
      }
      node.castShadow = true
      node.receiveShadow = !UNSHADOWED_PARTS.includes(node.name)
    })
    clone.userData.ownedMaterials = ownedMaterials
    return clone
  }, [scene, room])
  useEffect(() => () => disposeMaterials(lamp.userData.ownedMaterials), [lamp])
  return lamp
}

useLampModel.preload = () => useGLTF.preload(ASSET_URLS.models.lamp)
