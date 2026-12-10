import { CanvasTexture, SRGBColorSpace } from 'three'

// Content of the mural papers, painted on canvases. One canvas per paper, mapped onto the
// front face of MuralPaper_<id> (material M_MuralPaper_<id>_Content, UV 0..1 with u to the
// viewer's right and v up; flipY = false). Layout and paper colour come from
// src/data/mural.json, text from t('mural.papers'). All drawing is in millimetres of paper.

/** Canvas resolution: enough for ~3 mm text when one paper fills the screen, capped at 1024 px. */
const PX_PER_MM = 4.2
const MAX_SIDE_PX = 1024

const INK = '#2a2119'
const MUTED = '#5b4b3b'
const ACCENT = '#8f3a2d'
const MONO = '"DM Mono", Consolas, monospace'
const SANS = '"DM Sans", Arial, sans-serif'
const SERIF = '"Playfair Display", Georgia, serif'

/** Fonts the painters use: loaded before the final paint so the canvas never keeps a fallback. */
export const MURAL_FONTS = [`400 16px ${MONO}`, `400 16px ${SANS}`, `500 16px ${SANS}`, `600 16px ${SERIF}`]

/** Deterministic pseudo-random generator (LCG): the paper grain is the same on every load. */
function createRandom(seed) {
  let state = seed >>> 0
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0
    return state / 0x100000000
  }
}

const seedOf = (text) => [...text].reduce((hash, char) => (hash * 31 + char.charCodeAt(0)) >>> 0, 7)

/** Splits `text` into lines no wider than `maxWidth` (mm) with the current font. */
export function wrapText(ctx, text, maxWidth) {
  const lines = []
  let line = ''
  for (const word of String(text).split(/\s+/)) {
    const candidate = line ? `${line} ${word}` : word
    if (line && ctx.measureText(candidate).width > maxWidth) {
      lines.push(line)
      line = word
    } else {
      line = candidate
    }
  }
  if (line) lines.push(line)
  return lines
}

function createPen(ctx) {
  const font = (size, family, weight = 400, style = '') => `${style} ${weight} ${size}px ${family}`.trim()
  return {
    text(value, x, y, { size = 3.4, family = SANS, weight = 400, style = '', color = INK, align = 'left', tracking = 0 } = {}) {
      ctx.font = font(size, family, weight, style)
      ctx.fillStyle = color
      ctx.textAlign = align
      ctx.letterSpacing = `${tracking}px`
      ctx.fillText(value, x, y)
      ctx.letterSpacing = '0px'
      ctx.textAlign = 'left'
    },
    /** Wrapped paragraph; returns the y below its last line. */
    paragraph(value, x, y, maxWidth, { size = 3.4, lineHeight = 1.35, ...options } = {}) {
      ctx.font = font(size, options.family ?? SANS, options.weight ?? 400, options.style ?? '')
      const lines = wrapText(ctx, value, maxWidth)
      lines.forEach((line, index) => this.text(line, x, y + index * size * lineHeight, { size, ...options }))
      return y + lines.length * size * lineHeight
    },
    rule(x1, y, x2, { color = 'rgba(42,33,25,.55)', width = 0.35, dash = [] } = {}) {
      ctx.strokeStyle = color
      ctx.lineWidth = width
      ctx.setLineDash(dash)
      ctx.beginPath()
      ctx.moveTo(x1, y)
      ctx.lineTo(x2, y)
      ctx.stroke()
      ctx.setLineDash([])
    },
    /** Rubber stamp: a rotated double-ruled box with capitals, slightly faded. */
    stamp(value, x, y, { size = 4.2, angle = -0.08, color = ACCENT } = {}) {
      ctx.save()
      ctx.translate(x, y)
      ctx.rotate(angle)
      ctx.globalAlpha = 0.82
      ctx.font = font(size, MONO, 400)
      ctx.letterSpacing = `${size * 0.12}px`
      const width = ctx.measureText(value).width + size * 2
      const height = size * 2.3
      ctx.strokeStyle = color
      ctx.lineWidth = 0.6
      ctx.strokeRect(-width / 2, -height / 2, width, height)
      ctx.lineWidth = 0.25
      ctx.strokeRect(-width / 2 + 0.9, -height / 2 + 0.9, width - 1.8, height - 1.8)
      ctx.fillStyle = color
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(value, 0, 0.2)
      ctx.restore()
    },
  }
}

