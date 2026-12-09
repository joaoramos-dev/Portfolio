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

/** onBeforeCompile body: binds the lamp atlas and its (shared) intensity uniform. */
export function addLampLightmap(shader, lampTexture, intensityUniform) {
  shader.uniforms.lampLightMap = { value: lampTexture }
  shader.uniforms.lampLightMapIntensity = intensityUniform
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <lightmap_pars_fragment>', `#include <lightmap_pars_fragment>${LAMP_UNIFORMS}`)
    .replace('#include <lights_fragment_maps>', ShaderChunk.lights_fragment_maps.replace(LIT_LIGHTMAP_LINE, LIT_LIGHTMAP_WITH_LAMP))
    .replace(BASIC_LIGHTMAP_LINE, `${BASIC_LIGHTMAP_LINE}\n\t\t${BASIC_LAMP_LINE}`)
}
