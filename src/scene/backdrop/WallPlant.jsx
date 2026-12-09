import { useEffect, useMemo } from 'react'
import { BufferGeometry, CatmullRomCurve3, DoubleSide, Shape, ShapeGeometry, TubeGeometry, Vector3 } from 'three'
import { WALL_PLANT } from '../../config/scene.js'

function createLeafGeometry() {
  const shape = new Shape()
  shape.moveTo(0, 0)
  shape.quadraticCurveTo(0.42, 0.18, 0.34, 0.61)
  shape.quadraticCurveTo(0.21, 0.9, 0, 1)
  shape.quadraticCurveTo(-0.28, 0.72, -0.34, 0.43)
  shape.quadraticCurveTo(-0.35, 0.14, 0, 0)
  return new ShapeGeometry(shape, 8)
}

function createLeafVeinGeometry() {
  return new BufferGeometry().setFromPoints([
    new Vector3(0, 0.02, 0.004),
    new Vector3(0.015, 0.28, 0.004),
    new Vector3(0, 0.55, 0.004),
    new Vector3(0, 0.94, 0.004),
  ])
}

/** A climbing plant hanging down the wall: one stem and unit-sized leaves scaled per leaf. */
export default function WallPlant() {
  const stemGeometry = useMemo(
    () => new TubeGeometry(new CatmullRomCurve3(WALL_PLANT.stem.map((point) => new Vector3(...point))), 20, 0.006, 5, false),
    [],
  )
  const leafGeometry = useMemo(() => createLeafGeometry(), [])
  const leafVeinGeometry = useMemo(() => createLeafVeinGeometry(), [])
  useEffect(
    () => () => {
      stemGeometry.dispose()
      leafGeometry.dispose()
      leafVeinGeometry.dispose()
    },
    [stemGeometry, leafGeometry, leafVeinGeometry],
  )

  return (
    <>
      <mesh geometry={stemGeometry} castShadow receiveShadow>
        <meshStandardMaterial color="#292719" roughness={0.9} />
      </mesh>
      {WALL_PLANT.leaves.map((leaf, index) => (
        <group
          key={index}
          position={[WALL_PLANT.leafX, leaf.y, leaf.z]}
          rotation={[0, Math.PI / 2, leaf.angle]}
          scale={[leaf.size[0], leaf.size[1], 1]}
        >
          <mesh geometry={leafGeometry} castShadow receiveShadow>
            <meshStandardMaterial color={leaf.color} emissive="#46502a" emissiveIntensity={0.11} roughness={0.86} side={DoubleSide} />
          </mesh>
          <line geometry={leafVeinGeometry}>
            <lineBasicMaterial color="#9a9760" transparent opacity={0.42} />
          </line>
        </group>
      ))}
    </>
  )
}
