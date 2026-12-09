// The power-on sequence that plays once the scene has loaded: breaker click, lamp flicker,
// CRT boot, then the interactive room. Pure data: safe to import in Node.

/**
 * Steps in order, with their start time in ms after the scene is ready.
 * `restartClock` resets the clock that the lamp boot flicker samples (useBootSequence).
 */
export const BOOT_TIMELINE = [
  { step: 'breaker', at: 0, restartClock: true },
  { step: 'lamp-flicker', at: 850, restartClock: true },
  { step: 'lamp-on', at: 2550 },
  { step: 'crt-flicker', at: 3050 },
  { step: 'crt-post', at: 3550 },
  { step: 'crt-grub', at: 4350 },
  { step: 'crt-kernel', at: 5100 },
  { step: 'crt-services', at: 6500 },
  { step: 'ready', at: 8800 },
]

/** Step before the sequence starts (scene still loading). */
export const INITIAL_BOOT_STEP = 'off'

/** Multiplier for the baked room light and the realtime key light at each step. */
export const ROOM_POWER_BY_STEP = {
  off: 0.012,
  breaker: 0.02,
  'lamp-flicker': 0.12,
  'lamp-on': 0.35,
  'crt-flicker': 0.78,
  'crt-post': 0.78,
  'crt-grub': 0.78,
  'crt-kernel': 0.78,
  'crt-services': 0.78,
  ready: 1,
}

export const isCrtBootStep = (step) => step.startsWith('crt-')
/** The desk lamp has no power until the breaker sequence hands over to the flicker. */
export const isLampOff = (step) => step === 'off' || step === 'breaker'
/** The CRT draws nothing (not even its frame) until its own boot starts. */
export const isMonitorOff = (step) => ['off', 'breaker', 'lamp-flicker', 'lamp-on'].includes(step)
/** Smoke only starts rising once the room has power. */
export const isSmokeActive = (step) => !isLampOff(step)

// --- Desk lamp ----------------------------------------------------------------------------

/** Lamp intensity (0..1) during the 'lamp-flicker' step, seconds since the step started. */
export const BOOT_LAMP_KEYS = [
  [0, 0],
  [0.12, 0],
  [0.3, 0.85],
  [0.42, 0.05],
  [0.56, 0.65],
  [0.7, 0.1],
  [0.86, 0.95],
  [1, 0],
  [1.13, 0.78],
  [1.27, 0.06],
  [1.42, 1],
  [1.55, 0.82],
  [1.68, 1],
]

/** Idle flicker loop (0..1): short dips roughly every ten seconds. */
export const LAMP_CYCLE_SECONDS = 40
export const LAMP_FLICKER_KEYS = [
  [0, 0.1],
  [0.12, 1],
  [0.18, 0.18],
  [0.23, 0.9],
  [0.27, 0.05],
  [0.4, 1],
  [0.47, 0.56],
  [0.54, 0.95],
  [0.7, 0.93],
  [10.25, 0.9],
  [10.32, 0.08],
  [10.44, 1],
  [10.51, 0.5],
  [10.61, 0.95],
  [20.3, 0.95],
  [20.38, 0.05],
  [20.5, 1],
  [20.58, 0.28],
  [20.7, 0.94],
  [30.4, 0.95],
  [30.47, 0.06],
  [30.59, 0.9],
  [30.67, 0.35],
  [30.8, 0.95],
  [39.5, 0.95],
  [39.56, 0.04],
  [39.68, 0.9],
  [39.77, 0.25],
  [39.86, 0.95],
  [39.94, 0.1],
  [LAMP_CYCLE_SECONDS, 0.1],
]
/** Idle flicker is damped (base + depth * flicker) so the lamp-lit area dips without strobing. */
export const LAMP_IDLE_FLICKER = { base: 0.75, depth: 0.25 }

// --- CRT boot screen ----------------------------------------------------------------------

/** Lines scrolled on the CRT during the crt-* steps, one every CRT_BOOT_LINE_INTERVAL_MS. */
export const CRT_BOOT_LINES = [
  'PhoenixBIOS 4.0 Release 6.0',
  'Copyright 1985-2003 Phoenix',
  'CPU: Intel Pentium III 800MHz',
  'Memory Test: 65536K OK',
  'Detecting IDE drives...',
  'Primary Master: QUANTUM FIREBALL',
  'GRUB loading stage 1.5',
  "Booting 'Slackware Linux'",
  'Loading Linux 2.6.18.8...',
  'Uncompressing Linux... OK',
  'Memory: 255MB available',
  'Mounting root filesystem...',
  'INIT: version 2.86 booting',
  'Starting udev: [ OK ]',
  'Mounting local filesystems: [ OK ]',
  'Starting network services: [ OK ]',
  'Starting login manager: [ OK ]',
  'Welcome to Slackware Linux',
]
export const CRT_BOOT_LINE_INTERVAL_MS = 300

/** Header line shown above the scrolling boot log for each crt-* step. */
export const CRT_BOOT_HEADERS = {
  'crt-flicker': 'PhoenixBIOS 4.0 Release 6.0',
  'crt-post': 'PhoenixBIOS 4.0 Release 6.0',
  'crt-grub': 'GNU GRUB version 0.97',
  'crt-kernel': 'Linux 2.6.18.8',
  'crt-services': 'INIT: system startup',
}
