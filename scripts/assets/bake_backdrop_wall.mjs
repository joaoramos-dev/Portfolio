#!/usr/bin/env node
// Build-time baker for the BackdropWall textures.
//
// This runs the EXACT same canvas 2D code that BackdropWall used to execute on the
// main thread at mount (same seed 74291, same LCG, same order of random() calls)
// inside a headless Chromium page. Keeping the generation offline means the page no
// longer blocks while painting 1024x768 pixels, stains, cracks, roughness and the
// Sobel normal map.
//
// Inputs:  none (procedural, deterministic seed)
// Outputs: assets/source/textures/backdrop_wall/wall_{albedo,roughness,normal,window_shadow}.png
//          (versioned sources; encoded to public/ by encode_scene_textures.mjs)
//
// Requires the Playwright Chromium build once: `npx playwright install chromium`.
// Usage: npm run bake:wall && npm run encode:textures
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { runMain } from '../lib/cli.mjs'
import { fromRoot, relativeToRoot } from '../lib/paths.mjs'

const outputDirectory = fromRoot('assets', 'source', 'textures', 'backdrop_wall')

// Generated inside the browser page so document/canvas are available.
/* global document -- generateWallMaps is serialized and run in Chromium by page.evaluate(). */
function generateWallMaps() {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 768
  const context = canvas.getContext('2d')
  const image = context.createImageData(canvas.width, canvas.height)
  let seed = 74291
  const random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seed / 4294967296
  }
  for (let index = 0; index < image.data.length; index += 4) {
    const pixel = index / 4
    const x = pixel % canvas.width
    const y = Math.floor(pixel / canvas.width)
    const grain = (random() - 0.5) * 8
    const mottling = Math.sin(x * 0.012 + Math.sin(y * 0.017)) * 11 + Math.sin(y * 0.021) * 7
    image.data[index] = 130 + grain + mottling
    image.data[index + 1] = 91 + grain * 0.76 + mottling * 0.7
    image.data[index + 2] = 64 + grain * 0.54 + mottling * 0.46
    image.data[index + 3] = 255
  }
  context.putImageData(image, 0, 0)
  for (let index = 0; index < 34; index += 1) {
    const x = random() * canvas.width
    const y = random() * canvas.height
    const radius = 30 + random() * 120
    const stain = context.createRadialGradient(x, y, 0, x, y, radius)
    stain.addColorStop(0, `rgba(42, 27, 18, ${0.05 + random() * 0.06})`)
    stain.addColorStop(1, 'rgba(42, 27, 18, 0)')
    context.fillStyle = stain
    context.fillRect(x - radius, y - radius, radius * 2, radius * 2)
  }
  const cracks = [
    [[274, 128], [288, 151], [279, 174], [302, 192], [296, 224]],
    [[296, 224], [274, 245], [285, 267], [266, 287]],
    [[296, 224], [321, 238], [315, 259], [340, 276]],
    [[566, 176], [585, 199], [574, 225], [599, 248], [588, 276]],
    [[599, 248], [625, 263], [633, 287]],
    [[588, 276], [566, 296], [578, 321]],
    [[726, 158], [702, 180], [716, 204], [692, 226], [707, 252]],
    [[716, 204], [744, 218], [750, 241]],
    [[870, 384], [848, 409], [865, 432], [842, 459], [856, 489]],
    [[865, 432], [893, 447], [899, 473]],
    [[122, 470], [145, 489], [135, 516], [160, 535]],
    [[135, 516], [114, 539], [121, 566]],
  ]
  context.lineCap = 'round'
  context.lineJoin = 'round'
  cracks.forEach((crack, index) => {
    context.beginPath()
    context.moveTo(...crack[0])
    crack.slice(1).forEach((point) => context.lineTo(...point))
    context.strokeStyle = index % 3 === 0 ? 'rgba(33, 20, 12, 0.58)' : 'rgba(38, 24, 15, 0.42)'
    context.lineWidth = index % 3 === 0 ? 2.4 : 1.5
    context.stroke()
    context.beginPath()
    context.moveTo(crack[0][0] + 1.4, crack[0][1] + 1.4)
    crack.slice(1).forEach((point) => context.lineTo(point[0] + 1.4, point[1] + 1.4))
    context.strokeStyle = 'rgba(213, 165, 112, 0.14)'
    context.lineWidth = 1
    context.stroke()
  })
  const textureCanvas = document.createElement('canvas')
  textureCanvas.width = 512
  textureCanvas.height = 384
  const textureContext = textureCanvas.getContext('2d')
  textureContext.drawImage(canvas, 0, 0, textureCanvas.width, textureCanvas.height)

  const roughnessCanvas = document.createElement('canvas')
  roughnessCanvas.width = textureCanvas.width
  roughnessCanvas.height = textureCanvas.height
  const roughnessContext = roughnessCanvas.getContext('2d')
  const roughnessData = roughnessContext.createImageData(textureCanvas.width, textureCanvas.height)
  for (let index = 0; index < roughnessData.data.length; index += 4) {
    const value = Math.round(218 + (random() - 0.5) * 28)
    roughnessData.data[index] = value
    roughnessData.data[index + 1] = value
    roughnessData.data[index + 2] = value
    roughnessData.data[index + 3] = 255
  }
  roughnessContext.putImageData(roughnessData, 0, 0)

  const source = textureContext.getImageData(0, 0, textureCanvas.width, textureCanvas.height).data
  const normalCanvas = document.createElement('canvas')
  normalCanvas.width = textureCanvas.width
  normalCanvas.height = textureCanvas.height
  const normalContext = normalCanvas.getContext('2d')
  const normalData = normalContext.createImageData(textureCanvas.width, textureCanvas.height)
  const heightAt = (x, y) => {
    const index = (y * textureCanvas.width + x) * 4
    return (source[index] * 0.299 + source[index + 1] * 0.587 + source[index + 2] * 0.114) / 255
  }
  for (let y = 0; y < textureCanvas.height; y += 1) {
    for (let x = 0; x < textureCanvas.width; x += 1) {
      const dx = (heightAt(Math.min(textureCanvas.width - 1, x + 1), y) - heightAt(Math.max(0, x - 1), y)) * 5.5
      const dy = (heightAt(x, Math.min(textureCanvas.height - 1, y + 1)) - heightAt(x, Math.max(0, y - 1))) * 5.5
      let nx = -dx
      let ny = -dy
      let nz = 1
      const length = Math.hypot(nx, ny, nz)
      nx /= length
      ny /= length
      nz /= length
      const index = (y * textureCanvas.width + x) * 4
      normalData.data[index] = Math.round((nx * 0.5 + 0.5) * 255)
      normalData.data[index + 1] = Math.round((ny * 0.5 + 0.5) * 255)
      normalData.data[index + 2] = Math.round((nz * 0.5 + 0.5) * 255)
      normalData.data[index + 3] = 255
    }
  }
  normalContext.putImageData(normalData, 0, 0)

  const shadowCanvas = document.createElement('canvas')
  shadowCanvas.width = 512
  shadowCanvas.height = 384
  const shadowContext = shadowCanvas.getContext('2d')
  shadowContext.save()
  shadowContext.transform(1, 0, -0.06, 1, 0, 0)
  shadowContext.beginPath()
  shadowContext.rect(0, 0, 146, 332)
  shadowContext.clip()
  for (let y = 18; y < 330; y += 31) {
    const band = shadowContext.createLinearGradient(0, y - 9, 0, y + 19)
    band.addColorStop(0, 'rgba(8, 5, 3, 0)')
    band.addColorStop(0.24, 'rgba(8, 5, 3, 0.22)')
    band.addColorStop(0.72, 'rgba(8, 5, 3, 0.3)')
    band.addColorStop(1, 'rgba(8, 5, 3, 0)')
    shadowContext.fillStyle = band
    shadowContext.fillRect(0, y - 9, 146, 28)
  }
  shadowContext.restore()

  return {
    'wall_albedo.png': textureCanvas.toDataURL('image/png'),
    'wall_roughness.png': roughnessCanvas.toDataURL('image/png'),
    'wall_normal.png': normalCanvas.toDataURL('image/png'),
    'wall_window_shadow.png': shadowCanvas.toDataURL('image/png'),
  }
}

async function main() {
  const browser = await chromium.launch({ headless: true })
  try {
    const page = await browser.newPage()
    await page.setContent('<!doctype html><html><body></body></html>')
    const maps = await page.evaluate(generateWallMaps)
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
