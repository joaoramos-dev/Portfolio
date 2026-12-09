import { BufferGeometry, Float32BufferAttribute, Vector3 } from 'three'
import { CRT_SCREEN } from '../../config/scene.js'
import { remapScreenUv } from '../../lib/math/crt.js'

/** Faces whose normal deviates more than this (cosine) from the glass normal are skipped. */
const MIN_FACING = 0.8

/**
 * Extracts the glass of the CRT's 'Monitor' mesh (the triangles whose UVs fall in the screen
 * area of the texture atlas) as a world-space overlay, nudged off the surface, with 0..1 UVs
 * for the terminal canvas. Returns null if the mesh or its attributes are missing.
 */
export function buildCrtScreenGeometry(crtModel) {
  const monitor = crtModel.getObjectByName('Monitor')
  if (!monitor?.isMesh) return null
  monitor.updateWorldMatrix(true, false)
  const { position: positions, uv: uvs } = monitor.geometry.attributes
  if (!positions || !uvs) return null

  const indices = monitor.geometry.index
  const vertexCount = indices ? indices.count : positions.count
  const outputPositions = []
  const outputUvs = []
  const point = new Vector3()
  // The CRT model is authored facing +X.
  const normal = new Vector3(1, 0, 0).transformDirection(monitor.matrixWorld)
  const { minU, maxU, minV, maxV } = CRT_SCREEN.uvBounds
  for (let offset = 0; offset + 2 < vertexCount; offset += 3) {
    const ids = [0, 1, 2].map((corner) => (indices ? indices.getX(offset + corner) : offset + corner))
    const centerU = ids.reduce((sum, id) => sum + uvs.getX(id), 0) / 3
    const centerV = ids.reduce((sum, id) => sum + uvs.getY(id), 0) / 3
    if (centerU < minU || centerU > maxU || centerV < minV || centerV > maxV) continue
    const triangle = ids.map((id) => {
      point.fromBufferAttribute(positions, id).applyMatrix4(monitor.matrixWorld)
      point.addScaledVector(normal, CRT_SCREEN.surfaceOffset)
      return point.clone()
    })
    const faceNormal = triangle[1].clone().sub(triangle[0]).cross(triangle[2].clone().sub(triangle[0])).normalize()
    if (faceNormal.dot(normal) < MIN_FACING) continue
    triangle.forEach((vertex, index) => {
      outputPositions.push(vertex.x, vertex.y, vertex.z)
      outputUvs.push(...remapScreenUv(uvs.getX(ids[index]), uvs.getY(ids[index]), CRT_SCREEN.uvBounds))
    })
  }
  if (!outputPositions.length) return null
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(outputPositions, 3))
  geometry.setAttribute('uv', new Float32BufferAttribute(outputUvs, 2))
  geometry.computeVertexNormals()
  geometry.computeBoundingSphere()
  return geometry
}
