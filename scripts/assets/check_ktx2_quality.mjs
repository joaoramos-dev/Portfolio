#!/usr/bin/env node
// Measures the KTX2 textures of public/models/web/desk_room_web.glb against the
// source GLB: decodes each one with `ktx extract --transcode rgba8` and reports
// RGB PSNR (and mean angular error for normal maps). Downscaled textures are
// compared twice: against the source resized to the same size, and with the
// decoded image upscaled back to the source size (the detail actually lost).
//
// Exits with code 1 when a texture misses the thresholds below, and fails right
// away when a source texture is missing from the web GLB.
//
// Inputs:  public/models/web/desk_room_web.glb (KTX2 textures),
//          assets/source/models/desk_room_web.glb (original textures; local-only, see
//          scripts/README.md)
// Output:  console table; optionally the same table as Markdown in [report.md]
//
// Requires KTX-Software 4.4.2 (`ktx` on PATH, or KTX_PATH).
// Usage: npm run check:ktx2 [-- report.md]
import { stat, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { MeshoptDecoder } from 'meshoptimizer'
import sharp from 'sharp'
import { runMain } from '../lib/cli.mjs'
import { runKtx, withTempDir } from '../lib/ktx.mjs'
import { fromRoot } from '../lib/paths.mjs'
import { collectTextureRoles, encodingFor } from './optimize_models.mjs'

const PSNR_MIN = 35
const NORMAL_PSNR_MIN = 33
const NORMAL_ANGLE_MAX = 3

function psnr(a, b) {
  let mse = 0
  let n = 0
  for (let i = 0; i < a.length; i += 4) {
    for (let c = 0; c < 3; c++) {
      const d = a[i + c] - b[i + c]
      mse += d * d
      n++
    }
  }
  return mse === 0 ? Infinity : 10 * Math.log10((255 * 255) / (mse / n))
}

function meanAngle(a, b) {
  let sum = 0
  let n = 0
  for (let i = 0; i < a.length; i += 4) {
    const ax = a[i] / 127.5 - 1, ay = a[i + 1] / 127.5 - 1, az = a[i + 2] / 127.5 - 1
    const bx = b[i] / 127.5 - 1, by = b[i + 1] / 127.5 - 1, bz = b[i + 2] / 127.5 - 1
    const dot = (ax * bx + ay * by + az * bz) / ((Math.hypot(ax, ay, az) || 1) * (Math.hypot(bx, by, bz) || 1))
    sum += Math.acos(Math.max(-1, Math.min(1, dot))) * (180 / Math.PI)
    n++
  }
  return sum / n
}

const raw = (input, size) => {
  let pipeline = sharp(input)
  if (size) pipeline = pipeline.resize(size[0], size[1], { kernel: 'lanczos3' })
  return pipeline.ensureAlpha().raw().toBuffer({ resolveWithObject: true })
}

async function main() {
  await MeshoptDecoder.ready
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
  const sourcePath = fromRoot('assets', 'source', 'models', 'desk_room_web.glb')
  const outputPath = fromRoot('public', 'models', 'web', 'desk_room_web.glb')
  const srcDoc = await io.read(sourcePath)
  const outDoc = await io.read(outputPath)
  const outByName = new Map(outDoc.getRoot().listTextures().map((texture) => [texture.getName(), texture]))
  const roles = collectTextureRoles(srcDoc)

  const rows = await withTempDir('ktx2-quality-', async (temp) => {
    const result = []
    for (const [index, texture] of srcDoc.getRoot().listTextures().entries()) {
      const name = texture.getName()
      const encoding = encodingFor(name, roles.get(texture) || new Set())
      const out = outByName.get(name)
      if (!out || !out.getImage()) {
        throw new Error(`Texture "${name}" is missing from ${path.basename(outputPath)}: re-run "npm run optimize:models".`)
      }
      if (out.getMimeType() !== 'image/ktx2') {
        throw new Error(`Texture "${name}" in ${path.basename(outputPath)} is ${out.getMimeType()}, expected image/ktx2.`)
      }
      const ktxPath = path.join(temp, `t${index}.ktx2`)
      const pngPath = path.join(temp, `t${index}.png`)
      await writeFile(ktxPath, out.getImage())
      runKtx(['extract', '--transcode', 'rgba8', ktxPath, pngPath])
      const decoded = await raw(pngPath)
      const { width, height } = decoded.info
      const [srcWidth, srcHeight] = texture.getSize()
      const reference = await raw(Buffer.from(texture.getImage()), width !== srcWidth ? [width, height] : null)
      const row = {
        name,
        kind: encoding.kind,
        mode: encoding.encode === 'uastc' ? `UASTC rdo ${encoding.rdo}` : 'ETC1S',
        oetf: encoding.oetf,
        size: `${width}`,
        bytes: out.getImage().byteLength,
        psnr: psnr(reference.data, decoded.data),
        angle: encoding.kind === 'normal' ? meanAngle(reference.data, decoded.data) : null,
        psnrFull: null,
      }
      if (width !== srcWidth) {
        const full = await raw(Buffer.from(texture.getImage()))
        const upscaled = await raw(pngPath, [srcWidth, srcHeight])
        row.psnrFull = psnr(full.data, upscaled.data)
      }
      const min = encoding.kind === 'normal' ? NORMAL_PSNR_MIN : PSNR_MIN
      row.flag = row.psnr < min || (row.angle !== null && row.angle > NORMAL_ANGLE_MAX)
      result.push(row)
    }
    return result
  })

  const glbSize = (await stat(outputPath)).size
  const failed = rows.filter((r) => r.flag)
  const lines = [
    `desk_room_web.glb: ${(glbSize / 1e6).toFixed(2)} MB (${glbSize} bytes); textures ${(rows.reduce((s, r) => s + r.bytes, 0) / 1e6).toFixed(2)} MB.`,
    `Thresholds: PSNR >= ${PSNR_MIN} dB (normals >= ${NORMAL_PSNR_MIN} dB and mean error <= ${NORMAL_ANGLE_MAX} deg).`,
    '',
    '| Texture | Role | Mode | Size (px) | KB | PSNR (dB) | PSNR vs 1024 source (dB) | Normal err (deg) | Flag |',
    '| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | --- |',
    ...rows.map((r) => `| ${r.name} | ${r.kind} | ${r.mode} ${r.oetf} | ${r.size} | ${(r.bytes / 1024).toFixed(0)} | ${r.psnr.toFixed(2)} | ${r.psnrFull === null ? '-' : r.psnrFull.toFixed(2)} | ${r.angle === null ? '-' : r.angle.toFixed(2)} | ${r.flag ? 'FLAG' : 'ok'} |`),
    '',
    failed.length ? `${failed.length} texture(s) below threshold: ${failed.map((r) => r.name).join(', ')}` : `All ${rows.length} textures meet the thresholds.`,
  ]
  console.log(lines.join('\n'))
  if (process.argv[2]) await writeFile(process.argv[2], lines.join('\n') + '\n')
  if (failed.length) process.exitCode = 1
}

runMain(import.meta.url, main)
