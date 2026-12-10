import { ShaderChunk } from 'three'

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

/**
 * onBeforeCompile body: binds the lamp atlas and its (shared) intensity uniform. With
 * `soft`, both atlases are read through the tent filter above.
 */
export function addLampLightmap(shader, lampTexture, intensityUniform, { soft = false } = {}) {
  shader.uniforms.lampLightMap = { value: lampTexture }
  shader.uniforms.lampLightMapIntensity = intensityUniform
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <lightmap_pars_fragment>', `#include <lightmap_pars_fragment>${LAMP_UNIFORMS}${soft ? SOFT_SAMPLER : ''}`)
    .replace('#include <lights_fragment_maps>', ShaderChunk.lights_fragment_maps.replace(LIT_LIGHTMAP_LINE, LIT_LIGHTMAP_WITH_LAMP))
    .replace(BASIC_LIGHTMAP_LINE, `${BASIC_LIGHTMAP_LINE}\n\t\t${BASIC_LAMP_LINE}`)
  if (soft) {
    shader.fragmentShader = shader.fragmentShader
      .replaceAll('texture2D( lightMap, vLightMapUv )', 'softLightmap( lightMap, vLightMapUv )')
      .replaceAll('texture2D( lampLightMap, vLightMapUv )', 'softLightmap( lampLightMap, vLightMapUv )')
  }
}
