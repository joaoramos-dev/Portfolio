// Baked lighting. Two atlas pairs hold diffuse irradiance from every scene light except the
// realtime key light (which keeps its shadow map and metal highlights):
// - room atlases (ambient, fills, point lights, bounce of everything incl. the key light)
//   = material.lightMap, intensity = atlas scale x room power (boot sequence);
// - lamp atlases (the desk-lamp spot only, direct + bounce), added by a shader patch,
//   intensity = atlas scale x lamp state/flicker, per channel (the light reddens as it dims).
// Both are sRGB-curve encoded; the scales come from src/data/lightmap_info.json.
// The wall plant has no atlas: the same two parts are stored per vertex (registerVertexLight).
// The lightmaps are optional: if one fails to load the scene renders without baked light.
import { Vector3 } from 'three'
import { encoding } from '../../data/lightmap_info.json'
import { filamentTint } from '../math/filament.js'
import { addLampLightmap, addVertexLight, setLampTint } from './shaderPatch.js'

export const LIGHTMAP_SCALE = {
  props: encoding.scale.props,
  backdrop: encoding.scale.backdrop,
  propsLamp: encoding.scale.props_lamp,
  backdropLamp: encoding.scale.backdrop_lamp,
}

// One shared uniform per atlas, written once per frame by setLampLightmapFactor.
const lampIntensity = {
  props: { value: new Vector3().setScalar(LIGHTMAP_SCALE.propsLamp) },
  backdrop: { value: new Vector3().setScalar(LIGHTMAP_SCALE.backdropLamp) },
}
const LAMP_SCALE = { props: LIGHTMAP_SCALE.propsLamp, backdrop: LIGHTMAP_SCALE.backdropLamp }

let roomPower = 1
// Emissive stand-ins for baked light (the cork board, the poster) dim with the room.
const roomGlow = { value: roomPower }
/** Shader patch ({ key, apply }) that scales a material's emissive term by the room power. */
export const ROOM_GLOW_PATCH = {
  key: 'room-glow',
  apply(shader) {
    shader.uniforms.roomGlow = roomGlow
    shader.fragmentShader = `uniform float roomGlow;\n${shader.fragmentShader}`.replace(
      '#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\n\ttotalEmissiveRadiance *= roomGlow;',
    )
  },
}

// Every lightmapped material and its full (room power 1) intensity.
const roomLitMaterials = new Map()

/**
 * Applies the room + lamp atlases of `atlas` ('props' | 'backdrop') to a material.
 * material.userData.softLightmap asks for filtered sampling (surfaces seen up close), and
 * material.userData.lampHighlight for the lamp's reflection (glossy materials);
 * material.userData.lampShade lights the inside of the lamp's shade from its bulb;
 * material.userData.shaderPatch ({ key, apply(shader) }) adds the caller's own shader changes.
 */
export function registerLightmap(material, texture, lampTexture, atlas) {
  const soft = Boolean(material.userData.softLightmap)
  const highlight = Boolean(material.userData.lampHighlight)
  const shade = Boolean(material.userData.lampShade)
  const patch = material.userData.shaderPatch
  material.lightMap = texture
  material.lightMapIntensity = LIGHTMAP_SCALE[atlas] * roomPower
  material.onBeforeCompile = (shader) => {
    addLampLightmap(shader, lampTexture, lampIntensity[atlas], { soft, highlight, shade })
    patch?.apply(shader)
  }
  material.customProgramCacheKey = () =>
    `lamp-lightmap-${atlas}${soft ? '-soft' : ''}${highlight ? '-highlight' : ''}${shade ? '-shade' : ''}${patch ? `-${patch.key}` : ''}`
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

// Materials lit per vertex: their uniforms and full (room power 1, lamp on) intensities.
const vertexLitMaterials = new Map()
const lampTint = new Vector3(1, 1, 1)

function updateVertexLight({ uniforms, scale }) {
  uniforms.roomVertexLight.value = scale.room * roomPower
  uniforms.lampVertexLight.value.copy(lampTint).multiplyScalar(scale.lamp)
}

/**
 * Lights a material with the irradiance baked into its geometry's vertices.
 * - scale: { room, lamp } from the model, times any exposure the caller wants;
 * - direction: where most of the light comes from (world space);
 * - relief / sheen: how strongly the normal map and the reflection follow that direction.
 */
export function registerVertexLight(material, { scale, direction, relief = 0, sheen = 0 }) {
  const uniforms = {
    roomVertexLight: { value: 0 },
    lampVertexLight: { value: new Vector3() },
    vertexLightDirection: { value: direction },
    vertexLightRelief: { value: relief },
    vertexLightSheen: { value: sheen },
  }
  const entry = { uniforms, scale }
  updateVertexLight(entry)
  material.onBeforeCompile = (shader) => addVertexLight(shader, uniforms)
  material.customProgramCacheKey = () => 'vertex-light'
  material.needsUpdate = true
  vertexLitMaterials.set(material, entry)
}

export function unregisterVertexLight(material) {
  vertexLitMaterials.delete(material)
}

/** Scales the room's baked light (0 = dark, 1 = baked intensity). */
export function setRoomLightmapPower(power) {
  roomPower = power
  roomGlow.value = power
  vertexLitMaterials.forEach(updateVertexLight)
  roomLitMaterials.forEach((baseIntensity, material) => {
    material.lightMapIntensity = baseIntensity * power
  })
}

/** Scales the lamp's baked light, its reflection and the shade's glow (0 = lamp off, 1 = baked intensity). */
export function setLampLightmapFactor(factor) {
  lampTint.fromArray(filamentTint(factor))
  vertexLitMaterials.forEach(updateVertexLight)
  lampIntensity.props.value.copy(lampTint).multiplyScalar(LAMP_SCALE.props)
  lampIntensity.backdrop.value.copy(lampTint).multiplyScalar(LAMP_SCALE.backdrop)
  setLampTint(lampTint)
}
