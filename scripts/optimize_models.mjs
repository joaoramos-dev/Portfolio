#!/usr/bin/env node
// Builds the web-delivery copies of the scene models in public/models/web/.
//
// What it does (and deliberately does not do):
// - Re-encodes every texture as WebP at the same resolution (EXT_texture_webp).
//   Alpha is kept at full quality, so MASK materials cut out exactly as before.
// - Reorders vertices for GPU cache locality and compresses the geometry with
//   EXT_meshopt_compression. Vertex data stays float32: no quantization, no
//   decimation, no node merging, so every triangle, UV and node name the scene
//   code relies on (Monitor, Lamp01, PinBoard, ...) is unchanged.
//
// Usage: npm run optimize:models
import { mkdir, stat } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions'
import { reorder, textureCompress } from '@gltf-transform/functions'
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'
import sharp from 'sharp'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const sourceDir = path.join(root, 'public', 'models')
const outputDir = path.join(sourceDir, 'web')
const MODELS = ['desk_room_web.glb', 'crt_alinhado.glb', 'mural_case_props.glb', 'desk_lamp_realistic.glb']
const WEBP_QUALITY = 90

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready])
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder })

await mkdir(outputDir, { recursive: true })
const kb = (bytes) => `${(bytes / 1024).toFixed(0)} KB`

for (const file of MODELS) {
  const input = path.join(sourceDir, file)
  const output = path.join(outputDir, file)
  const document = await io.read(input)
  await document.transform(
    textureCompress({ encoder: sharp, targetFormat: 'webp', quality: WEBP_QUALITY, effort: 80 }),
    reorder({ encoder: MeshoptEncoder }),
  )
  document.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE })
  await io.write(output, document)
  const [before, after] = await Promise.all([stat(input), stat(output)])
  console.log(`${file}: ${kb(before.size)} -> ${kb(after.size)}`)
}
