#!/usr/bin/env node
// Builds the web-delivery copies of the scene models in public/models/web/.
//
// Input:  artifacts/models_uv1/*.glb, written by `npm run lightmap:uv1` (the
//         assets/source/models sources plus the baked lightmap UV set TEXCOORD_1, or
//         TEXCOORD_2 on Table_Rough). The script refuses to run without them, so the web
//         models never silently lose the lightmap UVs, and refuses to run when
//         artifacts/models_uv1/manifest.json no longer matches the current
//         assets/source/models files (a source model was edited after the transplant).
// Output: public/models/web/*.glb (versioned).
//
// What it does (and deliberately does not do):
// - Textured models (desk_room_web) have every texture encoded as a GPU-compressed
//   KTX2 (KHR_texture_basisu) with toktx. The default mode comes from the texture's
//   material role (base color/emissive: ETC1S sRGB; metallic-roughness/occlusion:
//   ETC1S linear; normals: always UASTC linear). ROOM_TEXTURES below overrides it
//   per texture: UASTC + RDO where ETC1S loses too much detail, and a smaller
//   resolution for props that are small on screen. UASTC is zstd-supercompressed.
//   The other models (crt_alinhado, desk_lamp_realistic, mural_case_props) have no
//   textures.
// - wall_plant is the exception to the rule below: its 270 leaves are small on screen and no
//   code depends on their exact vertices, so its vertex data is quantized (half the bytes).
// - Reorders vertices for GPU cache locality and compresses the geometry with
//   EXT_meshopt_compression. Vertex data stays float32: no quantization, no
//   decimation, no node merging, so every triangle, UV and node name the scene
//   code relies on (Monitor, Lamp01, PinBoard, ...) is unchanged. reorder() and
//   meshopt keep every attribute, including the lightmap UVs.
//
// Requires KTX-Software 4.4.2 (toktx on PATH, or TOKTX_PATH). Check the result with
// `npm run check:ktx2` (PSNR per texture).
//
// Usage: npm run optimize:models   (after `npm run lightmap:uv1`; refreshes asset revisions)
import { access, mkdir, readFile, stat } from 'node:fs/promises'
import path from 'node:path'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS, EXTMeshoptCompression, KHRTextureBasisu } from '@gltf-transform/extensions'
import { quantize, reorder } from '@gltf-transform/functions'
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'
import sharp from 'sharp'
import { UV1_DIR, verifyUv1Manifest } from './apply_lightmap_uv1.mjs'
import { runMain } from '../lib/cli.mjs'
import { kb, mb, runToktx, textureVram, transcodedBytesPerPixel, withTempDir } from '../lib/ktx.mjs'
import { fromRoot, relativeToRoot } from '../lib/paths.mjs'

const outputDir = fromRoot('public', 'models', 'web')
const MODELS = ['desk_room_web.glb', 'crt_alinhado.glb', 'mural_case_props.glb', 'desk_lamp_realistic.glb', 'wall_plant.glb']
const QUANTIZED_MODELS = new Set(['wall_plant.glb'])
const ZSTD_LEVEL = 20

// Default encode settings per role. encode: 'etc1s' | 'uastc'. rdo: UASTC
// rate-distortion lambda (higher = smaller download, more error).
const ROLE_DEFAULTS = {
  color: { encode: 'etc1s' },
  linear: { encode: 'etc1s' },
  normal: { encode: 'uastc', rdo: 1.25 },
}

