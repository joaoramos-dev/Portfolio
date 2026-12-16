import { Color, ShaderChunk, Vector3 } from 'three'
import { DESK_LAMP_LIGHT } from '../../config/scene.js'

// three.js materials have a single lightMap slot. These replacements sample a second
// atlas (the desk-lamp light) with the same UV channel and add it to the indirect diffuse
// term, for both lit (MeshStandardMaterial) and unlit (MeshBasicMaterial) shaders.
const LAMP_UNIFORMS = '\nuniform sampler2D lampLightMap;\nuniform float lampLightMapIntensity;'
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

/** Scales the lamp's reflection (0 = lamp off, 1 = full). */
export function setLampHighlightFactor(factor) {
  lampHighlight.lampPower.value = DESK_LAMP_LIGHT.intensity * factor
}

// Light baked per vertex (the wall plant): _light_room and _light_lamp hold
// sqrt(irradiance / scale), written by scripts/assets/apply_lightmap_uv1.mjs.
const VERTEX_LIGHT_VERTEX_PARS = `
attribute vec4 _light_room;
attribute vec4 _light_lamp;
uniform float roomVertexLight;
uniform float lampVertexLight;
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
 * materials only), the surface also reflects the lamp.
 */
export function addLampLightmap(shader, lampTexture, intensityUniform, { soft = false, highlight = false } = {}) {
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
  if (soft) {
    shader.fragmentShader = shader.fragmentShader
      .replaceAll('texture2D( lightMap, vLightMapUv )', 'softLightmap( lightMap, vLightMapUv )')
      .replaceAll('texture2D( lampLightMap, vLightMapUv )', 'softLightmap( lampLightMap, vLightMapUv )')
  }
}
