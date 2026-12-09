import { Float32BufferAttribute, SRGBColorSpace } from 'three'

/** Configures a decoded lightmap atlas for the models' second UV set. */
export function prepareLightmapTexture(texture, gl) {
  // KTX2 is uploaded as stored (no flipY), which matches glTF's top-left UV origin.
  texture.colorSpace = SRGBColorSpace
  texture.flipY = false
  texture.channel = 1
  texture.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy())
  return texture
}

/**
 * Adds the baked lightmap UVs (uv1) to a procedural backdrop geometry. The UVs come from
 * src/data/backdropLightmapUv1.json, generated against these exact geometries.
 */
export function withLightmapUv(geometry, uv1) {
  if (uv1.length !== geometry.attributes.position.count * 2)
    throw new Error('backdrop lightmap UV count mismatch: re-run npm run lightmap:uv1')
  geometry.setAttribute('uv1', new Float32BufferAttribute(uv1, 2))
  return geometry
}
