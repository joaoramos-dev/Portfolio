import { useEffect, useMemo } from 'react'
import { useThree } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import { Matrix4, Mesh } from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { ASSET_URLS } from '../../config/assets.js'
import { MURAL_WALL_SHIFT } from '../../config/scene.js'
import { useT } from '../../i18n/index.js'
import { useScene } from '../SceneContext.js'
import MURAL from '../../data/mural.json'
import { createMuralPaperTexture } from '../textures/muralPapers.js'
import { createTwineTextures } from '../textures/twine.js'
import { mapMaterials } from './materials.js'

const PAPERS = new Map(MURAL.papers.map((paper) => [paper.id, paper]))
const CONTENT_MATERIAL = /^M_MuralPaper_(.+)_Content$/
const PAPER_MATERIAL = /^(?:M_)?MuralPaper_(.+)_(?:Paper|Content)$/
const PIN_MATERIAL = /^M_CasePin_/
const THREAD_MATERIAL = 'M_CaseThread_Red'
/** Brightness of the papers that are not being read during the scroll-through. */
const DIMMED = 0.82

/**
 * Merges the small meshes that share a material (tacks, string) into one mesh per material:
 * the same pixels in 3 draw calls instead of ~33. Papers stay separate (own canvas each).
 * Geometry goes into `root`'s space; the merged meshes keep the lightmap UVs (uv1).
 */
function mergeSmallParts(root) {
  root.updateMatrixWorld(true)
  const toRoot = new Matrix4().copy(root.matrixWorld).invert()
  const groups = new Map()
  root.traverse((node) => {
    if (!node.isMesh || Array.isArray(node.material) || PAPER_MATERIAL.test(node.material.name)) return
    const group = groups.get(node.material.name) ?? []
    group.push(node)
    groups.set(node.material.name, group)
  })
  const merged = []
  for (const [name, meshes] of groups) {
    if (meshes.length < 2) continue
    const geometry = mergeGeometries(
      meshes.map((mesh) => mesh.geometry.clone().applyMatrix4(new Matrix4().multiplyMatrices(toRoot, mesh.matrixWorld))),
    )
    if (!geometry) continue
    const mesh = new Mesh(geometry, meshes[0].material)
    mesh.name = `${name}_Merged`
    mesh.castShadow = true
    mesh.receiveShadow = true
    meshes.forEach((part) => part.removeFromParent())
    merged.push(mesh)
  }
  root.add(...merged)
  return merged.map((mesh) => mesh.geometry)
}

/**
 * Papers, tacks and red string on the mural board (scripts/blender/create_mural_case_props.py,
 * layout in src/data/mural.json). Each M_MuralPaper_<id>_Content material gets a painted
 * canvas with that paper's text in the current language; the string gets its twist (twine.js)
 * and the pins reflect the desk lamp.
 */
export function useMuralPropsModel() {
  const { scene } = useGLTF(ASSET_URLS.models.muralProps)
  const gl = useThree((state) => state.gl)
  const t = useT()
  const mural = useMemo(() => {
    const copy = t('mural.papers')
    const clone = scene.clone(true)
    const ownedMaterials = []
    const twine = createTwineTextures(Math.min(8, gl.capabilities.getMaxAnisotropy()))
    clone.traverse((node) => {
      if (!node.isMesh) return
      // Papers lie flat on the cork, so they cast no shadow (the lightmap bake agrees).
      node.castShadow = !PAPER_MATERIAL.test(node.material.name)
      node.receiveShadow = true
      ownedMaterials.push(
        ...mapMaterials(node, (material) => {
          const owned = material.clone()
          // Papers fill the screen during the scroll-through: smooth the baked light on them.
          if (PAPER_MATERIAL.test(owned.name)) owned.userData.softLightmap = true
          if (PIN_MATERIAL.test(owned.name)) owned.userData.lampHighlight = true
          if (owned.name === THREAD_MATERIAL) Object.assign(owned, twine)
          const paperId = owned.name.match(CONTENT_MATERIAL)?.[1]
          if (paperId) {
            const paper = PAPERS.get(paperId)
            if (!paper) throw new Error(`mural_case_props.glb has paper "${paperId}", missing from mural.json`)
            owned.map = createMuralPaperTexture(paper, copy[paperId])
            owned.color.set('#ffffff')
            owned.roughness = 0.94
            owned.needsUpdate = true
          }
          return owned
        }),
      )
    })
    clone.userData.ownedGeometries = mergeSmallParts(clone)
    clone.position.x += MURAL_WALL_SHIFT
    clone.userData.ownedMaterials = ownedMaterials
    clone.userData.twine = twine
    return clone
  }, [scene, t, gl])
  useEffect(
    () => () => {
      for (const material of mural.userData.ownedMaterials) {
        // The painted paper canvases are owned here; glTF textures are not.
        if (CONTENT_MATERIAL.test(material.name)) material.map?.dispose()
        material.dispose()
      }
      mural.userData.ownedGeometries.forEach((geometry) => geometry.dispose())
      Object.values(mural.userData.twine).forEach((texture) => texture.dispose())
    },
    [mural],
  )
  return mural
}

useMuralPropsModel.preload = () => useGLTF.preload(ASSET_URLS.models.muralProps)

/**
 * During the scroll-through, the paper being read keeps its brightness and the others are
 * dimmed so they do not compete with it. On the whole board every paper is at full brightness.
 */
export function useMuralStepDim(mural) {
  const { muralPaper } = useScene()
  const invalidate = useThree((state) => state.invalidate)
  useEffect(() => {
    const current = muralPaper >= 0 ? MURAL.papers[muralPaper].id : null
    for (const material of mural.userData.ownedMaterials) {
      const paperId = material.name.match(PAPER_MATERIAL)?.[1]
      if (!paperId) continue
      material.userData.baseColor ??= material.color.clone()
      material.color.copy(material.userData.baseColor)
      if (current && paperId !== current) material.color.multiplyScalar(DIMMED)
    }
    invalidate()
  }, [mural, muralPaper, invalidate])
}
