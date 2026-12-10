#!/usr/bin/env node
// Build-time baker for the backdrop wall textures (src/scene/backdrop/Wall.jsx).
//
// Paints an aged plaster wall procedurally in a headless Chromium page (canvas 2D +
// typed arrays), with a fixed seed so every run gives the same pixels:
//   - albedo: neutral warm-grey plaster, multi-octave mottling, patched areas, vertical
//     water streaks, grime under the ceiling, hairline cracks, and a darker painted dado
//     with a wooden chair rail at CHAIR_RAIL_HEIGHT;
//   - height -> normal: plaster relief, crack grooves, the rail moulding profile;
//   - roughness: matte plaster, slightly smoother paint and varnished rail.
//
// The texture maps 1:1 onto the wall plane (WALL_SIZE metres, canvas top = ceiling,
// canvas left = left of the camera view), so features are placed in metres.
//
// Inputs:  none (procedural, deterministic seed)
// Outputs: assets/source/textures/backdrop_wall/wall_{albedo,roughness,normal}.png
//          (versioned sources; encoded to public/ by encode_scene_textures.mjs)
//
// Requires the Playwright Chromium build once: `npx playwright install chromium`.
// Usage: npm run bake:wall && npm run encode:textures
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { runMain } from '../lib/cli.mjs'
import { fromRoot, relativeToRoot } from '../lib/paths.mjs'
import { BACKDROP_WALL } from '../../src/config/scene.js'

const outputDirectory = fromRoot('assets', 'source', 'textures', 'backdrop_wall')

/** The wall plane of Wall.jsx; canvas x = 0 is its +z edge (the left of the camera view). */
const [wallWidth, wallHeight] = BACKDROP_WALL.size
const WALL = {
  width: wallWidth,
  height: wallHeight,
  bottom: BACKDROP_WALL.position[1] - wallHeight / 2,
}
const SETTINGS = {
  seed: 74291,
  albedoWidth: 3072,
  roughnessWidth: 1536,
  chairRailHeight: 0.85,
  chairRailWidth: 0.045,
}

