// Geometry helpers for the CRT monitor. Pure: safe to unit-test in Node.

/**
 * Rotates a world-space [x, y, z] point around a vertical axis through [pivotX, pivotZ].
 * The CRT asset is authored facing +X and turned by `yaw` on the desk.
 */
export function rotateAroundY([x, y, z], [pivotX, pivotZ], yaw) {
  const offsetX = x - pivotX
  const offsetZ = z - pivotZ
  const cosine = Math.cos(yaw)
  const sine = Math.sin(yaw)
  return [pivotX + offsetX * cosine + offsetZ * sine, y, pivotZ - offsetX * sine + offsetZ * cosine]
}

/** Maps a texture UV on the screen mesh to canvas pixels (origin at the top-left). */
export function screenUvToPixel(uv, { width, height }) {
  return { x: uv.x * width, y: (1 - uv.y) * height }
}

const clamp01 = (value) => Math.min(1, Math.max(0, value))

/**
 * Remaps a monitor-mesh UV inside `bounds` ({ minU, maxU, minV, maxV }, the screen area of
 * the monitor texture atlas) to a 0..1 screen UV with V pointing down the canvas.
 */
export function remapScreenUv(u, v, { minU, maxU, minV, maxV }) {
  return [clamp01((u - minU) / (maxU - minU)), clamp01((maxV - v) / (maxV - minV))]
}