/** Aged paper: base colour, soft blotches, fibre grain and darker edges. */
function paintPaper(ctx, width, height, color, random) {
  ctx.fillStyle = color
  ctx.fillRect(0, 0, width, height)
  for (let i = 0; i < 14; i += 1) {
    const x = random() * width
    const y = random() * height
    const radius = 8 + random() * 30
    const blotch = ctx.createRadialGradient(x, y, 0, x, y, radius)
    blotch.addColorStop(0, random() > 0.5 ? 'rgba(60,40,20,.07)' : 'rgba(255,240,210,.06)')
    blotch.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = blotch
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2)
  }
  for (let i = 0; i < width * height * 0.12; i += 1) {
    ctx.fillStyle = random() > 0.5 ? 'rgba(45,30,18,.07)' : 'rgba(255,248,225,.06)'
    ctx.fillRect(random() * width, random() * height, 0.2 + random() * 0.6, 0.15)
  }
  const edge = ctx.createRadialGradient(
    width / 2,
    height / 2,
    Math.min(width, height) * 0.35,
    width / 2,
    height / 2,
    Math.hypot(width, height) * 0.58,
  )
  edge.addColorStop(0, 'rgba(0,0,0,0)')
  edge.addColorStop(1, 'rgba(40,24,10,.22)')
  ctx.fillStyle = edge
  ctx.fillRect(0, 0, width, height)
}

// --- Painters, one per paper kind. (w, h): paper size in mm; options: { id, random }. -----

function paintFile(ctx, pen, w, h, copy) {
  pen.text(copy.kicker, 18, 29, { family: MONO, size: 4.2, color: MUTED, tracking: 0.6 })
  pen.stamp(copy.stamp, w - 50, 28, { size: 4.6, angle: -0.08 })
  pen.text(copy.title, 18, 47, { family: SERIF, weight: 600, size: 10.4 })
  pen.rule(18, 53, w - 18, { width: 0.6 })
  let y = 65
  for (const [label, value] of copy.fields) {
    pen.text(label, 18, y, { family: MONO, size: 3.6, color: ACCENT, tracking: 0.5 })
    y = pen.paragraph(value, 18, y + 7, w - 36, { size: 5.5, weight: 500 }) + 4.6
  }
}

/**
 * Dedo de Deus, the granite spire of the Serra dos Órgãos above Teresópolis, as an old B&W
 * print: the narrow "finger" rising past the knuckle peaks, with the chain falling away.
 */