// Per-texture overrides keyed by glTF texture name (all sources are 1024 px).
// size: longest side after a Lanczos3 downscale; omit to keep the source size.
// PSNR measured against the source for these settings is listed in the comment.
export const ROOM_TEXTURES = {
  // Cigarettes / ashtray: tiny props, authored at 512 px. ETC1S base color only
  // reached 31 dB, so all three maps are UASTC at 512.
  M_Sigarettes_512_Normal_OGL_JPEG: { size: 512, rdo: 2 },
  M_Sigarettes_512_Colour_JPEG: { encode: 'uastc', rdo: 2, size: 512 },
  M_Sigarettes_512_ARMH_JPEG: { encode: 'uastc', rdo: 2, size: 512 },
  // Cactus: small prop. Noisy normal keeps the default RDO (higher RDO < 34 dB).
  M_Cactus_1024_Normal_OGL_JPEG: { size: 512 },
  M_Cactus_1024_Colour: { size: 512 },
  M_Cactus_1024_ARM_JPEG: { encode: 'uastc', rdo: 2, size: 512 },
  // Office chair: base color stays 1024 ETC1S (36 dB); ARM was 32.6 dB in ETC1S.
  M_OfficeStool_Bin_2048_Normal_OGL_JPEG: { size: 512, rdo: 2 },
  M_OfficeStool_Bin_2048_ARM_JPEG: { encode: 'uastc', rdo: 2, size: 512 },
  // Keyboard and mouse (the old monitor/computer meshes are hidden in the scene).
  // ARMO was 28 dB in ETC1S at any size, so it moves to UASTC.
  M_Computer_2048_Normal_OGL_JPEG: { size: 512, rdo: 2 },
  M_Computer_2048_ARMO_JPEG: { encode: 'uastc', rdo: 2, size: 512 },
  // Desk lamps: same treatment as the computer set (ARMO 28 dB in ETC1S).
  M_Lamps_CCTV_2048_Normal_OGL_JPEG: { size: 512, rdo: 2 },
  M_Lamps_CCTV_2048_ARMO_JPEG: { encode: 'uastc', rdo: 2, size: 512 },
  // Pin board + photo frame: hero surfaces (close-up camera), kept at 1024.
  M_Office_PinBoard_Photo_Notepad_1024_Normal_OGL_JPEG: { rdo: 3 },
  'M_Office_PinBoard_Photo_Notepad_1024_Colour-M_Office_PinBoard_Photo_Notepad_1024_Opacity': { encode: 'uastc', rdo: 3 },
  M_Office_PinBoard_Photo_Notepad_1024_ARM_JPEG: { encode: 'uastc', rdo: 2, size: 512 },
  // Tabletop: base color is a hero surface (34.5 dB in ETC1S -> UASTC at 1024).
  // The normal map is very smooth, so 512 px loses almost nothing.
  wood_table_001_nor_gl_2k: { size: 512, rdo: 2 },
  wood_table_001_diff_portfolio: { encode: 'uastc', rdo: 3 },
}

// Wall plant leaf atlas (four leaves, 512 px each in the source).
const PLANT_TEXTURES = {
  WallPlant_Leaf_Normal: { size: 512, rdo: 2 },
}

export function toktxArgs({ encode, rdo }, oetf) {
  if (encode === 'uastc') {
    return ['--encode', 'uastc', '--uastc_quality', '3', '--uastc_rdo_l', String(rdo), '--uastc_rdo_d', '65536', '--zcmp', String(ZSTD_LEVEL), '--assign_oetf', oetf, '--genmipmap']
  }
  return ['--encode', 'etc1s', '--clevel', '5', '--qlevel', '255', '--assign_oetf', oetf, '--genmipmap']
}

// Maps every texture to the material slots that reference it, so the encoder can
// pick the right color space / compression mode for its actual role.
export function collectTextureRoles(document) {
  const roles = new Map()
  const add = (texture, role) => {
    if (!texture) return
    if (!roles.has(texture)) roles.set(texture, new Set())
    roles.get(texture).add(role)
  }
  for (const material of document.getRoot().listMaterials()) {
    add(material.getBaseColorTexture(), 'baseColor')
    add(material.getEmissiveTexture(), 'emissive')
    add(material.getNormalTexture(), 'normal')
    add(material.getMetallicRoughnessTexture(), 'metallicRoughness')
    add(material.getOcclusionTexture(), 'occlusion')
  }
  return roles
}

// Resolves the final settings for one texture. Normals are always UASTC/linear.
// A texture shared between a color slot and a data slot is encoded linear so the
// data stays exact.
export function encodingFor(name, roles) {
  const kind = roles.has('normal') ? 'normal' : [...roles].some((role) => role !== 'baseColor' && role !== 'emissive') ? 'linear' : 'color'
  const settings = { ...ROLE_DEFAULTS[kind], ...(ROOM_TEXTURES[name] || PLANT_TEXTURES[name] || {}) }
  if (kind === 'normal') settings.encode = 'uastc'
  if (settings.encode === 'uastc' && settings.rdo === undefined) settings.rdo = 1.25
  const oetf = kind === 'color' ? 'srgb' : 'linear'
  return { ...settings, kind, oetf, args: toktxArgs(settings, oetf) }
}

