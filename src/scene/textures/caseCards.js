import { CanvasTexture, SRGBColorSpace } from 'three'

// Paper "case file" cards pinned on the mural, painted on canvases. `kind` matches the
// material names in mural_case_props.glb; `copy` is t('caseCards') (src/i18n).

/** Maps a mural material name (…_Header_Content, …_Evidence_01_Content, …) to a card kind. */
export function getCaseCardKind(materialName) {
  if (materialName.includes('Header')) return 'header'
  if (materialName.includes('Evidence_01')) return 'evidence-01'
  if (materialName.includes('Evidence_02')) return 'evidence-02'
  return 'evidence-03'
}

const PAPER_COLOR = { header: '#8c8062', 'evidence-01': '#8a7652', 'evidence-02': '#8b826e', 'evidence-03': '#8a7652' }
const INK = '#30261d'
const ACCENT_INK = '#824136'
const SUBTITLE_FONT = 'italic bold 22px Georgia, serif'

/** Deterministic pseudo-random generator (LCG) so the paper grain is identical on every load. */
function createRandom(seed) {
  let state = seed
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0
    return state / 0x100000000
  }
}

function createPainter(ctx) {
  return {
    lines(lines, x, startY, lineHeight, font = '20px monospace', color = INK) {
      ctx.fillStyle = color
      ctx.font = font
      lines.forEach((line, index) => ctx.fillText(line, x, startY + index * lineHeight))
    },
    /** A coloured box with a bold label and a detail line (one step of a flow diagram). */
    node(x, y, width, [title, detail], accent = false) {
      ctx.fillStyle = accent ? '#9b4335' : '#645341'
      ctx.fillRect(x, y, width, 132)
      ctx.fillStyle = '#eadfca'
      ctx.font = 'bold 18px monospace'
      ctx.fillText(title, x + 12, y + 40)
      ctx.font = '16px monospace'
      ctx.fillText(detail, x + 12, y + 78)
    },
    arrow(x1, y, x2) {
      ctx.strokeStyle = '#9b4032'
      ctx.lineWidth = 5
      ctx.beginPath()
      ctx.moveTo(x1, y)
      ctx.lineTo(x2, y)
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(x2 - 11, y - 9)
      ctx.lineTo(x2, y)
      ctx.lineTo(x2 - 11, y + 9)
      ctx.stroke()
    },
    rule(y) {
      ctx.strokeStyle = 'rgba(70,52,36,.42)'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.moveTo(30, y)
      ctx.lineTo(570, y)
      ctx.stroke()
    },
  }
}

function paintHeader(ctx, copy) {
  ctx.font = 'bold 28px monospace'
  ctx.fillText(copy.byline, 38, 54)
  ctx.beginPath()
  ctx.moveTo(38, 68)
  ctx.lineTo(1160, 68)
  ctx.stroke()
  ctx.font = 'bold 44px monospace'
  ctx.fillText(copy.title, 38, 110)
  // Rubber stamp, slightly rotated.
  ctx.save()
  ctx.translate(1010, 108)
  ctx.rotate(-0.04)
  ctx.strokeStyle = '#7f352a'
  ctx.lineWidth = 5
  ctx.strokeRect(-160, -27, 320, 54)
  ctx.fillStyle = '#7f352a'
  ctx.textAlign = 'center'
  ctx.font = 'bold 17px monospace'
  ctx.fillText(copy.stamp, 0, 6)
  ctx.restore()
}

function paintSecureApps(paint, copy) {
  paint.lines([copy.subtitle], 30, 170, 28, SUBTITLE_FONT)
  paint.node(30, 238, 154, copy.flow[0])
  paint.node(223, 238, 154, copy.flow[1], true)
  paint.node(416, 238, 154, copy.flow[2])
  paint.arrow(187, 304, 216)
  paint.arrow(380, 304, 409)
  paint.lines([copy.stack], 42, 444, 28, 'bold 19px monospace', '#7d3b30')
  paint.rule(486)
  paint.lines(copy.testing, 42, 536, 42, 'bold 20px monospace')
  paint.lines([copy.note], 42, 644, 30, '18px monospace')
  paint.rule(710)
  paint.lines(copy.footer, 42, 766, 38, 'bold 18px monospace', ACCENT_INK)
}

