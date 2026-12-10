#!/usr/bin/env node
// Composes the poster print on the wall (src/scene/backdrop/Poster.jsx): the Resident Evil 2
// cover, printed with a thin border of slightly aged paper.
//
// Resident Evil 2 cover art © CAPCOM CO., LTD. Used as a fan tribute; it is not covered by
// this repository's MIT license (see README.md).
//
// Inputs:  assets/source/textures/backdrop_wall/re2_cover.webp
// Outputs: assets/source/textures/backdrop_wall/poster_re2.png
//          (versioned source; encoded to public/ by encode_scene_textures.mjs)
//
// Usage: npm run compose:poster && npm run encode:textures
import sharp from 'sharp'
import { runMain } from '../lib/cli.mjs'
import { fromRoot, relativeToRoot } from '../lib/paths.mjs'

const input = fromRoot('assets', 'source', 'textures', 'backdrop_wall', 're2_cover.webp')
const output = fromRoot('assets', 'source', 'textures', 'backdrop_wall', 'poster_re2.png')

// 1024 x 1132 px: multiples of 4 for the block-compressed KTX2. The print is 0.3 m wide,
// so BACKDROP_POSTER.printSize is [0.3, 0.3 * 1132 / 1024].
const WIDTH = 1024
const HEIGHT = 1132
const BORDER = 28
// The source scan has stray light pixels on its outer edge.
const SCAN_TRIM = 4
const PAPER = [214, 205, 185]
const SEED = 1998

/** Off-white paper with fine grain, yellowing towards the edges. */
function paper() {
  let state = SEED
  const random = () => {
    state = (state * 1664525 + 1013904223) >>> 0
    return state / 4294967296
  }
  const data = Buffer.alloc(WIDTH * HEIGHT * 3)
  for (let y = 0; y < HEIGHT; y += 1) {
    for (let x = 0; x < WIDTH; x += 1) {
      const edge = Math.min(x, y, WIDTH - 1 - x, HEIGHT - 1 - y) / BORDER
      const age = Math.max(0, 1 - edge) * 0.12
      const grain = (random() - 0.5) * 10
      const offset = (y * WIDTH + x) * 3
      data[offset] = PAPER[0] * (1 - age * 0.4) + grain
      data[offset + 1] = PAPER[1] * (1 - age * 0.7) + grain
      data[offset + 2] = PAPER[2] * (1 - age) + grain
    }
  }
  return sharp(data, { raw: { width: WIDTH, height: HEIGHT, channels: 3 } })
}

async function main() {
  const { width, height } = await sharp(input).metadata()
  const cover = await sharp(input)
    .extract({ left: SCAN_TRIM, top: SCAN_TRIM, width: width - SCAN_TRIM * 2, height: height - SCAN_TRIM * 2 })
    .resize(WIDTH - BORDER * 2, HEIGHT - BORDER * 2, { kernel: 'lanczos3', fit: 'fill' })
    .toBuffer()
  await paper()
    .composite([{ input: cover, left: BORDER, top: BORDER }])
    .png()
    .toFile(output)
  console.log(`wrote ${relativeToRoot(output)}`)
}

runMain(import.meta.url, main)
