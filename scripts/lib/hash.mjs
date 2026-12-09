// Content hashing shared by the asset scripts (revision manifest, stale-output guard).
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'

/** Hex SHA-256 of a file's bytes. */
export async function sha256File(filePath) {
  return createHash('sha256')
    .update(await readFile(filePath))
    .digest('hex')
}