function paintDataMigration(ctx, paint, copy) {
  paint.lines([copy.subtitle], 30, 170, 28, SUBTITLE_FONT)
  ctx.fillStyle = '#9b4335'
  ctx.font = 'bold 44px monospace'
  ctx.fillText(copy.metric, 34, 274)
  ctx.fillStyle = '#4b3a2b'
  ctx.font = 'bold 27px monospace'
  ctx.fillText(copy.metricDetail, 34, 324)
  paint.lines([copy.context], 34, 366, 25, '16px monospace')
  paint.rule(405)
  paint.node(30, 448, 116, copy.flow[0])
  paint.node(174, 448, 116, copy.flow[1], true)
  paint.node(318, 448, 116, copy.flow[2])
  paint.node(462, 448, 108, copy.flow[3], true)
  paint.arrow(148, 514, 168)
  paint.arrow(292, 514, 312)
  paint.arrow(436, 514, 456)
  paint.lines(copy.stack, 42, 640, 32, 'bold 18px monospace')
  paint.rule(738)
  paint.lines(copy.footer, 42, 788, 38, 'bold 18px monospace', ACCENT_INK)
}

function paintAiCloud(paint, copy) {
  paint.lines([copy.subtitle], 30, 170, 28, SUBTITLE_FONT)
  paint.node(30, 238, 154, copy.flow[0])
  paint.node(223, 238, 154, copy.flow[1], true)
  paint.node(416, 238, 154, copy.flow[2])
  paint.arrow(187, 304, 216)
  paint.arrow(380, 304, 409)
  paint.lines(copy.pipeline, 42, 444, 32, 'bold 18px monospace')
  paint.rule(510)
  paint.lines(copy.infrastructure, 42, 540, 38, 'bold 18px monospace')
  paint.rule(650)
  paint.lines(copy.footer, 42, 706, 38, 'bold 18px monospace', ACCENT_INK)
}

const EVIDENCE_COPY_KEY = { 'evidence-01': 'secureApps', 'evidence-02': 'dataMigration', 'evidence-03': 'aiCloud' }

/** Paints one card ('header' | 'evidence-01..03') and returns it as a texture for the glTF UVs. */
export function createCaseCardTexture(kind, copy) {
  const isHeader = kind === 'header'
  const canvas = document.createElement('canvas')
  canvas.width = isHeader ? 1200 : 600
  canvas.height = isHeader ? 240 : 1152
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = PAPER_COLOR[kind]
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  // Paper grain.
  const random = createRandom(kind.length * 5231)
  for (let i = 0; i < (isHeader ? 1000 : 1500); i += 1) {
    ctx.fillStyle = random() > 0.5 ? 'rgba(45,34,23,.06)' : 'rgba(255,245,215,.06)'
    ctx.fillRect(random() * canvas.width, random() * canvas.height, 1 + random() * 2, 1)
  }
  ctx.fillStyle = '#241c14'
  ctx.strokeStyle = 'rgba(45,34,23,.66)'
  if (isHeader) {
    paintHeader(ctx, copy.header)
  } else {
    const cardCopy = copy[EVIDENCE_COPY_KEY[kind]]
    ctx.font = 'bold 32px monospace'
    ctx.fillText(cardCopy.title, 30, 88)
    ctx.beginPath()
    ctx.moveTo(30, 119)
    ctx.lineTo(570, 119)
    ctx.stroke()
    const paint = createPainter(ctx)
    if (kind === 'evidence-01') paintSecureApps(paint, cardCopy)
    else if (kind === 'evidence-02') paintDataMigration(ctx, paint, cardCopy)
    else paintAiCloud(paint, cardCopy)
  }
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.flipY = false
  texture.anisotropy = 8
  return texture
}
