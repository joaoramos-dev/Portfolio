import { LinearFilter, LinearMipmapLinearFilter, NoColorSpace, SRGBColorSpace } from 'three'

/** A mesh's material(s) as an array. */
export const materialsOf = (mesh) => (Array.isArray(mesh.material) ? mesh.material : [mesh.material])

/** Replaces a mesh's material(s) with mapped copies, keeping the array/single shape. */
export function mapMaterials(mesh, transform) {
  const mapped = materialsOf(mesh).map(transform)
  mesh.material = Array.isArray(mesh.material) ? mapped : mapped[0]
  return mapped
}

const COLOR_MAPS = ['map', 'emissiveMap']
const TEXTURE_SLOTS = ['map', 'emissiveMap', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap']

/** Correct colour spaces, trilinear filtering and anisotropy for every texture of a material. */
export function tuneMaterialTextures(material, anisotropy) {
  for (const slot of TEXTURE_SLOTS) {
    const texture = material[slot]
    if (!texture) continue
    texture.colorSpace = COLOR_MAPS.includes(slot) ? SRGBColorSpace : NoColorSpace
    // KTX2 textures arrive with their mip chain already encoded; asking WebGL to generate
    // mipmaps for a compressed format is invalid and spams GL errors.
    if (!texture.isCompressedTexture) {
      texture.generateMipmaps = true
      texture.minFilter = LinearMipmapLinearFilter
      texture.magFilter = LinearFilter
    }
    if (texture.anisotropy !== anisotropy) {
      texture.anisotropy = anisotropy
      texture.needsUpdate = true
    }
  }
}

/** Disposes materials created by a model hook (textures stay owned by the GLTF cache). */
export const disposeMaterials = (materials) => materials.forEach((material) => material.dispose())
