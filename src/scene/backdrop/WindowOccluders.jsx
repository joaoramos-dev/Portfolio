import { createWindowOccluders } from './window.js'

const OCCLUDERS = createWindowOccluders()

/**
 * The window wall and blind slats (window.js): invisible, they only cast the key light's
 * shadow, so the street light reaches the room as thin stripes on the far left of the wall.
 */
export default function WindowOccluders() {
  return (
    <group>
      {OCCLUDERS.map(({ position, size }, index) => (
        <mesh key={index} position={position} castShadow>
          <boxGeometry args={size} />
          <meshBasicMaterial colorWrite={false} depthWrite={false} />
        </mesh>
      ))}
    </group>
  )
}
