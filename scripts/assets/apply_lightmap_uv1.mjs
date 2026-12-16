#!/usr/bin/env node
// Transplants the baked lightmap UVs into the original scene models.
//
// scripts/blender/bake_lightmap.py re-exports every model from Blender with a lightmap UV
// set (bake/models/*.glb, outside public/), but those files are not shipped: Blender
// re-encodes all textures and rewrites the materials. This script keeps the source
// models (assets/source/models/*.glb) as the single source of truth and only adds the
// lightmap UV set to them:
//
// - Nodes are matched by name, primitives by index (same material order).
// - Every lightmap vertex is matched to a source vertex with the same position,
//   TEXCOORD_0 and normal. All source attributes are copied from that vertex, so
//   positions/normals/UVs stay bit-identical; only the lightmap UV is new.
// - The lightmap UV atlas has seams the source mesh does not have, so a source vertex
//   that sits on a lightmap seam is duplicated (vertex counts grow a little). The
//   triangle count and the multiset of triangles (by position/UV0/normal) must be
//   identical, otherwise the script fails: the bake and the source are out of sync.
// - The lightmap UV lands on the next free TEXCOORD slot: TEXCOORD_1 everywhere
//   except Table_Rough (it already uses TEXCOORD_1 for the wood), which gets
//   TEXCOORD_2. Meshes without a source TEXCOORD_0 get the bake's placeholder UV0
//   so the TEXCOORD sets stay contiguous (glTF requirement).
// - Nodes whose baked mesh has no lightmap UV (the room's hidden Computer / Monitor /
//   Lamp01 proxies) are copied unchanged.
//
// It also writes src/data/backdropLightmapUv1.json: the lightmap UVs for the
// three.js-built backdrop (wall, floor, baseboards), projected from the baked
// backdrop meshes onto the exact PlaneGeometry/BoxGeometry vertices the app uses (src/scene/backdrop/Wall.jsx, Floor.jsx).
// Each three.js triangle is resolved to ONE baked UV island of the matching baked
// object (by its centroid) and all its corners are projected inside that island; a
// vertex shared by triangles that resolve to different UVs fails loudly.
//
// The wall plant has no atlas tile: its baked light is stored per vertex. bake/plant_light.json
// holds the irradiance of every source vertex, written here as two attributes (_LIGHT_ROOM,
// _LIGHT_LAMP: 8 bits per channel, sqrt(E / scale)) with their scales in the mesh extras.
//
// Inputs:  assets/source/models/*.glb (shipped models), bake/models/*_lightmap.glb
//          (Blender re-exports carrying the lightmap UVs) and bake/plant_light.json, both
//          from `npm run bake:lightmap`.
// Outputs: artifacts/models_uv1/*.glb (git-ignored), consumed by optimize_models.mjs;
//          artifacts/models_uv1/manifest.json, the SHA-256 of every input above, which
//          optimize_models.mjs checks so it never ships UVs transplanted from stale sources;
//          src/data/backdropLightmapUv1.json.
// Usage: npm run lightmap:uv1   (after `npm run bake:lightmap`)
import { access, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { NodeIO } from '@gltf-transform/core'
import { prune } from '@gltf-transform/functions'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { MeshoptDecoder } from 'meshoptimizer'
import { BoxGeometry, Euler, Matrix3, Matrix4, PlaneGeometry, Quaternion, Triangle, Vector2, Vector3 } from 'three'
import { BACKDROP_BASEBOARD, BACKDROP_WALL } from '../../src/config/scene.js'
import { runMain } from '../lib/cli.mjs'
import { sha256File } from '../lib/hash.mjs'
import { fromRoot, relativeToRoot } from '../lib/paths.mjs'

const sourceDir = fromRoot('assets', 'source', 'models')
const bakedDir = fromRoot('bake', 'models')
export const UV1_DIR = fromRoot('artifacts', 'models_uv1')
export const UV1_MANIFEST = path.join(UV1_DIR, 'manifest.json')
const BACKDROP_UV_JSON = fromRoot('src', 'data', 'backdropLightmapUv1.json')
const BACKDROP_BAKE = 'backdrop_lightmap.glb'
const PLANT = 'wall_plant.glb'
const PLANT_LIGHT = fromRoot('bake', 'plant_light.json')
const PAIRS = [
  ['desk_room_web.glb', 'desk_room_lightmap.glb'],
  ['crt_alinhado.glb', 'crt_lightmap.glb'],
  ['mural_case_props.glb', 'mural_case_props_lightmap.glb'],
  ['desk_lamp_realistic.glb', 'lamp_lightmap.glb'],
]
const POS_EPS = 2e-4
const UV_EPS = 2e-4

class Mismatch extends Error {}
const fail = (msg) => { throw new Mismatch(msg) }

const q = (v, eps) => Math.round(v / eps)
function readAll(accessor) {
  const out = []
  const el = []
  for (let i = 0; i < accessor.getCount(); i++) out.push(accessor.getElement(i, el).slice())
  return out
}
function texcoordCount(prim) {
  let n = 0
  while (prim.getAttribute(`TEXCOORD_${n}`)) n++
  return n
}

function transplantPrimitive(doc, label, src, baked) {
  const srcUvCount = texcoordCount(src)
  const bakedUvCount = texcoordCount(baked)
  const hasSrcUv0 = srcUvCount > 0
  // Lightmap layer = last TEXCOORD set of the baked primitive.
  const lmSet = bakedUvCount - 1
  if (lmSet < 1) return { skipped: true }
  if (hasSrcUv0 && lmSet !== srcUvCount) fail(`${label}: baked lightmap set TEXCOORD_${lmSet} but source has ${srcUvCount} sets`)

  const sPos = readAll(src.getAttribute('POSITION'))
  const sNor = src.getAttribute('NORMAL') ? readAll(src.getAttribute('NORMAL')) : null
  const sUv0 = hasSrcUv0 ? readAll(src.getAttribute('TEXCOORD_0')) : null
  const bPos = readAll(baked.getAttribute('POSITION'))
  const bNor = baked.getAttribute('NORMAL') ? readAll(baked.getAttribute('NORMAL')) : null
  const bUv0 = readAll(baked.getAttribute('TEXCOORD_0'))
  const bLm = readAll(baked.getAttribute(`TEXCOORD_${lmSet}`))
  const sIdx = src.getIndices() ? Array.from(src.getIndices().getArray()) : sPos.map((_, i) => i)
  const bIdx = baked.getIndices() ? Array.from(baked.getIndices().getArray()) : bPos.map((_, i) => i)
  if (sIdx.length !== bIdx.length) fail(`${label}: triangle count differs (source ${sIdx.length / 3}, baked ${bIdx.length / 3})`)

  const key = (p, uv) => `${q(p[0], POS_EPS)},${q(p[1], POS_EPS)},${q(p[2], POS_EPS)}` + (uv ? `|${q(uv[0], UV_EPS)},${q(uv[1], UV_EPS)}` : '')
  const buckets = new Map()
  sPos.forEach((p, i) => {
    const k = key(p, sUv0 && sUv0[i])
    if (!buckets.has(k)) buckets.set(k, [])
    buckets.get(k).push(i)
  })
  const near = (k) => {
    // tolerate rounding at bucket borders: probe the 3x3x3 position neighbourhood
    const hit = buckets.get(k)
    if (hit) return hit
    const [pp, uu] = k.split('|')
    const [x, y, z] = pp.split(',').map(Number)
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
      for (const du of uu ? [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]] : [null]) {
        const [u, v] = uu ? uu.split(',').map(Number) : [0, 0]
        const kk = `${x + dx},${y + dy},${z + dz}` + (uu ? `|${u + du[0]},${v + du[1]}` : '')
        if (buckets.has(kk)) return buckets.get(kk)
      }
    }
    return null
  }
  const match = new Array(bPos.length)
  for (let i = 0; i < bPos.length; i++) {
    const cands = near(key(bPos[i], hasSrcUv0 ? bUv0[i] : null))
    if (!cands) fail(`${label}: baked vertex ${i} (${bPos[i].map((v) => v.toFixed(5))}) has no source vertex with the same position/UV0`)
    let best = -1
    let bestDot = -2
    for (const c of cands) {
      const d = sNor && bNor ? sNor[c][0] * bNor[i][0] + sNor[c][1] * bNor[i][1] + sNor[c][2] * bNor[i][2] : 1
      if (d > bestDot) { bestDot = d; best = c }
    }
    if (bestDot < 0.98) fail(`${label}: baked vertex ${i} normal differs from every source candidate (best dot ${bestDot.toFixed(4)})`)
    const dp = Math.hypot(sPos[best][0] - bPos[i][0], sPos[best][1] - bPos[i][1], sPos[best][2] - bPos[i][2])
    if (dp > 2 * POS_EPS) fail(`${label}: baked vertex ${i} is ${dp} m from its source vertex`)
    match[i] = best
  }
  // Triangle multiset check (by source vertex keys incl. normal).
  const vkey = (i) => key(sPos[i], sUv0 && sUv0[i]) + (sNor ? `|${q(sNor[i][0], 1e-2)},${q(sNor[i][1], 1e-2)},${q(sNor[i][2], 1e-2)}` : '')
  const tri = (a, b, c) => [vkey(a), vkey(b), vkey(c)].sort().join('#')
  const counts = new Map()
  for (let t = 0; t < sIdx.length; t += 3) { const k = tri(sIdx[t], sIdx[t + 1], sIdx[t + 2]); counts.set(k, (counts.get(k) || 0) + 1) }
  for (let t = 0; t < bIdx.length; t += 3) {
    const k = tri(match[bIdx[t]], match[bIdx[t + 1]], match[bIdx[t + 2]])
    const c = counts.get(k)
    if (!c) fail(`${label}: baked triangle ${t / 3} does not exist in the source mesh`)
    counts.set(k, c - 1)
  }

  // Rebuild the source primitive: source attributes gathered through `match`.
  for (const semantic of src.listSemantics()) {
    const acc = src.getAttribute(semantic)
    if (acc.getComponentType() !== 5126 || acc.getNormalized()) fail(`${label}: ${semantic} is not float32, refusing to rewrite it`)
  }
  const newCount = bPos.length
  for (const semantic of src.listSemantics()) {
    const acc = src.getAttribute(semantic)
    const size = acc.getElementSize()
    const arr = new Float32Array(newCount * size)
    const el = []
    for (let i = 0; i < newCount; i++) { acc.getElement(match[i], el); arr.set(el, i * size) }
    src.setAttribute(semantic, doc.createAccessor().setType(acc.getType()).setArray(arr).setBuffer(acc.getBuffer()))
  }
  const buffer = src.getAttribute('POSITION').getBuffer()
  if (!hasSrcUv0) src.setAttribute('TEXCOORD_0', doc.createAccessor().setType('VEC2').setArray(new Float32Array(bUv0.flat())).setBuffer(buffer))
  const lmSemantic = `TEXCOORD_${hasSrcUv0 ? srcUvCount : 1}`
  src.setAttribute(lmSemantic, doc.createAccessor().setType('VEC2').setArray(new Float32Array(bLm.flat())).setBuffer(buffer))
  const IndexArray = newCount > 65535 ? Uint32Array : Uint16Array
  src.setIndices(doc.createAccessor().setType('SCALAR').setArray(new IndexArray(bIdx)).setBuffer(buffer))
  return { skipped: false, lmSemantic, before: sPos.length, after: newCount, tris: sIdx.length / 3 }
}

