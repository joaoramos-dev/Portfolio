import { Suspense } from 'react'
import { PerformanceMonitor } from '@react-three/drei'
import { SMOKE_EMITTERS } from '../config/scene.js'
import { isRoomLit } from '../config/boot.js'
import { isIntruderOutside } from '../config/intruder.js'
import ErrorBoundary from '../ui/ErrorBoundary.jsx'
import Floor from './backdrop/Floor.jsx'
import PassingTrain from './backdrop/PassingTrain.jsx'
import WindowIntruder from './backdrop/WindowIntruder.jsx'
import WindowOccluders from './backdrop/WindowOccluders.jsx'
import Wall from './backdrop/Wall.jsx'
import CameraDirector from './CameraDirector.jsx'
import DevPerformanceOverlay from './DevPerformanceOverlay.jsx'
import SmokePlume from './effects/SmokePlume.jsx'
import LightmapDriver from './LightmapDriver.jsx'
import AssetModel from './models/AssetModel.jsx'
import PostFx from './PostFx.jsx'
import { useScene } from './SceneContext.js'
import SceneLighting from './SceneLighting.jsx'
import SceneWarmup from './SceneWarmup.jsx'
import StaticShadowBake from './StaticShadowBake.jsx'

/**
 * Everything inside the <Canvas>. Each loaded part (wall, floor, models) sits behind its own
 * error boundary and reports to `loaded` whether it succeeded or failed, so one failed
 * request never blocks the boot sequence or takes down the rest of the scene.
 *
 * - ktx2Ready: the renderer has initialized the KTX2 loader (backdrop textures may decode).
 * - modelsEnabled: the model subtree may mount (set after the first commit).
 * - partsLoaded: every part has loaded or failed; the shadow bake and the warm-up run, and the
 *   warm-up calls onReady when the scene can be revealed.
 * - quality: useAdaptiveDpr() result. quality.lite skips the adaptive monitor, the shadow
 *   bake, the passing train, smoke and post-processing.
 */
export default function SceneContents({ ktx2Ready, modelsEnabled, loaded, partsLoaded, onReady, quality }) {
  const { sceneReady, bootStep, reducedMotion, intruderPhase } = useScene()
  return (
    <>
      {/* Only sample once the boot sequence has finished: loading and the boot FPS dip would
        otherwise force the pixel ratio down while the scene is still warming up. */}
      {bootStep === 'ready' && sceneReady && !quality.lite && (
        <PerformanceMonitor
          onDecline={quality.lowerQuality}
          onIncline={quality.raiseQuality}
          onFallback={quality.settleQuality}
          flipflops={4}
        />
      )}
      <SceneLighting />
      <LightmapDriver />
      {ktx2Ready && (
        <ErrorBoundary label="Wall" onError={loaded.wall}>
          <Suspense fallback={null}>
            <Wall onLoaded={loaded.wall} />
          </Suspense>
        </ErrorBoundary>
      )}
      <WindowOccluders />
      {bootStep === 'ready' && !reducedMotion && !quality.lite && <PassingTrain />}
      {isIntruderOutside(intruderPhase) && <WindowIntruder />}
      {ktx2Ready && (
        <ErrorBoundary label="Floor" onError={loaded.floor}>
          <Suspense fallback={null}>
            <Floor onLoaded={loaded.floor} />
          </Suspense>
        </ErrorBoundary>
      )}
      <CameraDirector />
      {/* Contact shadows under the props are part of the baked lightmap; the key light's
        shadow map is baked once everything has loaded. */}
      {partsLoaded && !quality.lite && <StaticShadowBake />}
      <ErrorBoundary label="AssetModel" onError={loaded.model}>
        <Suspense fallback={null}>{modelsEnabled && <AssetModel onLoaded={loaded.model} />}</Suspense>
      </ErrorBoundary>
      {!quality.lite &&
        SMOKE_EMITTERS.map(({ id, ...emitter }) => (
          <SmokePlume key={id} {...emitter} animate={!reducedMotion} active={isRoomLit(bootStep)} lowQuality={quality.lowQuality} />
        ))}
      {!quality.lite && <PostFx />}
      {partsLoaded && <SceneWarmup lite={quality.lite} onReady={onReady} />}
      {import.meta.env.DEV && <DevPerformanceOverlay />}
    </>
  )
}
