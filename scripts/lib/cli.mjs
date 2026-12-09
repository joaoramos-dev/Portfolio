// Command-line entry helper shared by the build scripts.
import { isMain } from './paths.mjs'

/**
 * Runs main() when the module with this import.meta.url is the script Node was
 * started with. A thrown error is printed (message only for expected failures,
 * the stack otherwise) and sets a non-zero exit code instead of crashing with an
 * unhandled rejection.
 */
export function runMain(metaUrl, main) {
  if (!isMain(metaUrl)) return
  Promise.resolve()
    .then(main)
    .catch((error) => {
      const verbose = process.env.DEBUG || !(error instanceof Error) || error.name !== 'Error'
      console.error(`\nError: ${error instanceof Error ? (verbose ? error.stack : error.message) : error}`)
      process.exitCode = 1
    })
}
