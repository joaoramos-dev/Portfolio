import { useEffect, useMemo } from 'react'
import { useGLTF } from '@react-three/drei'
import { ASSET_URLS } from '../../config/assets.js'
import { buildCrtScreenGeometry } from './crtScreenGeometry.js'

/**
 * The CRT monitor and computer case. The asset only carries geometry: each mesh borrows the
 * room's material of the same name, so both share textures and the props lightmap.
 * Returns the model and the screen overlay geometry (null if the monitor mesh is missing).
 */
export function useCrtModel(room) {
  const { scene } = useGLTF(ASSET_URLS.models.crt)
  const crt = useMemo(() => {
    const clone = scene.clone(true)
    clone.traverse((node) => {
      if (!node.isMesh) return
      const source = room.getObjectByName(node.name)
      if (source?.isMesh) node.material = source.material
      node.castShadow = true
      // Every part receives shadows: the key light only enters through the window (window.js),
      // so without the window wall's shadow the monitor would catch the street light.
      node.receiveShadow = true
    })
    return clone
  }, [scene, room])
  const screenGeometry = useMemo(() => buildCrtScreenGeometry(crt), [crt])
  useEffect(() => () => screenGeometry?.dispose(), [screenGeometry])
  return { crt, screenGeometry }
}

useCrtModel.preload = () => useGLTF.preload(ASSET_URLS.models.crt)