async function transplantModel(io, srcFile, bakedFile) {
  const doc = await io.read(path.join(sourceDir, srcFile))
  const baked = await io.read(path.join(bakedDir, bakedFile))
  const bakedNodes = new Map(baked.getRoot().listNodes().map((n) => [n.getName(), n]))
  const report = []
  const seenMeshes = new Set()
  for (const node of doc.getRoot().listNodes()) {
    let mesh = node.getMesh()
    if (!mesh) continue
    const bnode = bakedNodes.get(node.getName())
    if (!bnode || !bnode.getMesh()) fail(`${srcFile}: node "${node.getName()}" missing from ${bakedFile}`)
    const bprims = bnode.getMesh().listPrimitives()
    if (bprims.every((p) => !p.getAttribute('TEXCOORD_1'))) { report.push(`  ${node.getName()}: no lightmap UV in bake (kept as-is)`); continue }
    // A mesh shared by several nodes gets one copy per node (each has its own tile).
    if (seenMeshes.has(mesh)) { mesh = mesh.clone(); node.setMesh(mesh) }
    seenMeshes.add(mesh)
    const sprims = mesh.listPrimitives()
    if (sprims.length !== bprims.length) fail(`${srcFile}: "${node.getName()}" has ${sprims.length} primitives, bake has ${bprims.length}`)
    sprims.forEach((sp, i) => {
      const r = transplantPrimitive(doc, `${srcFile}:${node.getName()}[${i}]`, sp, bprims[i])
      report.push(r.skipped ? `  ${node.getName()}[${i}]: no lightmap UV (kept)` : `  ${node.getName()}[${i}]: ${r.lmSemantic}, ${r.tris} tris, verts ${r.before} -> ${r.after}`)
    })
  }
  return { doc, report }
}

