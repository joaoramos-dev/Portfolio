// Persisted on/off switch for the startup sound. Storage can be unavailable (private mode,
// blocked cookies), so every access degrades to the default instead of throwing.
const STORAGE_KEY = 'portfolio:sound'

export function readSoundEnabled(storage = globalThis.localStorage) {
  try {
    return storage?.getItem(STORAGE_KEY) !== 'off'
  } catch {
    return true
  }
}

export function writeSoundEnabled(enabled, storage = globalThis.localStorage) {
  try {
    storage?.setItem(STORAGE_KEY, enabled ? 'on' : 'off')
  } catch {
    // Not persisted; the choice still applies to this visit.
  }
}
