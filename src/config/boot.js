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

// Both curves are the voltage the bulb gets, not its light: the filament (lib/math/filament.js)
// smooths them. Neither dips more than three times in any second (WCAG 2.3.1, three flashes).

/** Supply (0..1) during the 'lamp-flicker' step, as [seconds since the step started, value held]. */
export const BOOT_LAMP_SUPPLY = [
  [0, 0],
  [0.14, 0.85],
  [0.24, 0],
  [0.6, 1],
  [0.72, 0.15],
  [0.84, 0.9],
  [1.02, 0],
  [1.26, 1],
  [1.42, 0.6],
  [1.52, 1],
]

/** The worn contact once the lamp is on: random bursts of 1 to `maxDips` dips. Ranges in seconds. */
export const LAMP_FAULT = {
  firstCalm: [3, 6],
  calm: [7, 18],
  maxDips: 3,
  gap: [0.12, 0.45],
  dip: [0.05, 0.12],
  supply: [0.35, 0.75],
  openChance: 0.2,
  open: [0.07, 0.2],
}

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