async function encodeTexturesToKTX2(document) {
  const roles = collectTextureRoles(document)
  const summary = []
  let vramBefore = 0
  let vramAfter = 0
  await withTempDir('portfolio-ktx2-', async (tempDir) => {
    for (const [index, texture] of document.getRoot().listTextures().entries()) {
      const image = texture.getImage()
      if (!image) continue
      const [width, height] = texture.getSize()
      const textureRoles = roles.get(texture) || new Set()
      const encoding = encodingFor(texture.getName(), textureRoles)
      const scale = encoding.size ? Math.min(1, encoding.size / Math.max(width, height)) : 1
      const outWidth = Math.round(width * scale)
      const outHeight = Math.round(height * scale)
      const inputPath = path.join(tempDir, `texture-${index}.png`)
      const outputPath = path.join(tempDir, `texture-${index}.ktx2`)
      let pipeline = sharp(Buffer.from(image))
      if (scale < 1) pipeline = pipeline.resize(outWidth, outHeight, { kernel: 'lanczos3' })
      await pipeline.png().toFile(inputPath)
      runToktx(['--t2', ...encoding.args, outputPath, inputPath])
      const encoded = await readFile(outputPath)
      texture.setImage(new Uint8Array(encoded)).setMimeType('image/ktx2')

      let hasAlpha = false
      if (encoding.encode === 'etc1s') {
        const alpha = (await sharp(Buffer.from(image)).stats()).channels[3]
        hasAlpha = Boolean(alpha && alpha.min < 255)
      }
      vramBefore += textureVram(width, height, 4)
      vramAfter += textureVram(outWidth, outHeight, transcodedBytesPerPixel(encoding.encode, hasAlpha))
      const mode = encoding.encode === 'uastc' ? `uastc rdo ${encoding.rdo}` : 'etc1s'
      summary.push(`  ${texture.getName()} (${[...textureRoles].join('+') || 'unused'}, ${outWidth}x${outHeight}): ${kb(image.byteLength)} -> ${kb(encoded.byteLength)} ${mode}/${encoding.oetf}`)
    }
  })
  console.log(summary.join('\n'))
  console.log(`  VRAM estimate: ${mb(vramBefore)} -> ${mb(vramAfter)} (with mips)`)
  document.createExtension(KHRTextureBasisu).setRequired(true)
}

async function main() {
  await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready])
  const io = new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder })
  await verifyUv1Manifest()
  await mkdir(outputDir, { recursive: true })

  for (const file of MODELS) {
    const input = path.join(UV1_DIR, file)
    try {
      await access(input)
    } catch {
      throw new Error(`${relativeToRoot(input)} is missing: run "npm run lightmap:uv1" first (adds the baked lightmap UVs to assets/source/models/${file}).`)
    }
    const output = path.join(outputDir, file)
    const document = await io.read(input)
    if (document.getRoot().listTextures().length > 0) {
      console.log(`${file} (KTX2 textures):`)
      await encodeTexturesToKTX2(document)
    }
    if (QUANTIZED_MODELS.has(file)) await document.transform(quantize({ quantizePosition: 14, quantizeNormal: 8, quantizeTexcoord: 12, quantizeColor: 8, pattern: /^(POSITION|NORMAL|TEXCOORD_0|COLOR_0)$/ }))
    await document.transform(reorder({ encoder: MeshoptEncoder }))
    // EncoderMethod.QUANTIZE is gltf-transform's name for "compress the vertex streams
    // as they are": it applies no lossy meshopt filters and does not quantize anything
    // by itself (that would take a separate quantize() step, which is not used here).
    // The FILTER method would instead re-encode normals/UVs lossily.
    document.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE })
    await io.write(output, document)
    const [before, after] = await Promise.all([stat(input), stat(output)])
    console.log(`${file}: ${kb(before.size)} -> ${kb(after.size)}`)
  }
}

// Run only when executed directly, so the quality checker can import the settings.
runMain(import.meta.url, main)
