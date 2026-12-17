// The opening that plays once the scene has loaded: the room at night, the desk lamp catching,
// the CRT boot, then the interactive room. Pure data: safe to import in Node.

/**
 * Steps in order, with their start time in ms after the scene is ready.
 * `restartClock` resets the clock that the lamp boot flicker samples (useBootSequence);
 * `sound` starts the startup sound, whose CRT thump lands on 'crt-flicker' 2.95 s later.
 */
export const BOOT_TIMELINE = [
  { step: 'night', at: 0 },
  { step: 'lamp-flicker', at: 1500, restartClock: true, sound: true },
  { step: 'lamp-on', at: 3200 },
  { step: 'crt-flicker', at: 4400 },
  { step: 'crt-post', at: 4900 },
  { step: 'crt-grub', at: 5700 },
  { step: 'crt-kernel', at: 6300 },
  { step: 'crt-services', at: 7500 },
  { step: 'ready', at: 9200 },
]

/** Step before the sequence starts (scene still loading). */
export const INITIAL_BOOT_STEP = 'off'

/**
 * Baked room light (and reflections) each step settles at. LightmapDriver eases towards it, so
 * the room brightens without steps.
 */
export const ROOM_POWER_BY_STEP = {
  off: 0.1,
  night: 0.1,
  'lamp-flicker': 0.3,
  'lamp-on': 0.85,
  'crt-flicker': 1,
  'crt-post': 1,
  'crt-grub': 1,
  'crt-kernel': 1,
  'crt-services': 1,
  ready: 1,
}
/** Time constant (seconds) of the room light's approach to ROOM_POWER_BY_STEP. */
export const ROOM_POWER_EASE_SECONDS = 0.7

/** Share of the street light (the key light) already there in the dark; the rest rises with the room. */
export const NIGHT_STREET_LIGHT = 0.35

export const isCrtBootStep = (step) => step.startsWith('crt-')
/** The desk lamp has no power while the room is dark. */
export const isLampOff = (step) => step === 'off' || step === 'night'
/** The lamp is steadily on: the HUD, the hotspots and the smoke appear. */
export const isRoomLit = (step) => !isLampOff(step) && step !== 'lamp-flicker'
/** The CRT shows its dead glass until its own boot starts. */
export const isMonitorOff = (step) => !isRoomLit(step) || step === 'lamp-on'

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
export const CRT_BOOT_LINE_INTERVAL_MS = 240
/** Time constant (seconds) of the tube warming up: the picture fades in over the dead glass. */
export const CRT_WARMUP_SECONDS = 0.45

/** Header line shown above the scrolling boot log for each crt-* step. */
export const CRT_BOOT_HEADERS = {
  'crt-flicker': 'PhoenixBIOS 4.0 Release 6.0',
  'crt-post': 'PhoenixBIOS 4.0 Release 6.0',
  'crt-grub': 'GNU GRUB version 0.97',
  'crt-kernel': 'Linux 2.6.18.8',
  'crt-services': 'INIT: system startup',
}
