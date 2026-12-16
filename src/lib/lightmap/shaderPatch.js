import { Color, ShaderChunk, Vector3 } from 'three'
import { DESK_LAMP_LIGHT, LAMP_FILAMENT_POSITION } from '../../config/scene.js'

// three.js materials have a single lightMap slot. These replacements sample a second
// atlas (the desk-lamp light) with the same UV channel and add it to the indirect diffuse
// term, for both lit (MeshStandardMaterial) and unlit (MeshBasicMaterial) shaders.
const LAMP_UNIFORMS = '\nuniform sampler2D lampLightMap;\nuniform vec3 lampLightMapIntensity;'
const LIT_LIGHTMAP_LINE = 'irradiance += lightMapIrradiance;'
const LIT_LIGHTMAP_WITH_LAMP = 'irradiance += lightMapIrradiance + texture2D( lampLightMap, vLightMapUv ).rgb * lampLightMapIntensity;'
const BASIC_LIGHTMAP_LINE = 'reflectedLight.indirectDiffuse += lightMapTexel.rgb * lightMapIntensity * RECIPROCAL_PI;'
const BASIC_LAMP_LINE =
  'reflectedLight.indirectDiffuse += texture2D( lampLightMap, vLightMapUv ).rgb * lampLightMapIntensity * RECIPROCAL_PI;'

// Soft sampling: a 3x3 tent filter one texel wide. Surfaces seen from very close (the mural
// papers fill the screen during the scroll-through) would otherwise show the per-texel noise
// of the bake as blotches. The bake margin is wider than the filter, so islands do not bleed.
const SOFT_SAMPLER = `
vec4 softLightmap( sampler2D map, vec2 uv ) {
\tvec2 texel = 1.0 / vec2( textureSize( map, 0 ) );
\tvec4 sum = texture2D( map, uv ) * 4.0;
\tsum += ( texture2D( map, uv + vec2( texel.x, 0.0 ) ) + texture2D( map, uv - vec2( texel.x, 0.0 ) )
\t\t+ texture2D( map, uv + vec2( 0.0, texel.y ) ) + texture2D( map, uv - vec2( 0.0, texel.y ) ) ) * 2.0;
\tsum += texture2D( map, uv + texel ) + texture2D( map, uv - texel )
\t\t+ texture2D( map, uv + vec2( texel.x, -texel.y ) ) + texture2D( map, uv - vec2( texel.x, -texel.y ) );
\treturn sum / 16.0;
}`

// Reflection of the desk lamp on glossy materials: the same spot light as the bake, specular
// term only (its diffuse light is already in the lamp atlas).
const LAMP_HIGHLIGHT_UNIFORMS = `
uniform vec3 lampPosition;
uniform vec3 lampAxis;
uniform vec3 lampColor;
uniform float lampPower;`
const LAMP_HIGHLIGHT = `
{
\tvec3 lampOffset = ( viewMatrix * vec4( lampPosition, 1.0 ) ).xyz + vViewPosition;
\tfloat lampDistance = length( lampOffset );
\tvec3 lampDirection = lampOffset / lampDistance;
\tfloat lampCone = smoothstep( ${Math.cos(DESK_LAMP_LIGHT.angle).toFixed(5)}, ${Math.cos(DESK_LAMP_LIGHT.angle * (1 - DESK_LAMP_LIGHT.penumbra)).toFixed(5)},
\t\tdot( -lampDirection, normalize( ( viewMatrix * vec4( lampAxis, 0.0 ) ).xyz ) ) );
\tfloat lampWindow = pow2( saturate( 1.0 - pow4( lampDistance / ${DESK_LAMP_LIGHT.distance.toFixed(2)} ) ) );
\tvec3 lampIrradiance = lampColor * ( lampPower * lampCone * lampWindow * saturate( dot( normal, lampDirection ) ) / pow2( lampDistance ) );
\treflectedLight.directSpecular += lampIrradiance * BRDF_GGX( lampDirection, normalize( vViewPosition ), normal, material );
}`

const lampHighlight = {
  lampPosition: { value: new Vector3(...DESK_LAMP_LIGHT.position) },
  lampAxis: { value: new Vector3(...DESK_LAMP_LIGHT.target).sub(new Vector3(...DESK_LAMP_LIGHT.position)).normalize() },
  lampColor: { value: new Color(DESK_LAMP_LIGHT.color) },
  lampPower: { value: DESK_LAMP_LIGHT.intensity },
}

// Inside of the lamp's shade. The baked spot sits centimetres away from it, so the lamp atlas
// only holds a clipped hot spot there, and the room atlas the noise left by subtracting it.
// Fragments that face the filament ignore both and take the bulb's light here: direct, plus an even part for the bounces inside the bowl. The asset's paint is a
// blotchy yellow-green; it becomes aged white enamel and keeps a little of the original wear.
const LAMP_SHADE_UNIFORMS = `
uniform vec3 filamentPosition;
uniform vec3 lampShadeLight;
float lampShadeMask;
float lampShadeLit;`
const LAMP_SHADE_PAINT = `
{
\tvec3 filamentOffset = ( viewMatrix * vec4( filamentPosition, 1.0 ) ).xyz + vViewPosition;
\tfloat filamentDistance = length( filamentOffset );
\tfloat facing = dot( nonPerturbedNormal, filamentOffset / filamentDistance );
\tfloat paint = dot( diffuseColor.rgb, vec3( 0.2126, 0.7152, 0.0722 ) );
\tlampShadeMask = smoothstep( 0.05, 0.2, facing );
\tlampShadeLit = 0.4 + 0.6 * saturate( facing ) * min( 1.5, pow2( 0.06 / filamentDistance ) );
\tdiffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.78, 0.73, 0.64 ) * mix( 0.82, 1.0, smoothstep( 0.0, 0.4, paint ) ), lampShadeMask );
\tmetalnessFactor *= 1.0 - lampShadeMask;
}`
const LAMP_SHADE_LIGHT = `
reflectedLight.directDiffuse += lampShadeLight * ( lampShadeMask * lampShadeLit * RECIPROCAL_PI ) * diffuseColor.rgb;`
/** Irradiance on the shade at full power, set by eye: the real one would clip to flat white. */
const LAMP_SHADE_IRRADIANCE = 9

