// KTX-Software helpers shared by the texture scripts: tool lookup, a temp-dir helper
// and the size/VRAM formatting used in their logs.
//
// Tools are resolved in this order:
//   1. an explicit path in the environment (TOKTX_PATH for toktx, KTX_PATH for ktx),
//   2. the executable on PATH,
//   3. the default Windows install (C:\Program Files\KTX-Software\bin).
import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

const KTX_VERSION = '4.4.2'
const WINDOWS_BIN = 'C:\\Program Files\\KTX-Software\\bin'
const cache = new Map()

function findOnPath(command) {
  const extensions = process.platform === 'win32' ? ['.exe', '.cmd', ''] : ['']
  for (const directory of (process.env.PATH || '').split(path.delimiter)) {
    if (!directory) continue
    for (const extension of extensions) {
      const candidate = path.join(directory, command + extension)
      if (existsSync(candidate)) return candidate
    }
  }
  return null
}

function resolveTool(command, envVar) {
  if (cache.has(command)) return cache.get(command)
  const fromEnv = process.env[envVar]
  if (fromEnv && !existsSync(fromEnv)) {
    throw new Error(`${envVar} points to ${fromEnv}, which does not exist.`)
  }
  const windowsDefault = path.join(WINDOWS_BIN, `${command}.exe`)
  const resolved = fromEnv || findOnPath(command) || (process.platform === 'win32' && existsSync(windowsDefault) ? windowsDefault : null)
  if (!resolved) {
    throw new Error(`Could not find "${command}": install KTX-Software ${KTX_VERSION} or set ${envVar} to the ${command} executable.`)
  }
  cache.set(command, resolved)
  return resolved
}

/** Path of KTX-Software's toktx (env TOKTX_PATH, then PATH, then the Windows default). */
export const toktxPath = () => resolveTool('toktx', 'TOKTX_PATH')

/** Path of KTX-Software's ktx CLI (env KTX_PATH, then PATH, then the Windows default). */
export const ktxPath = () => resolveTool('ktx', 'KTX_PATH')

/** Runs toktx with the given arguments, streaming its output. */
export function runToktx(args) {
  execFileSync(toktxPath(), args, { stdio: 'inherit' })
}

/** Runs the ktx CLI with the given arguments, discarding its output. */
export function runKtx(args) {
  execFileSync(ktxPath(), args, { stdio: 'ignore' })
}

/** Calls fn(dir) with a fresh temporary directory and always removes it afterwards. */
export async function withTempDir(prefix, fn) {
  const directory = await mkdtemp(path.join(os.tmpdir(), prefix))
  try {
    return await fn(directory)
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
}

/** Formats a byte count as whole kilobytes. */
export const kb = (bytes) => `${(bytes / 1024).toFixed(0)} KB`

/** Formats a byte count as megabytes with the given number of decimals. */
export const mb = (bytes, digits = 1) => `${(bytes / 1024 / 1024).toFixed(digits)} MB`

/** GPU memory of a texture with a full mip chain (+1/3) at the given bytes per pixel. */
export const textureVram = (width, height, bytesPerPixel) => width * height * bytesPerPixel * (4 / 3)

/** Bytes per pixel after transcoding (UASTC -> BC7/ASTC 1 B/px; ETC1S -> BC1 0.5, or 1 with alpha). */
export const transcodedBytesPerPixel = (encode, hasAlpha) => (encode === 'uastc' || hasAlpha ? 1 : 0.5)