function paintDedoDeDeus(ctx, x, y, size, random) {
  ctx.save()
  ctx.beginPath()
  ctx.rect(x, y, size, size)
  ctx.clip()
  ctx.translate(x, y)
  const s = size / 100
  const sky = ctx.createLinearGradient(0, 0, 0, size)
  sky.addColorStop(0, '#8e8e8a')
  sky.addColorStop(0.6, '#d0cfca')
  sky.addColorStop(1, '#e2e1dc')
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, size, size)
  const ridge = (points, color) => {
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.moveTo(0, size)
    for (const [px, py] of points) ctx.lineTo(px * s, py * s)
    ctx.lineTo(size, size)
    ctx.closePath()
    ctx.fill()
  }
  // Far ridge, hazy.
  ridge(
    [
      [0, 66],
      [9, 60],
      [17, 63],
      [27, 55],
      [36, 59],
      [47, 52],
      [58, 57],
      [70, 50],
      [82, 56],
      [92, 53],
      [100, 57],
    ],
    '#aaa9a4',
  )
  // The massif: rising ridge, knuckle peaks, the finger (tip leaning left) and the drop.
  ridge(
    [
      [0, 78],
      [6, 72],
      [11, 66],
      [15, 60],
      [18, 56],
      [21, 52],
      [24, 49],
      [27, 47],
      [30, 44],
      [33, 40],
      [36, 38],
      [38, 39.5],
      [40, 36],
      [43, 33],
      [46, 33.5],
      [48, 35],
      [50, 30],
      [52, 22],
      [53.5, 14],
      [55, 9],
      [56.5, 6.5],
      [58, 6.8],
      [59, 9],
      [59.6, 14],
      [60.2, 22],
      [61, 30],
      [62, 36],
      [64, 38],
      [66, 35],
      [68, 37],
      [71, 42],
      [75, 46],
      [80, 50],
      [86, 55],
      [92, 58],
      [100, 62],
    ],
    '#383836',
  )
  // Light on the left flank of the finger and the knuckles.
  ctx.fillStyle = 'rgba(255,255,255,.14)'
  for (const shape of [
    [
      [50, 30],
      [52, 22],
      [53.5, 14],
      [55, 9],
      [56.5, 6.5],
      [56.4, 18],
      [55.2, 32],
      [53.6, 40],
    ],
    [
      [40, 36],
      [43, 33],
      [44, 38],
      [42.5, 44],
      [40.5, 42],
    ],
  ]) {
    ctx.beginPath()
    shape.forEach(([px, py], index) => ctx[index ? 'lineTo' : 'moveTo'](px * s, py * s))
    ctx.closePath()
    ctx.fill()
  }
  // Forest in the foreground and a band of valley mist.
  ridge(
    [
      [0, 87],
      [10, 83],
      [21, 86],
      [33, 81],
      [47, 85],
      [60, 80],
      [74, 84],
      [88, 81],
      [100, 84],
    ],
    '#1b1b1a',
  )
  const mist = ctx.createLinearGradient(0, 66 * s, 0, 86 * s)
  mist.addColorStop(0, 'rgba(228,228,224,0)')
  mist.addColorStop(0.55, 'rgba(228,228,224,.4)')
  mist.addColorStop(1, 'rgba(228,228,224,0)')
  ctx.fillStyle = mist
  ctx.fillRect(0, 64 * s, size, 24 * s)
  // Film grain and vignette.
  for (let i = 0; i < size * size * 1.4; i += 1) {
    ctx.fillStyle = random() > 0.5 ? 'rgba(0,0,0,.09)' : 'rgba(255,255,255,.08)'
    ctx.fillRect(random() * size, random() * size, 0.25, 0.25)
  }
  const vignette = ctx.createRadialGradient(size / 2, size / 2, size * 0.3, size / 2, size / 2, size * 0.75)
  vignette.addColorStop(0, 'rgba(0,0,0,0)')
  vignette.addColorStop(1, 'rgba(0,0,0,.45)')
  ctx.fillStyle = vignette
  ctx.fillRect(0, 0, size, size)
  ctx.restore()
}

function paintPolaroid(ctx, pen, w, h, copy, { random }) {
  const margin = 6.5
  const photo = w - margin * 2
  paintDedoDeDeus(ctx, margin, margin, photo, random)
  ctx.strokeStyle = 'rgba(0,0,0,.25)'
  ctx.lineWidth = 0.3
  ctx.strokeRect(margin, margin, photo, photo)
  pen.text(copy.caption, w / 2, margin + photo + 13, {
    family: SERIF,
    weight: 600,
    style: 'italic',
    size: 4.9,
    color: '#33302b',
    align: 'center',
  })
}

function paintTimeline(ctx, pen, w, h, copy) {
  pen.text(copy.kicker, 30, 16, { family: MONO, size: 4, color: ACCENT, tracking: 0.6 })
  pen.text(copy.title, 30, 28, { family: SERIF, weight: 600, size: 7 })
  const lineY = 38
  const column = (w - 16) / copy.timeline.length
  pen.rule(8 + column / 2, lineY, w - 8 - column / 2, { color: ACCENT, width: 0.8 })
  copy.timeline.forEach(([label, text], index) => {
    const x = 8 + column * (index + 0.5)
    ctx.fillStyle = ACCENT
    ctx.beginPath()
    ctx.arc(x, lineY, 1.8, 0, Math.PI * 2)
    ctx.fill()
    pen.text(label, x, lineY + 9, { family: MONO, size: 3.8, color: INK, align: 'center', tracking: 0.4 })
    pen.paragraph(text, x, lineY + 15.5, column - 5, { size: 3.8, lineHeight: 1.3, color: '#3c3127', align: 'center' })
  })
}