// Generated inside the browser page so document/canvas are available.
/* global document -- generateWallMaps is serialized and run in Chromium by page.evaluate(). */
function generateWallMaps({ wall, settings }) {
  let seed = settings.seed
  const random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seed / 4294967296
  }
  const clamp01 = (value) => Math.min(1, Math.max(0, value))
  const smoothstep = (edge0, edge1, value) => {
    const t = clamp01((value - edge0) / (edge1 - edge0))
    return t * t * (3 - 2 * t)
  }
  const mix = (a, b, t) => a + (b - a) * t

  // Hash-based value noise, fBm in metres so detail density does not depend on resolution.
  const hash = (x, y, salt) => {
    let h = (x * 374761393 + y * 668265263 + salt * 1442695041) | 0
    h = Math.imul(h ^ (h >>> 13), 1274126177)
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296
  }
  const valueNoise = (x, y, salt) => {
    const x0 = Math.floor(x)
    const y0 = Math.floor(y)
    const fx = x - x0
    const fy = y - y0
    const ux = fx * fx * (3 - 2 * fx)
    const uy = fy * fy * (3 - 2 * fy)
    const a = hash(x0, y0, salt)
    const b = hash(x0 + 1, y0, salt)
    const c = hash(x0, y0 + 1, salt)
    const d = hash(x0 + 1, y0 + 1, salt)
    return mix(mix(a, b, ux), mix(c, d, ux), uy)
  }
  const fbm = (x, y, octaves, salt) => {
    let sum = 0
    let amplitude = 0.5
    let frequency = 1
    let norm = 0
    for (let octave = 0; octave < octaves; octave += 1) {
      sum += valueNoise(x * frequency, y * frequency, salt + octave * 17) * amplitude
      norm += amplitude
      amplitude *= 0.5
      frequency *= 2.03
    }
    return sum / norm
  }

  const width = settings.albedoWidth
  const pxPerMetre = width / wall.width
  const height = Math.round((wall.height * pxPerMetre) / 4) * 4
  const metresPerPx = wall.width / width
  const rowOfHeight = (metres) => Math.round(((wall.bottom + wall.height - metres) / wall.height) * height)
  const railCentre = rowOfHeight(settings.chairRailHeight)
  const railHalf = (settings.chairRailWidth * pxPerMetre) / 2

  const pixelCount = width * height
  const albedo = new Float32Array(pixelCount * 3)
  const relief = new Float32Array(pixelCount)
  const rough = new Float32Array(pixelCount)

  // Colours in sRGB 0..255 (the material tint in Wall.jsx sets the overall level).
  const plaster = [141, 123, 118]
  const dadoPaint = [104, 92, 82]
  const railWood = [86, 60, 40]

  for (let y = 0; y < height; y += 1) {
    const yMetres = wall.bottom + wall.height - y * metresPerPx
    const railDistance = Math.abs(y - railCentre)
    const inRail = railDistance <= railHalf
    const belowRail = y > railCentre + railHalf
    for (let x = 0; x < width; x += 1) {
      const xMetres = x * metresPerPx
      const index = y * width + x
      const large = fbm(xMetres * 1.6, yMetres * 1.6, 5, 11)
      const medium = fbm(xMetres * 7, yMetres * 7, 4, 29)
      const grain = valueNoise(xMetres * 260, yMetres * 260, 43)
      let tone = 0.86 + (large - 0.5) * 0.34 + (medium - 0.5) * 0.12 + (grain - 0.5) * 0.05
      let colour = plaster
      let bump = (medium - 0.5) * 0.6 + (grain - 0.5) * 0.25
      let roughness = 0.9 + (medium - 0.5) * 0.08

      // Areas of newer plaster: slightly lighter and smoother where a low-frequency mask peaks.
      const patchMask = smoothstep(0.62, 0.7, fbm(xMetres * 2.4, yMetres * 2.4, 3, 53))
      tone = mix(tone, tone * 1.04 + 0.015, patchMask * 0.6)
      roughness = mix(roughness, 0.85, patchMask)
      bump += patchMask * 0.12

      // Grime under the ceiling and towards the corners.
      const topGrime = smoothstep(wall.bottom + wall.height - 0.45, wall.bottom + wall.height, yMetres)
      const sideGrime = Math.max(smoothstep(0.5, 0, xMetres), smoothstep(wall.width - 0.5, wall.width, xMetres))
      tone *= 1 - 0.22 * topGrime * (0.6 + large * 0.8) - 0.18 * sideGrime

      if (belowRail) {
        colour = dadoPaint
        const scuffs = fbm(xMetres * 6, yMetres * 4, 3, 71)
        tone = 0.9 + (large - 0.5) * 0.18 + (scuffs - 0.5) * 0.06 + (grain - 0.5) * 0.03
        roughness = 0.72 + (scuffs - 0.5) * 0.1
        bump = (medium - 0.5) * 0.25 + (grain - 0.5) * 0.08
      }
      if (inRail) {
        // Rounded moulding: a half-cosine profile with a small step on the top edge.
        const t = railDistance / railHalf
        colour = railWood
        const woodGrain = valueNoise(xMetres * 40, y * 0.6, 97)
        tone = 0.92 + (woodGrain - 0.5) * 0.16 - t * t * 0.18
        roughness = 0.55 + (woodGrain - 0.5) * 0.1
        bump = 6 * Math.cos((t * Math.PI) / 2)
      } else if (railDistance <= railHalf + 4) {
        // Contact shadow line where the rail meets the wall.
        tone *= 0.78
      }

      albedo[index * 3] = colour[0] * tone
      albedo[index * 3 + 1] = colour[1] * tone
      albedo[index * 3 + 2] = colour[2] * tone
      relief[index] = bump
      rough[index] = roughness
    }
  }

  // Vertical water streaks running down from the ceiling (stop at the rail).
  for (let streak = 0; streak < Math.round(wall.width * 7); streak += 1) {
    const startX = random() * width
    const length = (0.25 + random() * 1.1) * pxPerMetre
    const streakWidth = 3 + random() * 14
    const strength = 0.03 + random() * 0.06
    const startY = random() * 0.08 * pxPerMetre
    for (let y = Math.floor(startY); y < Math.min(railCentre - railHalf, startY + length); y += 1) {
      const fade = 1 - (y - startY) / length
      const wobble = (valueNoise(streak * 3.1, y * 0.01, 131) - 0.5) * 10
      const centre = startX + wobble
      for (let x = Math.floor(centre - streakWidth); x <= centre + streakWidth; x += 1) {
        if (x < 0 || x >= width) continue
        const falloff = 1 - Math.abs(x - centre) / streakWidth
        if (falloff <= 0) continue
        const index = y * width + x
        const k = 1 - strength * falloff * fade * (0.6 + valueNoise(x * 0.05, y * 0.02, 151) * 0.8)
        albedo[index * 3] *= k
        albedo[index * 3 + 1] *= k
        albedo[index * 3 + 2] *= k * 1.01
      }
    }
  }

  // Hairline cracks: random walks with occasional branches, cut into albedo and relief.
  const drawCrack = (x, y, angle, steps, thickness) => {
    const heading = angle
    for (let step = 0; step < steps; step += 1) {
      angle += (random() - 0.5) * 0.5 + (heading - angle) * 0.08
      x += Math.cos(angle)
      y += Math.sin(angle)
      if (x < 1 || y < 1 || x >= width - 1 || y >= railCentre - railHalf - 2) return
      const radius = thickness * (1 - step / steps) + 0.4
      for (let dy = -2; dy <= 2; dy += 1) {
        for (let dx = -2; dx <= 2; dx += 1) {
          const d = Math.hypot(dx, dy)
          if (d > radius + 0.5) continue
          const index = Math.round(y + dy) * width + Math.round(x + dx)
          const k = 0.8 + 0.2 * clamp01(d / (radius + 0.5))
          albedo[index * 3] *= k
          albedo[index * 3 + 1] *= k
          albedo[index * 3 + 2] *= k
          relief[index] -= 0.35 * (1 - d / (radius + 0.5))
        }
      }
      if (random() < 0.012 && steps - step > 40) drawCrack(x, y, angle + (random() < 0.5 ? -1 : 1) * (0.6 + random() * 0.6), Math.floor((steps - step) * 0.5), thickness * 0.6)
    }
  }
  for (let crack = 0; crack < Math.round(wall.width * 2); crack += 1) {
    const x = random() * width
    const y = random() * (railCentre - railHalf) * 0.85
    drawCrack(x, y, Math.PI / 2 + (random() - 0.5) * 1.4, 180 + Math.floor(random() * 320), 0.3 + random() * 0.4)
  }

  const toCanvas = (canvasWidth, canvasHeight, fill) => {
    const canvas = document.createElement('canvas')
    canvas.width = canvasWidth
    canvas.height = canvasHeight
    const context = canvas.getContext('2d')
    const image = context.createImageData(canvasWidth, canvasHeight)
    fill(image.data)
    context.putImageData(image, 0, 0)
    return canvas
  }
  const resample = (source, targetWidth) => {
    const canvas = document.createElement('canvas')
    canvas.width = targetWidth
    canvas.height = Math.round((source.height * targetWidth) / source.width / 4) * 4
    const context = canvas.getContext('2d')
    context.imageSmoothingQuality = 'high'
    context.drawImage(source, 0, 0, canvas.width, canvas.height)
    return canvas
  }

  const albedoCanvas = toCanvas(width, height, (data) => {
    for (let index = 0; index < pixelCount; index += 1) {
      data[index * 4] = albedo[index * 3]
      data[index * 4 + 1] = albedo[index * 3 + 1]
      data[index * 4 + 2] = albedo[index * 3 + 2]
      data[index * 4 + 3] = 255
    }
  })

  const normalStrength = 0.9
  const normalCanvas = toCanvas(width, height, (data) => {
    const at = (x, y) => relief[Math.min(height - 1, Math.max(0, y)) * width + Math.min(width - 1, Math.max(0, x))]
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const dx = (at(x + 1, y) - at(x - 1, y)) * normalStrength
        // Canvas rows grow downwards; OpenGL normal maps expect +Y up.
        const dy = (at(x, y - 1) - at(x, y + 1)) * normalStrength
        const length = Math.hypot(dx, dy, 1)
        const index = (y * width + x) * 4
        data[index] = Math.round((-dx / length) * 127.5 + 127.5)
        data[index + 1] = Math.round((-dy / length) * 127.5 + 127.5)
        data[index + 2] = Math.round((1 / length) * 127.5 + 127.5)
        data[index + 3] = 255
      }
    }
  })

  const roughnessCanvas = resample(
    toCanvas(width, height, (data) => {
      for (let index = 0; index < pixelCount; index += 1) {
        const value = Math.round(clamp01(rough[index]) * 255)
        data[index * 4] = value
        data[index * 4 + 1] = value
        data[index * 4 + 2] = value
        data[index * 4 + 3] = 255
      }
    }),
    settings.roughnessWidth,
  )

  return {
    'wall_albedo.png': albedoCanvas.toDataURL('image/png'),
    'wall_roughness.png': roughnessCanvas.toDataURL('image/png'),
    'wall_normal.png': normalCanvas.toDataURL('image/png'),
  }
}

async function main() {
  const browser = await chromium.launch({ headless: true })
  try {
    const page = await browser.newPage()
    await page.setContent('<!doctype html><html><body></body></html>')
    const maps = {
      ...(await page.evaluate(generateWallMaps, { wall: WALL, settings: SETTINGS })),
    }
    await mkdir(outputDirectory, { recursive: true })
    for (const [name, dataUrl] of Object.entries(maps)) {
      const base64 = dataUrl.replace(/^data:image\/png;base64,/, '')
      await writeFile(join(outputDirectory, name), Buffer.from(base64, 'base64'))
      console.log(`wrote ${relativeToRoot(join(outputDirectory, name))}`)
    }
  } finally {
    await browser.close()
  }
}

runMain(import.meta.url, main)
