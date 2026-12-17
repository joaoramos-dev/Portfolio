import { Environment, Lightformer } from '@react-three/drei'
import { BACKGROUND_COLOR, ENVIRONMENT_INTENSITY, FOG, KEY_LIGHT, LITE_KEY_INTENSITY } from '../config/scene.js'
import { useScene } from './SceneContext.js'

/**
 * Background, fog, the realtime key light and a dim studio environment for reflections.
 * Ambient, fill/rim lights, the CRT/desk point lights and the lamp spot are baked into the
 * lightmaps (see LightmapDriver). The key light stays realtime: it gives the metal frames
 * their highlights and casts the window/blind shadow; only its bounce light is baked.
 * LightmapDriver dims it and the reflections while the room is dark.
 * In lite mode there are no shadow maps, so the window cannot mask the key light: it drops
 * to a dim unshadowed fill (LITE_KEY_INTENSITY).
 */
export default function SceneLighting() {
  const { lite } = useScene()
  const { shadow } = KEY_LIGHT
  return (
    <>
      <color attach="background" args={[BACKGROUND_COLOR]} />
      <fog attach="fog" args={[FOG.color, FOG.near, FOG.far]} />
      <directionalLight
        name={KEY_LIGHT.name}
        position={KEY_LIGHT.position}
        intensity={lite ? LITE_KEY_INTENSITY : KEY_LIGHT.intensity}
        color={KEY_LIGHT.color}
        castShadow={!lite}
        shadow-mapSize-width={shadow.mapSize}
        shadow-mapSize-height={shadow.mapSize}
        shadow-camera-near={shadow.camera.near}
        shadow-camera-far={shadow.camera.far}
        shadow-camera-left={shadow.camera.left}
        shadow-camera-right={shadow.camera.right}
        shadow-camera-top={shadow.camera.top}
        shadow-camera-bottom={shadow.camera.bottom}
        shadow-bias={shadow.bias}
        shadow-radius={shadow.radius}
      />
      <Environment resolution={128} background={false} environmentIntensity={ENVIRONMENT_INTENSITY}>
        <Lightformer form="rect" intensity={0.8} color="#ffddb3" position={[-2, 3, 2]} scale={[4, 4, 1]} />
        <Lightformer form="rect" intensity={0.06} color="#c1ad89" position={[3, 2, -1]} scale={[3, 3, 1]} />
      </Environment>
    </>
  )
}