function paintNotes(ctx, pen, w, h, copy) {
  pen.text(copy.kicker, w / 2, 21, { family: MONO, size: 4.2, color: ACCENT, align: 'center', tracking: 0.7 })
  pen.rule(12, 25, w - 12, { color: 'rgba(42,33,25,.45)' })
  copy.notes.forEach((note, index) => {
    const y = 34 + index * 9.6
    pen.text('✓', 14, y, { family: SANS, size: 4.4, color: ACCENT })
    pen.text(note, 21, y, { family: SERIF, weight: 600, style: 'italic', size: 5.6 })
  })
  pen.paragraph(copy.aside, w / 2, 34 + copy.notes.length * 9.6 + 3.5, w - 16, {
    family: SERIF,
    weight: 600,
    style: 'italic',
    size: 4.4,
    color: ACCENT,
    align: 'center',
  })
}

/** Filler newsprint: rows of grey "text" in narrow columns, as on a real clipping. */
function paintNewsprint(ctx, x, y, width, height, random) {
  const columns = 3
  const gap = 3
  const columnWidth = (width - gap * (columns - 1)) / columns
  ctx.fillStyle = 'rgba(42,33,25,.16)'
  for (let column = 0; column < columns; column += 1) {
    for (let row = y; row < y + height; row += 2.6) {
      const lineWidth = row + 2.6 >= y + height ? columnWidth * (0.3 + random() * 0.4) : columnWidth * (0.86 + random() * 0.14)
      ctx.fillRect(x + column * (columnWidth + gap), row, lineWidth, 0.9)
    }
  }
}

function paintClipping(ctx, pen, w, h, copy, { random }) {
  pen.text(copy.kicker, 12, 22, { family: MONO, size: 3.8, color: MUTED, tracking: 0.7 })
  pen.rule(12, 25.5, w - 12, { width: 0.7 })
  pen.text(copy.metric, 12, 44, { family: SERIF, weight: 600, size: 15, color: ACCENT })
  pen.text(copy.metricDetail, 12, 54, { size: 6.2, weight: 500 })
  pen.rule(12, 59, w - 12, { color: 'rgba(42,33,25,.4)' })
  let y = 67
  for (const line of copy.lines) y = pen.paragraph(line, 12, y, w - 24, { size: 4.3, lineHeight: 1.35 }) + 2.5
  const sourceY = h - 26
  paintNewsprint(ctx, 12, y + 1, w - 24, Math.max(0, sourceY - 9 - y), random)
  pen.rule(12, sourceY - 5.5, w - 12, { color: 'rgba(42,33,25,.4)' })
  // Source on two fixed lines (role, then company and dates), so the dates never split.
  copy.source.forEach((line, index) => pen.text(line, 12, sourceY + index * 4.6, { family: MONO, size: 3.3, color: MUTED }))
}

/** Small sketch at the foot of a dossier, one per competence area. */
function paintDossierSketch(ctx, pen, id, w, h) {
  const y = h - 13
  ctx.strokeStyle = MUTED
  ctx.fillStyle = MUTED
  ctx.lineWidth = 0.5
  if (id === 'backend') {
    const boxes = ['WEB', 'API', 'DB']
    boxes.forEach((label, index) => {
      const x = 12 + index * 44
      ctx.strokeStyle = MUTED
      ctx.strokeRect(x, y - 5, 26, 10)
      pen.text(label, x + 13, y + 1.4, { family: MONO, size: 3.4, color: MUTED, align: 'center' })
      if (index < boxes.length - 1) pen.rule(x + 27, y, x + 43, { color: ACCENT, width: 0.7 })
    })
  } else if (id === 'data') {
    const bars = [6, 11, 8, 15, 12, 18]
    bars.forEach((height, index) => ctx.fillRect(14 + index * 9, y + 4 - height, 5, height))
    pen.rule(12, y + 4.5, 70, { color: INK, width: 0.4 })
    ctx.strokeStyle = ACCENT
    ctx.beginPath()
    bars.forEach((height, index) => ctx[index ? 'lineTo' : 'moveTo'](16.5 + index * 9, y + 1 - height))
    ctx.stroke()
  } else if (id === 'ai') {
    const nodes = [
      [16, y],
      [32, y - 6],
      [32, y + 6],
      [48, y],
    ]
    ctx.strokeStyle = MUTED
    for (const [ax, ay] of nodes) {
      for (const [bx, by] of nodes) {
        if (bx <= ax) continue
        ctx.beginPath()
        ctx.moveTo(ax, ay)
        ctx.lineTo(bx, by)
        ctx.stroke()
      }
    }
    for (const [nx, ny] of nodes) {
      ctx.beginPath()
      ctx.arc(nx, ny, 2.2, 0, Math.PI * 2)
      ctx.fillStyle = nx === 48 ? ACCENT : MUTED
      ctx.fill()
    }
  }
}

