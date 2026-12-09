#!/usr/bin/env node
// Encodes the hand-placed scene textures (backdrop floor + wall) as GPU-compressed
// KTX2 so they no longer cost 4 bytes per pixel in VRAM.
//
// - The floor (wood_table_001) is resized from 2048 to 1024 px with a Lanczos
//   kernel before encoding; the source JPGs (assets/source/textures/) are kept untouched.
// - Color/albedo maps use ETC1S (sRGB). Roughness maps use ETC1S (linear) to keep
//   the files small, normal maps use UASTC (linear) for detail. The wall window
//   shadow keeps its alpha and uses UASTC linear so a near-black RGB stays neutral.
// - Textures loaded with drei's useTexture/TextureLoader use flipY = true, while
//   KTX2 textures are uploaded as-is (no flip). To keep the planes looking
//   identical we flip every source image vertically before encoding.
//
// Inputs:  assets/source/textures/wood_table_001/*_2k.jpg,
//          assets/source/textures/backdrop_wall/*.png (from `npm run bake:wall`)
// Outputs: public/textures/wood_table_001/*_1k.ktx2, public/textures/backdrop_wall/*.ktx2
//          (versioned)
//
// Requires KTX-Software 4.4.2 (toktx on PATH, or TOKTX_PATH).
// Usage: npm run encode:textures   (refreshes asset revisions)
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'
import { runMain } from '../lib/cli.mjs'
import { kb, mb, runToktx, textureVram, withTempDir } from '../lib/ktx.mjs'
import { fromRoot } from '../lib/paths.mjs'

const publicDir = fromRoot('public')
const sourceDir = fromRoot('assets', 'source')

const JOBS = [
  { label: 'floor diffuse', src: 'textures/wood_table_001/wood_table_001_diff_2k.jpg', out: 'textures/wood_table_001/wood_table_001_diff_1k.ktx2', resize: [1024, 1024], kind: 'etc1s', oetf: 'srgb' },
  { label: 'floor roughness', src: 'textures/wood_table_001/wood_table_001_rough_2k.jpg', out: 'textures/wood_table_001/wood_table_001_rough_1k.ktx2', resize: [1024, 1024], kind: 'etc1s', oetf: 'linear' },
  { label: 'floor normal', src: 'textures/wood_table_001/wood_table_001_nor_gl_2k.jpg', out: 'textures/wood_table_001/wood_table_001_nor_gl_1k.ktx2', resize: [1024, 1024], kind: 'uastc-normal', oetf: 'linear' },
  { label: 'wall albedo', src: 'textures/backdrop_wall/wall_albedo.png', out: 'textures/backdrop_wall/wall_albedo.ktx2', kind: 'etc1s', oetf: 'srgb' },
  { label: 'wall roughness', src: 'textures/backdrop_wall/wall_roughness.png', out: 'textures/backdrop_wall/wall_roughness.ktx2', kind: 'etc1s', oetf: 'linear' },
  { label: 'wall normal', src: 'textures/backdrop_wall/wall_normal.png', out: 'textures/backdrop_wall/wall_normal.ktx2', kind: 'uastc-normal', oetf: 'linear' },
  { label: 'wall window shadow', src: 'textures/backdrop_wall/wall_window_shadow.png', out: 'textures/backdrop_wall/wall_window_shadow.ktx2', kind: 'uastc-shadow', oetf: 'linear' },
]

function toktxArgs(job) {
  if (job.kind === 'uastc-normal') {
    return ['--encode', 'uastc', '--uastc_quality', '3', '--uastc_rdo_l', '1.25', '--uastc_rdo_d', '65536', '--zcmp', '20', '--assign_oetf', 'linear', '--genmipmap']
  }
  if (job.kind === 'uastc-shadow') {
    return ['--encode', 'uastc', '--uastc_quality', '3', '--zcmp', '20', '--assign_oetf', 'linear', '--genmipmap']
  }
  return ['--encode', 'etc1s', '--clevel', '4', '--qlevel', '255', '--assign_oetf', job.oetf, '--genmipmap']
}

async function main() {
  let vramBefore = 0
  let vramAfter = 0

  await withTempDir('portfolio-scene-ktx2-', async (tempDir) => {
    for (const job of JOBS) {
      const inputPath = path.join(sourceDir, job.src)
      const outputPath = path.join(publicDir, job.out)
      const tempImage = path.join(tempDir, `${path.basename(job.out, '.ktx2')}.png`)
      const tempKtx2 = path.join(tempDir, `${path.basename(job.out, '.ktx2')}.ktx2`)

      const metadata = await sharp(inputPath).metadata()
      let pipeline = sharp(inputPath)
      if (job.resize) pipeline = pipeline.resize(job.resize[0], job.resize[1], { kernel: 'lanczos3', fit: 'fill' })
      // Match TextureLoader's flipY = true by flipping the pixels before encoding.
      pipeline = pipeline.flip().png()
      await pipeline.toFile(tempImage)

      const encodedMeta = await sharp(tempImage).metadata()
      const stats = await sharp(tempImage).stats()
      const alpha = stats.channels[3]
      const hasAlpha = Boolean(alpha && alpha.min < 255)

      runToktx(['--t2', ...toktxArgs(job), tempKtx2, tempImage])
      await mkdir(path.dirname(outputPath), { recursive: true })
      await writeFile(outputPath, await readFile(tempKtx2))

      const outStat = await stat(outputPath)
      const inStat = await stat(inputPath)
      const width = encodedMeta.width
      const height = encodedMeta.height
      const bytesPerPixel = job.kind.startsWith('uastc') ? 1 : hasAlpha ? 1 : 0.5
      vramBefore += textureVram(metadata.width, metadata.height, 4)
      vramAfter += textureVram(width, height, bytesPerPixel)
      console.log(`${job.label} (${job.src}): ${metadata.width}x${metadata.height} ${kb(inStat.size)} -> ${width}x${height} ${kb(outStat.size)} ${job.kind}/${job.oetf}${hasAlpha ? ' +alpha' : ''}`)
    }
  })

  console.log(`VRAM estimate: ${mb(vramBefore)} -> ${mb(vramAfter, 2)} (with mips)`)
}

runMain(import.meta.url, main)
