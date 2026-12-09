#!/usr/bin/env node
// Runs scripts/blender/bake_lightmap.py in a headless Blender (5.2 or newer) and exits
// with Blender's exit code. Extra arguments are forwarded to the bake script.
//
// Inputs:  assets/source/models/*.glb
// Outputs: bake/models/*_lightmap.glb, bake/textures/*.png (git-ignored intermediates),
//          src/data/lightmap_info.json (versioned; not rewritten by --quick bakes)
//
// The Blender executable is BLENDER_PATH, or `blender` on PATH.
// Usage: npm run bake:lightmap [-- --quick | --samples 256 --device cpu]
import { spawn } from 'node:child_process'
import { fromRoot, repoRoot } from '../lib/paths.mjs'

const blender = process.env.BLENDER_PATH || 'blender'
const args = [
  '--background',
  '--factory-startup',
  '--python-exit-code', '1',
  '--python', fromRoot('scripts', 'blender', 'bake_lightmap.py'),
  '--',
  repoRoot,
  ...process.argv.slice(2),
]

const child = spawn(blender, args, { cwd: repoRoot, stdio: 'inherit' })
child.on('error', (error) => {
  const hint = error.code === 'ENOENT' ? ' Install Blender 5.2+ or set BLENDER_PATH to its executable.' : ''
  console.error(`Could not start "${blender}": ${error.message}.${hint}`)
  process.exitCode = 1
})
child.on('exit', (code, signal) => {
  if (signal) console.error(`Blender was terminated by ${signal}.`)
  process.exitCode = code ?? 1
})