// --- wall plant (light per vertex) ---
/** `{ scale, bytes }`: irradiance triplets as RGBA8, sqrt(E / scale), clipping the top 0.1 %. */
function encodeVertexLight(light) {
  const sorted = light.map((rgb) => Math.max(...rgb)).sort((a, b) => a - b)
  const scale = Math.max(1e-4, sorted[Math.floor(sorted.length * 0.999)])
  const bytes = new Uint8Array(light.length * 4).fill(255)
  light.forEach((rgb, i) => rgb.forEach((e, k) => { bytes[i * 4 + k] = Math.round(255 * Math.sqrt(Math.min(1, e / scale))) }))
  return { scale: +scale.toPrecision(4), bytes }
}

async function addPlantLight(io) {
  const doc = await io.read(path.join(sourceDir, PLANT))
  const baked = JSON.parse(await readFile(PLANT_LIGHT, 'utf8'))
  const report = []
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh()
    if (!mesh) continue
    const light = baked[node.getName()]
    const [prim, ...rest] = mesh.listPrimitives()
    const position = prim.getAttribute('POSITION')
    if (!light || rest.length || light.room.length !== position.getCount()) fail(`${PLANT}: "${node.getName()}" does not match bake/plant_light.json`)
    readAll(position).forEach((p, i) => {
      if (Math.hypot(...p.map((v, k) => v - light.position[i][k])) > POS_EPS) fail(`${PLANT}: vertex ${i} of "${node.getName()}" moved since the bake`)
    })
    const lightScale = {}
    for (const part of ['room', 'lamp']) {
      const { scale, bytes } = encodeVertexLight(light[part])
      lightScale[part] = scale
      prim.setAttribute(`_LIGHT_${part.toUpperCase()}`, doc.createAccessor().setType('VEC4').setNormalized(true).setArray(bytes).setBuffer(position.getBuffer()))
    }
    mesh.setExtras({ lightScale })
    report.push(`  ${node.getName()}: ${position.getCount()} verts, light scale ${JSON.stringify(lightScale)}`)
  }
  return { doc, report }
}

