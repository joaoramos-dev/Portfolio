// Baked lighting. Two atlas pairs hold diffuse irradiance from every scene light except the
// realtime key light (which keeps its shadow map and metal highlights):
// - room atlases (ambient, fills, point lights, bounce of everything incl. the key light)
//   = material.lightMap, intensity = atlas scale x room power (boot sequence);
// - lamp atlases (the desk-lamp spot only, direct + bounce), added by a shader patch,
//   intensity = atlas scale x lamp state/flicker.
// Both are sRGB-curve encoded; the scales come from src/data/lightmap_info.json.
// The lightmaps are optional: if one fails to load the scene renders without baked light.
import { encoding } from '../../data/lightmap_info.json'
import { addLampLightmap, setLampHighlightFactor } from './shaderPatch.js'

export const LIGHTMAP_SCALE = {
  props: encoding.scale.props,
  backdrop: encoding.scale.backdrop,
  propsLamp: encoding.scale.props_lamp,
  backdropLamp: encoding.scale.backdrop_lamp,
}

// One shared uniform per atlas, written once per frame by setLampLightmapFactor.
const lampIntensity = {
  props: { value: LIGHTMAP_SCALE.propsLamp },
  backdrop: { value: LIGHTMAP_SCALE.backdropLamp },
}
const LAMP_SCALE = { props: LIGHTMAP_SCALE.propsLamp, backdrop: LIGHTMAP_SCALE.backdropLamp }

// Every lightmapped material and its full (room power 1) intensity.
const roomLitMaterials = new Map()

/**
 * Applies the room + lamp atlases of `atlas` ('props' | 'backdrop') to a material.
 * material.userData.softLightmap asks for filtered sampling (surfaces seen up close), and
 * material.userData.lampHighlight for the lamp's reflection (glossy materials).
 */
export function registerLightmap(material, texture, lampTexture, atlas) {
  const soft = Boolean(material.userData.softLightmap)
  const highlight = Boolean(material.userData.lampHighlight)
  material.lightMap = texture
  material.lightMapIntensity = LIGHTMAP_SCALE[atlas]
  material.onBeforeCompile = (shader) => addLampLightmap(shader, lampTexture, lampIntensity[atlas], { soft, highlight })
  material.customProgramCacheKey = () => `lamp-lightmap-${atlas}${soft ? '-soft' : ''}${highlight ? '-highlight' : ''}`
  material.needsUpdate = true
  roomLitMaterials.set(material, LIGHTMAP_SCALE[atlas])
}

export function unregisterLightmap(material) {
  roomLitMaterials.delete(material)
  material.lightMap = null
  material.onBeforeCompile = () => {}
  material.customProgramCacheKey = () => ''
  material.needsUpdate = true
}

/** Scales every room atlas (0 = dark, 1 = baked intensity). */
export function setRoomLightmapPower(power) {
  roomLitMaterials.forEach((baseIntensity, material) => {
    material.lightMapIntensity = baseIntensity * power
  })
}

/** Scales both lamp atlases and the lamp's reflection (0 = lamp off, 1 = baked intensity). */
export function setLampLightmapFactor(factor) {
  lampIntensity.props.value = LAMP_SCALE.props * factor
  lampIntensity.backdrop.value = LAMP_SCALE.backdrop * factor
  setLampHighlightFactor(factor)
}
