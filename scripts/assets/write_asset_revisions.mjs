#!/usr/bin/env node
// Writes the content revision of every runtime asset to src/data/assetRevisions.json.
//
// The app appends each revision to the asset URL (?v=<revision>), so a re-encoded
// model or texture is never served from a stale browser or CDN cache while
// unchanged assets keep their cache entries.
//
// Inputs:  public/models/web/*.glb, public/textures/**/*.ktx2
// Output:  src/data/assetRevisions.json: { "<path under public/>": "<sha256, first 10 hex>" },
//          keys sorted, LF line endings, trailing newline.
//
// Runs automatically after optimize:models, encode:lightmaps and encode:textures.
// Usage: npm run assets:revisions
import { readdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { runMain } from '../lib/cli.mjs'
import { sha256File } from '../lib/hash.mjs'
import { fromRoot, relativeToRoot } from '../lib/paths.mjs'

const PUBLIC_DIR = fromRoot('public')
const OUTPUT_FILE = fromRoot('src', 'data', 'assetRevisions.json')
const REVISION_LENGTH = 10

/** Asset folders under public/ and the file extension served from each. */
const SOURCES = [
  { dir: path.join(PUBLIC_DIR, 'models', 'web'), extension: '.glb', recursive: false },
  { dir: path.join(PUBLIC_DIR, 'textures'), extension: '.ktx2', recursive: true },
]

async function listFiles(dir, extension, recursive) {
  const entries = await readdir(dir, { withFileTypes: true, recursive })
  return entries
    .filter((entry) => entry.isFile() && entry.name.toLowerCase().endsWith(extension))
    .map((entry) => path.join(entry.parentPath ?? entry.path, entry.name))
}

/** Returns { "<path under public/>": revision } for every runtime asset, keys sorted. */
export async function computeAssetRevisions() {
  const files = (await Promise.all(SOURCES.map(({ dir, extension, recursive }) => listFiles(dir, extension, recursive)))).flat()
  if (files.length === 0) throw new Error('No runtime assets found under public/models/web or public/textures.')

  const entries = await Promise.all(files.map(async (file) => [
    path.relative(PUBLIC_DIR, file).split(path.sep).join('/'),
    (await sha256File(file)).slice(0, REVISION_LENGTH),
  ]))
  return Object.fromEntries(entries.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
}

/** Computes the revisions and writes src/data/assetRevisions.json. */
export async function writeAssetRevisions() {
  const revisions = await computeAssetRevisions()
  await writeFile(OUTPUT_FILE, `${JSON.stringify(revisions, null, 2)}\n`, 'utf8')
  console.log(`Wrote ${Object.keys(revisions).length} asset revisions to ${relativeToRoot(OUTPUT_FILE)}`)
  return revisions
}

runMain(import.meta.url, writeAssetRevisions)
