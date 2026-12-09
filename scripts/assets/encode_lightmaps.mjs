#!/usr/bin/env node
// Encodes the baked lightmap atlases (bake/textures/*.png, written by
// scripts/blender/bake_lightmap.py) as KTX2 for the app (public/textures/lightmap/*.ktx2):
//
// - UASTC (BC7/ASTC on the GPU, 1 B/px) + rate-distortion optimisation + zstd.
//   UASTC instead of ETC1S because ETC1S's palettised endpoints band visibly in the
//   long, dark irradiance gradients of a lightmap.
// - Lightmaps hold sRGB-curve-encoded irradiance (see src/data/lightmap_info.json "encoding"),
//   so they are tagged sRGB: the GPU decodes them to linear for free. The AO atlases
//   are not encoded: the app does not use them (the lightmap already has occlusion).
// - No vertical flip: the PNGs are already stored top-down in glTF UV order and are
//   meant for flipY = false, which is exactly how KTX2 textures are uploaded.
// - Full mip chain; the bake leaves a 12 px dilated margin around every UV island.
// - Size: the props atlases stay 2048 px (many small islands; 1024 px lost contact
//   shadows: 29.6 dB on covered texels). The backdrop atlases only hold the large, smooth
//   wall/floor/baseboards and are downscaled to 1024 px with Lanczos (~35 dB), which
//   cuts them to ~1/4 of the bytes.
//
// - Guard: every PNG must have the atlas size recorded by the same bake in
//   src/data/lightmap_info.json ("atlas_size"), so a quick/low-resolution bake or a
//   PNG left over from an older bake is never shipped with mismatched metadata.
//
// Inputs:  bake/textures/lightmap_{props,props_lamp,backdrop,backdrop_lamp}.png,
//          src/data/lightmap_info.json
// Outputs: public/textures/lightmap/*.ktx2 (versioned)
//
// Requires KTX-Software 4.4.2 (toktx on PATH, or TOKTX_PATH).
// Usage: npm run encode:lightmaps   (refreshes asset revisions)
import { mkdir, readFile, stat } from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'
import { kb, runToktx, withTempDir } from '../lib/ktx.mjs'
import { runMain } from '../lib/cli.mjs'
import { fromRoot, relativeToRoot } from '../lib/paths.mjs'

const inputDir = fromRoot('bake', 'textures')
const outputDir = fromRoot('public', 'textures', 'lightmap')
const infoPath = fromRoot('src', 'data', 'lightmap_info.json')

// rdo: UASTC RDO lambda (lower = closer to the source, bigger file).
// group: key of the atlas in lightmap_info.json "atlas_size".
// size: longest side after a Lanczos3 downscale (aspect ratio kept); omit to keep the bake size.
export const LIGHTMAP_JOBS = [
  { name: 'lightmap_props', group: 'props', oetf: 'srgb', rdo: 1 },
  { name: 'lightmap_props_lamp', group: 'props', oetf: 'srgb', rdo: 1 },
  { name: 'lightmap_backdrop', group: 'backdrop', oetf: 'srgb', rdo: 1, size: 1024 },
  { name: 'lightmap_backdrop_lamp', group: 'backdrop', oetf: 'srgb', rdo: 1, size: 1024 },
]

/** Atlas size per group from lightmap_info.json (a single number in older bakes). */
async function expectedAtlasSizes() {
  const { atlas_size: atlasSize } = JSON.parse(await readFile(infoPath, 'utf8'))
  if (typeof atlasSize === 'number') return { props: atlasSize, backdrop: atlasSize }
  if (atlasSize && typeof atlasSize === 'object') return atlasSize
  throw new Error(`${relativeToRoot(infoPath)} has no "atlas_size": re-run "npm run bake:lightmap".`)
}

/** Throws if any bake PNG does not have the atlas size recorded in lightmap_info.json. */
export async function verifyBakeDimensions() {
  const sizes = await expectedAtlasSizes()
  const problems = []
  for (const job of LIGHTMAP_JOBS) {
    const source = path.join(inputDir, `${job.name}.png`)
    try {
      await stat(source)
    } catch {
      throw new Error(`${relativeToRoot(source)} is missing: run "npm run bake:lightmap" first.`)
    }
    const expected = sizes[job.group]
    const { width, height } = await sharp(source).metadata()
    if (width !== expected || height !== expected) {
      problems.push(`${relativeToRoot(source)} is ${width}x${height} px, lightmap_info.json atlas_size.${job.group} is ${expected}`)
    }
  }
  if (problems.length) {
    throw new Error(`Bake output does not match src/data/lightmap_info.json (stale or quick bake?):\n  ${problems.join('\n  ')}\nRe-run "npm run bake:lightmap" (full quality) so the PNGs and lightmap_info.json come from the same bake.`)
  }
}

export async function encodeLightmaps() {
  await verifyBakeDimensions()
  await mkdir(outputDir, { recursive: true })
  await withTempDir('portfolio-lightmap-', async (tempDir) => {
    for (const job of LIGHTMAP_JOBS) {
      const source = path.join(inputDir, `${job.name}.png`)
      const output = path.join(outputDir, `${job.name}.ktx2`)
      let input = source
      if (job.size) {
        input = path.join(tempDir, `${job.name}.png`)
        await sharp(source)
          .resize(job.size, job.size, { fit: 'inside', kernel: 'lanczos3' })
          .png()
          .toFile(input)
      }
      const { width, height } = await sharp(input).metadata()
      runToktx([
        '--t2', '--encode', 'uastc', '--uastc_quality', '3', '--uastc_rdo_l', String(job.rdo), '--uastc_rdo_d', '65536',
        '--zcmp', '20', '--assign_oetf', job.oetf, '--target_type', 'RGB', '--genmipmap', output, input,
      ])
      const [a, b] = await Promise.all([stat(source), stat(output)])
      console.log(`${job.name}: ${kb(a.size)} png -> ${kb(b.size)} ktx2 (${width}x${height} px, uastc rdo ${job.rdo}, ${job.oetf})`)
    }
  })
}

runMain(import.meta.url, encodeLightmaps)
