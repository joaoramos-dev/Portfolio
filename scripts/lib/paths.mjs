// Repository paths shared by the build scripts.
import path from 'node:path'
import { fileURLToPath } from 'node:url'

/** Absolute path of the repository root (the parent of scripts/). */
export const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')

/** Joins path segments onto the repository root. */
export const fromRoot = (...segments) => path.join(repoRoot, ...segments)

/** Repository-relative path with forward slashes, for log output. */
export const relativeToRoot = (absolutePath) => path.relative(repoRoot, absolutePath).split(path.sep).join('/')

/**
 * True when the module with this import.meta.url is the script Node was started with,
 * so a script can export helpers and still run its main() from the command line.
 */
export function isMain(metaUrl) {
  return Boolean(process.argv[1]) && path.resolve(process.argv[1]) === fileURLToPath(metaUrl)
}
