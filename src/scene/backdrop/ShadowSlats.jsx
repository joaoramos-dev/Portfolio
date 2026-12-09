const SLAT_COUNT = 9

/**
 * Invisible blind slats outside the window: they only cast the striped key-light shadow
 * across the wall and desk.
 */
export default function ShadowSlats() {
  return (
    <group>
      {Array.from({ length: SLAT_COUNT }, (_, index) => (
        <mesh key={index} position={[0.72, 2.65 - index * 0.16, 2.8]} castShadow>
          <boxGeometry args={[0.28, 0.024, 2.7]} />
          <meshBasicMaterial colorWrite={false} depthWrite={false} />
        </mesh>
      ))}
    </group>
  )
}