const lampShade = {
  filamentPosition: { value: new Vector3(...LAMP_FILAMENT_POSITION) },
  lampShadeLight: { value: new Color() },
}

const LAMP_COLOR = new Color(DESK_LAMP_LIGHT.color)

/** Scales the lamp's reflection and the glow of its shade, per channel (0 = lamp off, 1 = full). */
export function setLampTint({ x, y, z }) {
  lampHighlight.lampColor.value.setRGB(LAMP_COLOR.r * x, LAMP_COLOR.g * y, LAMP_COLOR.b * z)
  lampShade.lampShadeLight.value.copy(lampHighlight.lampColor.value).multiplyScalar(LAMP_SHADE_IRRADIANCE)
}
setLampTint({ x: 1, y: 1, z: 1 })

// Light baked per vertex (the wall plant): _light_room and _light_lamp hold
// sqrt(irradiance / scale), written by scripts/assets/apply_lightmap_uv1.mjs.
const VERTEX_LIGHT_VERTEX_PARS = `
attribute vec4 _light_room;
attribute vec4 _light_lamp;
uniform float roomVertexLight;
uniform vec3 lampVertexLight;
varying vec3 vBakedIrradiance;`
const VERTEX_LIGHT_VERTEX = `
\tvBakedIrradiance = _light_room.rgb * _light_room.rgb * roomVertexLight + _light_lamp.rgb * _light_lamp.rgb * lampVertexLight;`
const VERTEX_LIGHT_FRAGMENT_PARS = `
varying vec3 vBakedIrradiance;
uniform vec3 vertexLightDirection;
uniform float vertexLightRelief;
uniform float vertexLightSheen;`
// One sample per vertex knows nothing about the normal map, so the part of the light that comes
// from the main direction follows the per-pixel normal, and gives the surface its soft sheen.
const VERTEX_LIGHT_FRAGMENT = `
{
\tvec3 bakedDirection = normalize( ( viewMatrix * vec4( vertexLightDirection, 0.0 ) ).xyz );
\tirradiance += vBakedIrradiance * max( 0.0, 1.0 + vertexLightRelief * dot( normal - nonPerturbedNormal, bakedDirection ) );
\treflectedLight.directSpecular += vBakedIrradiance * vertexLightSheen * saturate( dot( normal, bakedDirection ) )
\t\t* BRDF_GGX( bakedDirection, normalize( vViewPosition ), normal, material );
}`

/** onBeforeCompile body for a lit material whose geometry carries the baked vertex light. */
export function addVertexLight(shader, uniforms) {
  Object.assign(shader.uniforms, uniforms)
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>${VERTEX_LIGHT_VERTEX_PARS}`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>${VERTEX_LIGHT_VERTEX}`)
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <lightmap_pars_fragment>', `#include <lightmap_pars_fragment>${VERTEX_LIGHT_FRAGMENT_PARS}`)
    .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>${VERTEX_LIGHT_FRAGMENT}`)
}

/**
 * onBeforeCompile body: binds the lamp atlas and its (shared) intensity uniform. With
 * `soft`, both atlases are read through the tent filter above. With `highlight` (lit
 * materials only), the surface also reflects the lamp. `shade` is the lamp's own shade.
 */
export function addLampLightmap(shader, lampTexture, intensityUniform, { soft = false, highlight = false, shade = false } = {}) {
  shader.uniforms.lampLightMap = { value: lampTexture }
  shader.uniforms.lampLightMapIntensity = intensityUniform
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <lightmap_pars_fragment>', `#include <lightmap_pars_fragment>${LAMP_UNIFORMS}${soft ? SOFT_SAMPLER : ''}`)
    .replace('#include <lights_fragment_maps>', ShaderChunk.lights_fragment_maps.replace(LIT_LIGHTMAP_LINE, LIT_LIGHTMAP_WITH_LAMP))
    .replace(BASIC_LIGHTMAP_LINE, `${BASIC_LIGHTMAP_LINE}\n\t\t${BASIC_LAMP_LINE}`)
  if (highlight) {
    Object.assign(shader.uniforms, lampHighlight)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <lightmap_pars_fragment>', `#include <lightmap_pars_fragment>${LAMP_HIGHLIGHT_UNIFORMS}`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>${LAMP_HIGHLIGHT}`)
  }
  if (shade) {
    Object.assign(shader.uniforms, lampShade)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <lightmap_pars_fragment>', `#include <lightmap_pars_fragment>${LAMP_SHADE_UNIFORMS}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>${LAMP_SHADE_PAINT}`)
      .replace(LIT_LIGHTMAP_WITH_LAMP, `${LIT_LIGHTMAP_WITH_LAMP}\nirradiance *= 1.0 - lampShadeMask;`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>${LAMP_SHADE_LIGHT}`)
  }
  if (soft) {
    shader.fragmentShader = shader.fragmentShader
      .replaceAll('texture2D( lightMap, vLightMapUv )', 'softLightmap( lightMap, vLightMapUv )')
      .replaceAll('texture2D( lampLightMap, vLightMapUv )', 'softLightmap( lampLightMap, vLightMapUv )')
  }
}
