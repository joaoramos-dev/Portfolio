import { useEffect, useMemo } from 'react'
import { useThree } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import { Vector3 } from 'three'
import { ASSET_URLS } from '../../config/assets.js'
import { withSharedKTX2 } from '../../lib/ktx2/sharedLoader.js'
import { registerVertexLight, unregisterVertexLight } from '../../lib/lightmap/registry.js'
import { disposeMaterials, mapMaterials, tuneMaterialTextures } from './materials.js'

/**
 * The corner the plant hangs in gets almost no light, so at its baked level it would be a black
 * shape. This exposure lifts it to where its leaves read, keeping the baked shading.
 */
const EXPOSURE = 16
/** The plant is lit mostly by the left side of the room, slightly from above (bake fit). */
const LIGHT_DIRECTION = new Vector3(0.45, 0.35, 0.82).normalize()
const LEAF_LIGHT = { relief: 1.4, sheen: 1.2 }

/**
 * Pothos on a wall shelf (scripts/blender/create_wall_plant.py): one mesh for the leaves, one
 * for stems, pot and shelf, both lit by the irradiance baked into their vertices.
 */
export function useWallPlantModel() {
  const { scene } = useGLTF(ASSET_URLS.models.wallPlant, undefined, undefined, withSharedKTX2)
  const gl = useThree((state) => state.gl)
  const invalidate = useThree((state) => state.invalidate)
  const { plant, lit } = useMemo(() => {
    const clone = scene.clone(true)
    const anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy())
    const materials = []
    clone.traverse((node) => {
      if (!node.isMesh) return
      node.castShadow = true
      node.receiveShadow = true
      for (const material of mapMaterials(node, (source) => source.clone())) {
        tuneMaterialTextures(material, anisotropy)
        materials.push({ material, lightScale: node.userData.lightScale })
      }
    })
    return { plant: clone, lit: materials }
  }, [scene, gl])
  useEffect(() => {
    for (const { material, lightScale } of lit) {
      registerVertexLight(material, {
        scale: { room: lightScale.room * EXPOSURE, lamp: lightScale.lamp * EXPOSURE },
        direction: LIGHT_DIRECTION,
        ...(material.normalMap ? LEAF_LIGHT : null),
      })
    }
    invalidate()
    return () => {
      const materials = lit.map(({ material }) => material)
      materials.forEach(unregisterVertexLight)
      disposeMaterials(materials)
    }
  }, [lit, invalidate])
  return plant
}

/** Downloads the plant as soon as the KTX2 loader can decode it (see scene/renderer.js). */
useWallPlantModel.preload = () => useGLTF.preload(ASSET_URLS.models.wallPlant, undefined, undefined, withSharedKTX2)