function paintDossier(ctx, pen, w, h, copy, { id }) {
  pen.text(copy.kicker, 12, 24, { family: MONO, size: 3.7, color: MUTED, tracking: 0.7 })
  pen.text(copy.title, 12, 37, { family: SERIF, weight: 600, size: 9.4 })
  pen.rule(12, 42.5, w - 12, { width: 0.6 })
  let y = 53
  for (const [label, value] of copy.groups) {
    pen.text(label, 12, y, { family: MONO, size: 3.5, color: ACCENT, tracking: 0.5 })
    y = pen.paragraph(value, 12, y + 6.4, w - 24, { size: 4.9, weight: 500, lineHeight: 1.3 }) + 4.2
  }
  if (copy.note) pen.paragraph(copy.note, 12, h - 27, w - 24, { family: SERIF, weight: 600, style: 'italic', size: 4.4, color: ACCENT })
  if (copy.stamp) pen.stamp(copy.stamp, w / 2, h - 16, { size: 3.9, angle: -0.06 })
  else paintDossierSketch(ctx, pen, id, w, h)
}

function paintIndex(ctx, pen, w, h, copy) {
  // Ruled index card: blue-grey lines under each row and a red header line.
  pen.rule(0, 16, w, { color: 'rgba(143,58,45,.5)', width: 0.45 })
  for (let y = 36; y < h - 2; y += 12) pen.rule(0, y, w, { color: 'rgba(70,85,100,.3)', width: 0.3 })
  pen.text(copy.kicker, 10, 24, { family: MONO, size: 3.9, color: ACCENT, tracking: 0.7 })
  copy.groups.forEach(([label, value], index) => {
    const y = 34 + index * 12
    pen.text(label, 10, y, { family: MONO, size: 3.2, color: MUTED, tracking: 0.4 })
    pen.text(value, 37, y, { size: 4.4, weight: 500 })
  })
  pen.text(copy.footer, 10, h - 8, { family: SERIF, weight: 600, style: 'italic', size: 4.1, color: ACCENT })
}

const PAINTERS = {
  file: paintFile,
  polaroid: paintPolaroid,
  timeline: paintTimeline,
  notes: paintNotes,
  clipping: paintClipping,
  dossier: paintDossier,
  index: paintIndex,
}

/** Canvas size in px for a paper of `size` metres. */
export function canvasSizeFor([width, height]) {
  const scale = Math.min(PX_PER_MM, MAX_SIDE_PX / (Math.max(width, height) * 1000))
  return { width: Math.round(width * 1000 * scale), height: Math.round(height * 1000 * scale), scale }
}

/** Paints `paper` (an entry of mural.json) with `copy` (t('mural.papers')[paper.id]) onto `canvas`. */
export function paintMuralPaper(canvas, paper, copy) {
  const { width, height, scale } = canvasSizeFor(paper.size)
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  ctx.setTransform(scale, 0, 0, scale, 0, 0)
  ctx.textBaseline = 'alphabetic'
  const w = paper.size[0] * 1000
  const h = paper.size[1] * 1000
  const random = createRandom(seedOf(paper.id))
  paintPaper(ctx, w, h, paper.paper, random)
  const painter = PAINTERS[paper.kind]
  if (!painter) throw new Error(`Unknown mural paper kind "${paper.kind}" (${paper.id})`)
  painter(ctx, createPen(ctx), w, h, copy, { id: paper.id, random })
}

/**
 * Texture for one paper. It is painted right away and again once the web fonts are ready,
 * so the canvas never keeps a fallback font.
 */
export function createMuralPaperTexture(paper, copy) {
  const canvas = document.createElement('canvas')
  paintMuralPaper(canvas, paper, copy)
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.flipY = false
  texture.anisotropy = 8
  let disposed = false
  texture.addEventListener('dispose', () => {
    disposed = true
  })
  const fonts = globalThis.document?.fonts
  if (fonts) {
    Promise.all(MURAL_FONTS.map((font) => fonts.load(font)))
      .then(() => {
        if (disposed) return
        paintMuralPaper(canvas, paper, copy)
        texture.needsUpdate = true
      })
      .catch(() => {})
  }
  return texture
}
