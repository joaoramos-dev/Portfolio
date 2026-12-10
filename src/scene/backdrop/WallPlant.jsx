import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { CatmullRomCurve3, Color, DoubleSide, Object3D, Quaternion, Shape, ShapeGeometry, TubeGeometry, Vector3 } from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { createIvyLayout } from './ivy.js'

/**
 * Unit ivy leaf (1 m long, tip at +Y, face towards +Z): a pointed ovate blade folded along
 * the midrib and curled back at the tip, so it catches light like a real leaf.
 */
function createLeafGeometry() {
  const shape = new Shape()
  shape.moveTo(0, 0)
  shape.bezierCurveTo(0.34, 0.06, 0.46, 0.42, 0.3, 0.68)
  shape.bezierCurveTo(0.2, 0.84, 0.08, 0.94, 0, 1)
  shape.bezierCurveTo(-0.08, 0.94, -0.2, 0.84, -0.3, 0.68)
  shape.bezierCurveTo(-0.46, 0.42, -0.34, 0.06, 0, 0)
  const geometry = new ShapeGeometry(shape, 6)
  const position = geometry.attributes.position
  for (let index = 0; index < position.count; index += 1) {
    const x = position.getX(index)
    const y = position.getY(index)
    position.setZ(index, Math.abs(x) * 0.32 - y * y * 0.12)
  }
  geometry.computeVertexNormals()
  return geometry
}

function createStemGeometry(vines) {
  const tubes = vines.map(
    (points) => new TubeGeometry(new CatmullRomCurve3(points.map((point) => new Vector3(...point))), points.length * 2, 0.0028, 4, false),
  )
  const merged = mergeGeometries(tubes)
  tubes.forEach((tube) => tube.dispose())
  return merged
}

const UP_TO_WALL = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI / 2)
const Z_AXIS = new Vector3(0, 0, 1)
const X_AXIS = new Vector3(1, 0, 0)

/** Ivy hanging from the ceiling in the top-right corner: merged stems plus one instanced leaf mesh. */
export default function WallPlant() {
  const layout = useMemo(() => createIvyLayout(), [])
  const leafGeometry = useMemo(() => createLeafGeometry(), [])
  const stemGeometry = useMemo(() => createStemGeometry(layout.vines), [layout])
  const leavesRef = useRef(null)

  useEffect(
    () => () => {
      leafGeometry.dispose()
      stemGeometry.dispose()
    },
    [leafGeometry, stemGeometry],
  )

  useLayoutEffect(() => {
    const mesh = leavesRef.current
    const dummy = new Object3D()
    const inPlane = new Quaternion()
    const outward = new Quaternion()
    const color = new Color()
    layout.leaves.forEach((leaf, index) => {
      inPlane.setFromAxisAngle(Z_AXIS, leaf.angle)
      outward.setFromAxisAngle(X_AXIS, -leaf.tilt)
      dummy.position.set(...leaf.position)
      dummy.quaternion.copy(UP_TO_WALL).multiply(inPlane).multiply(outward)
      dummy.scale.setScalar(leaf.size)
      dummy.updateMatrix()
      mesh.setMatrixAt(index, dummy.matrix)
      mesh.setColorAt(index, color.set(leaf.color))
    })
    mesh.instanceMatrix.needsUpdate = true
    mesh.instanceColor.needsUpdate = true
    mesh.computeBoundingSphere()
  }, [layout])

  return (
    <>
      <mesh geometry={stemGeometry} castShadow receiveShadow>
        <meshStandardMaterial color="#2a2619" roughness={0.9} />
      </mesh>
      <instancedMesh ref={leavesRef} args={[leafGeometry, undefined, layout.leaves.length]} castShadow receiveShadow>
        <meshStandardMaterial roughness={0.5} side={DoubleSide} emissive="#2b3a1a" emissiveIntensity={0.45} />
      </instancedMesh>
    </>
  )
}
