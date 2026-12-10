import { useEffect, useMemo } from 'react'
import { useGLTF } from '@react-three/drei'
import { ASSET_URLS } from '../../config/assets.js'
import { MURAL_WALL_SHIFT } from '../../config/scene.js'
import { useT } from '../../i18n/index.js'
import { createCaseCardTexture, getCaseCardKind } from '../textures/caseCards.js'
import { mapMaterials } from './materials.js'

/**
 * Case cards, pins and string on the mural board. Materials named *_Content get a painted
 * canvas texture with the card text in the current language.
 */
export function useMuralPropsModel() {
  const { scene } = useGLTF(ASSET_URLS.models.muralProps)
  const t = useT()
  const mural = useMemo(() => {
    const cardCopy = t('caseCards')
    const clone = scene.clone(true)
    const ownedMaterials = []
    clone.traverse((node) => {
      if (!node.isMesh) return
      node.castShadow = true
      node.receiveShadow = true
      ownedMaterials.push(
        ...mapMaterials(node, (material) => {
          const owned = material.clone()
          if (owned.name.endsWith('_Content')) {
            owned.map = createCaseCardTexture(getCaseCardKind(owned.name), cardCopy)
            owned.color.set('#ffffff')
            owned.roughness = 0.94
            owned.needsUpdate = true
          }
          return owned
        }),
      )
    })
    clone.position.x += MURAL_WALL_SHIFT
    clone.userData.ownedMaterials = ownedMaterials
    return clone
  }, [scene, t])
  useEffect(
    () => () => {
      for (const material of mural.userData.ownedMaterials) {
        // The painted card canvases are owned here; glTF textures are not.
        if (material.name.endsWith('_Content')) material.map?.dispose()
        material.dispose()
      }
    },
    [mural],
  )
  return mural
}

useMuralPropsModel.preload = () => useGLTF.preload(ASSET_URLS.models.muralProps)
