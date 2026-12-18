import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import { ROOM_POWER_BY_STEP, isRoomLit } from '../config/boot.js'
import { CAMERA_CLIP, CAMERA_FOV, CAMERA_VIEWS } from '../config/scene.js'
import { useAdaptiveDpr } from '../hooks/useAdaptiveDpr.js'
import { useBootSequence } from '../hooks/useBootSequence.js'
import { useCompactMural } from '../hooks/useCompactMural.js'
import { useFocusController } from '../hooks/useFocusController.js'
import { useIntruder } from '../hooks/useIntruder.js'
import { useMuralSteps } from '../hooks/useMuralSteps.js'
import MURAL from '../data/mural.json'
import { useReducedMotion } from '../hooks/useReducedMotion.js'
import { useScenePartsLoaded } from '../hooks/useScenePartsLoaded.js'
import { useT } from '../i18n/index.js'
import { retainKTX2Loader } from '../lib/ktx2/sharedLoader.js'
import { muralStops } from '../lib/muralViews.js'
import { watchContextLoss } from '../lib/webgl.js'
import FocusPanel from '../ui/FocusPanel.jsx'
import LiteModeNotice from '../ui/LiteModeNotice.jsx'
import LoadingOverlay from '../ui/LoadingOverlay.jsx'
import SceneNav from '../ui/SceneNav.jsx'
import ScreenReaderSummary from '../ui/ScreenReaderSummary.jsx'
import { initRenderer } from './renderer.js'
import { SceneContext } from './SceneContext.js'
import SceneContents from './SceneContents.jsx'

const SCENE_PARTS = ['model', 'wall', 'floor']
const CAMERA = { position: CAMERA_VIEWS.overview.position, fov: CAMERA_FOV, ...CAMERA_CLIP }
// antialias is off because the EffectComposer renders through its own multisampled buffer.
const GL_OPTIONS = { antialias: false, alpha: false, powerPreference: 'high-performance', stencil: false }

/**
 * The interactive portfolio: the 3D desk scene plus its HTML overlays (loading indicator,
 * focus panel, bottom HUD, screen-reader summary).
 * Calls onContextLost if the browser does not restore a lost WebGL context.
 * lite: WebGL is rendered in software (hardware acceleration off); the scene drops shadows,
 * post-processing and smoke, renders at LITE_DPR and shows a dismissible notice.
 */
export default function Experience({ onContextLost, lite = false }) {
  const t = useT()
  // Lite mode behaves like reduced motion: camera cuts, an instant boot and on-demand
  // rendering, since every software-rendered frame is expensive.
  const reducedMotion = useReducedMotion() || lite
  const { focus, changeFocus, hovered, hover, cameraMoving } = useFocusController(reducedMotion)
  const compactMural = useCompactMural()
  const muralStopList = useMemo(() => muralStops(MURAL.papers, compactMural), [compactMural])
  const { muralStep, goToMuralStep, muralMoving } = useMuralSteps({ focus, cameraMoving, count: muralStopList.length, reducedMotion })
  // The paper on screen (-1 = whole board) and, for a wide paper on a phone, which half.
  const muralStop = muralStep >= 0 ? muralStopList[muralStep] : null
  const muralPaper = muralStop ? muralStop.paper : -1
  const muralPart = muralStop ? muralStop.part : null
  const { ready: partsLoaded, loaded } = useScenePartsLoaded(SCENE_PARTS)
  // Set by SceneWarmup: everything is loaded, compiled and already drawn behind the curtain.
  const [sceneReady, setSceneReady] = useState(false)
  const handleSceneReady = useCallback(() => setSceneReady(true), [])
  const { bootStep, clockStart } = useBootSequence({ sceneReady, reducedMotion })
  const { intruderPhase, intruderClock, provokeIntruder } = useIntruder({ focus, changeFocus, reducedMotion })
  const quality = useAdaptiveDpr(lite)
  const terminalPointer = useRef(false)
  // Backdrop textures must not start decoding before the renderer has initialized the KTX2
  // loader (initRenderer); the models wait for the first commit.
  const [ktx2Ready, setKtx2Ready] = useState(false)
  const [modelsEnabled, setModelsEnabled] = useState(false)
  // Deliberately one commit late: the models must not start loading in the first render.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setModelsEnabled(true), [])

  // Keep the shared KTX2 decoder alive while the scene is mounted.
  useEffect(() => retainKTX2Loader(), [])

  // three.js tries to restore a lost WebGL context; if the browser does not give it back
  // (GPU reset, too many contexts), hand over to the static fallback.
  const stopWatchingContext = useRef(null)
  const onContextLostRef = useRef(onContextLost)
  useLayoutEffect(() => {
    onContextLostRef.current = onContextLost
  }, [onContextLost])
  useEffect(() => () => stopWatchingContext.current?.(), [])
  const handleCreated = useCallback(({ gl, invalidate }) => {
    initRenderer(gl)
    setKtx2Ready(true)
    stopWatchingContext.current?.()
    stopWatchingContext.current = watchContextLoss(gl.domElement, {
      onLost: () => console.warn('[Experience] WebGL context lost; waiting for the browser to restore it.'),
      onRestored: () => invalidate(),
      onGiveUp: () => onContextLostRef.current?.(),
    })
  }, [])

  const scene = useMemo(
    () => ({
      focus,
      changeFocus,
      hovered,
      hover,
      interactionsEnabled: isRoomLit(bootStep) && !cameraMoving && focus === 'overview',
      cameraMoving,
      sceneReady,
      bootStep,
      bootClockStart: clockStart,
      roomPower: ROOM_POWER_BY_STEP[bootStep],
      reducedMotion,
      lowQuality: quality.lowQuality,
      lite,
      terminalPointer,
      muralStep,
      muralPaper,
      muralPart,
      goToMuralStep,
      muralMoving,
      intruderPhase,
      intruderClock,
      provokeIntruder,
    }),
    [
      focus,
      changeFocus,
      hovered,
      hover,
      cameraMoving,
      sceneReady,
      bootStep,
      clockStart,
      reducedMotion,
      quality.lowQuality,
      lite,
      muralStep,
      muralPaper,
      muralPart,
      goToMuralStep,
      muralMoving,
      intruderPhase,
      intruderClock,
      provokeIntruder,
    ],
  )

  return (
    <SceneContext.Provider value={scene}>
      <div className={`desk-scene boot-${bootStep}`}>
        <SceneNav />
        <div className="scene-renderer" role="region" aria-label={t('scene.label')}>
          <Canvas
            frameloop={reducedMotion ? 'demand' : 'always'}
            shadows={lite ? false : 'percentage'}
            dpr={quality.dpr}
            camera={CAMERA}
            gl={GL_OPTIONS}
            onCreated={handleCreated}
          >
            <SceneContents
              ktx2Ready={ktx2Ready}
              modelsEnabled={modelsEnabled}
              loaded={loaded}
              partsLoaded={partsLoaded}
              onReady={handleSceneReady}
              quality={quality}
            />
          </Canvas>
        </div>
        <LoadingOverlay done={sceneReady} />
        <FocusPanel />
        {lite && <LiteModeNotice />}
        <ScreenReaderSummary />
      </div>
    </SceneContext.Provider>
  )
}