// --- backdrop (three.js geometry built in src/scene/backdrop/{Wall,Floor}.jsx) ---
const [WALL_X, WALL_Y, WALL_Z] = BACKDROP_WALL.position
const { length: BASEBOARD_LENGTH, skirt, rail } = BACKDROP_BASEBOARD
const BACKDROP = {
  // [baked node, geometry, position, rotation] exactly as in src/scene/backdrop/Wall.jsx and Floor.jsx
  wall: ['BackdropWall', new PlaneGeometry(...BACKDROP_WALL.size), [WALL_X, WALL_Y, WALL_Z], [0, Math.PI / 2, 0]],
  floor: ['BackdropFloor', new PlaneGeometry(12, 12), [0, 0.004, 0.75], [-Math.PI / 2, 0, 0]],
  baseboardSkirt: ['BackdropBaseboard_Skirt', new BoxGeometry(...skirt.size, BASEBOARD_LENGTH), [...skirt.center, WALL_Z], [0, 0, 0]],
  baseboardRail: ['BackdropBaseboard_Rail', new BoxGeometry(...rail.size, BASEBOARD_LENGTH), [...rail.center, WALL_Z], [0, 0, 0]],
}
async function backdropUv1(io) {
  const doc = await io.read(path.join(bakedDir, BACKDROP_BAKE))
  const tris = []
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh()
    if (!mesh) continue
    const m = new Matrix4().fromArray(node.getWorldMatrix())
    mesh.listPrimitives().forEach((prim, pi) => {
      const pos = readAll(prim.getAttribute('POSITION'))
      const uv = readAll(prim.getAttribute('TEXCOORD_1'))
      const idx = Array.from(prim.getIndices().getArray())
      // UV islands = triangles connected through shared vertices (lightmap seams split vertices)
      const parent = pos.map((_, i) => i)
      const find = (i) => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i] } return i }
      for (let t = 0; t < idx.length; t += 3) { parent[find(idx[t + 1])] = find(idx[t]); parent[find(idx[t + 2])] = find(idx[t]) }
      for (let t = 0; t < idx.length; t += 3) {
        const p = [0, 1, 2].map((k) => new Vector3(...pos[idx[t + k]]).applyMatrix4(m))
        const u = [0, 1, 2].map((k) => new Vector2(...uv[idx[t + k]]))
        const n = new Vector3().subVectors(p[1], p[0]).cross(new Vector3().subVectors(p[2], p[0])).normalize()
        tris.push({ p, u, n, tri: new Triangle(p[0], p[1], p[2]), name: node.getName(), island: `${node.getName()}:${pi}:${find(idx[t])}` })
      }
    })
  }
  const nearest = (candidates, p, n) => {
    let best = null
    let bestD = Infinity
    const cp = new Vector3()
    for (const T of candidates) {
      if (T.n.dot(n) < 0.9) continue
      T.tri.closestPointToPoint(p, cp)
      const d = cp.distanceTo(p)
      if (d < bestD) { bestD = d; best = T }
    }
    return [best, bestD]
  }
  const out = {}
  for (const [name, [bakedName, geometry, position, rotation]] of Object.entries(BACKDROP)) {
    const own = tris.filter((T) => T.name === bakedName)
    if (!own.length) fail(`backdrop ${name}: baked node ${bakedName} not found`)
    const world = new Matrix4().compose(new Vector3(...position), new Quaternion().setFromEuler(new Euler(...rotation)), new Vector3(1, 1, 1))
    const nm = new Matrix3().getNormalMatrix(world)
    const pos = geometry.attributes.position
    const nor = geometry.attributes.normal
    const index = geometry.index.array
    const uv1 = new Array(pos.count * 2).fill(null)
    const wp = (i) => new Vector3().fromBufferAttribute(pos, i).applyMatrix4(world)
    for (let t = 0; t < index.length; t += 3) {
      const corners = [index[t], index[t + 1], index[t + 2]]
      const n = new Vector3().fromBufferAttribute(nor, corners[0]).applyMatrix3(nm).normalize()
      const centroid = corners.map(wp).reduce((acc, v) => acc.add(v), new Vector3()).divideScalar(3)
      const [seed, seedD] = nearest(own, centroid, n)
      if (!seed || seedD > 1e-3) fail(`backdrop ${name}: triangle ${t / 3} centroid is ${seedD} m from the baked surface`)
      const island = own.filter((T) => T.island === seed.island)
      for (const i of corners) {
        const p = wp(i)
        const [best, bestD] = nearest(island, p, n)
        if (!best || bestD > 1e-3) fail(`backdrop ${name}: vertex ${i} is ${bestD} m from baked island ${seed.island}`)
        const bary = new Vector3()
        Triangle.getBarycoord(p, best.p[0], best.p[1], best.p[2], bary)
        const u = +(best.u[0].x * bary.x + best.u[1].x * bary.y + best.u[2].x * bary.z).toFixed(6)
        const v = +(best.u[0].y * bary.x + best.u[1].y * bary.y + best.u[2].y * bary.z).toFixed(6)
        if (uv1[i * 2] !== null && (Math.abs(uv1[i * 2] - u) > 1e-5 || Math.abs(uv1[i * 2 + 1] - v) > 1e-5)) fail(`backdrop ${name}: vertex ${i} resolves to two different lightmap islands`)
        uv1[i * 2] = u
        uv1[i * 2 + 1] = v
      }
    }
    if (uv1.includes(null)) fail(`backdrop ${name}: unreferenced vertex`)
    out[name] = uv1
  }
  return out
}

// --- stale-output guard -----------------------------------------------------------
const exists = (file) => access(file).then(() => true, () => false)

/** Absolute paths of every input this script reads. */
function inputFiles() {
  return [
    ...PAIRS.flatMap(([srcFile, bakedFile]) => [path.join(sourceDir, srcFile), path.join(bakedDir, bakedFile)]),
    path.join(bakedDir, BACKDROP_BAKE),
    path.join(sourceDir, PLANT),
    PLANT_LIGHT,
  ]
}

async function writeManifest() {
  const inputs = {}
  for (const file of inputFiles()) inputs[relativeToRoot(file)] = await sha256File(file)
  const manifest = { generatedBy: 'scripts/assets/apply_lightmap_uv1.mjs', outputs: [...PAIRS.map(([srcFile]) => srcFile), PLANT], inputs }
  await writeFile(UV1_MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`)
}

/**
 * Throws unless artifacts/models_uv1 was built from the current inputs: every source
 * model in assets/source/models must match the hash recorded by the last successful
 * run. The bake GLBs are checked too when they are still on disk (bake/ is a local,
 * disposable intermediate).
 */
export async function verifyUv1Manifest() {
  const rerun = 'Run "npm run lightmap:uv1" (and "npm run bake:lightmap" first if the source geometry changed).'
  if (!(await exists(UV1_MANIFEST))) {
    throw new Error(`${relativeToRoot(UV1_MANIFEST)} is missing: artifacts/models_uv1 is incomplete or predates the manifest. ${rerun}`)
  }
  const { inputs = {} } = JSON.parse(await readFile(UV1_MANIFEST, 'utf8'))
  const stale = []
  for (const file of inputFiles()) {
    const key = relativeToRoot(file)
    const isBake = file.startsWith(bakedDir) || file === PLANT_LIGHT
    if (!(await exists(file))) {
      if (isBake) continue
      stale.push(`${key} (missing)`)
    } else if (inputs[key] !== await sha256File(file)) {
      stale.push(`${key} (${inputs[key] ? 'changed' : 'not in manifest'})`)
    }
  }
  if (stale.length) {
    throw new Error(`artifacts/models_uv1 is stale: these inputs changed since the last "npm run lightmap:uv1":\n  ${stale.join('\n  ')}\n${rerun}`)
  }
}

async function main() {
  await MeshoptDecoder.ready
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
  await mkdir(UV1_DIR, { recursive: true })
  // Invalidate the previous run first: the manifest is only rewritten once every output succeeded.
  await rm(UV1_MANIFEST, { force: true })
  try {
    for (const [srcFile, bakedFile] of PAIRS) {
      const { doc, report } = await transplantModel(io, srcFile, bakedFile)
      // Drop the replaced (now orphaned) accessors. keepAttributes: the lightmap UV is not
      // referenced by any glTF texture, so the default prune would strip TEXCOORD_1/2.
      await doc.transform(prune({ keepAttributes: true }))
      await io.write(path.join(UV1_DIR, srcFile), doc)
      console.log(`${srcFile} <- ${bakedFile}\n${report.join('\n')}`)
    }
    const plant = await addPlantLight(io)
    await io.write(path.join(UV1_DIR, PLANT), plant.doc)
    console.log(`${PLANT} <- plant_light.json\n${plant.report.join('\n')}`)
    const uv = await backdropUv1(io)
    await mkdir(path.dirname(BACKDROP_UV_JSON), { recursive: true })
    await writeFile(BACKDROP_UV_JSON, JSON.stringify({ generatedBy: 'scripts/assets/apply_lightmap_uv1.mjs', ...uv }) + '\n')
    console.log(`backdrop UV1 -> ${relativeToRoot(BACKDROP_UV_JSON)}`)
    await writeManifest()
    console.log(`input manifest -> ${relativeToRoot(UV1_MANIFEST)}`)
  } catch (error) {
    if (error instanceof Mismatch) {
      throw new Error(`LIGHTMAP UV MISMATCH: ${error.message}\nRe-run scripts/blender/bake_lightmap.py (npm run bake:lightmap) against the current assets/source/models sources.`)
    }
    throw error
  }
}

runMain(import.meta.url, main)
