import { createContext, useContext } from 'react'

/**
 * State shared by the scene graph and the HTML overlays (created in Experience.jsx):
 * {
 *   focus, changeFocus, hovered, hover,   camera focus and overview hover (useFocusController)
 *   interactionsEnabled, cameraMoving,    hotspots accept clicks (scene ready, camera idle, overview); focus tween running
 *   sceneReady, bootStep, bootClockStart, power-on sequence (useBootSequence)
 *   roomPower,                            light multiplier for the current boot step
 *   reducedMotion, lowQuality,            motion preference and adaptive-quality flag
 *   lite,                                 WebGL rendered in software: no shadows, smoke, post-fx
 *   terminalPointer,                      ref: pointer is over the CRT screen (suppresses other hovers)
 *   muralStep, goToMuralStep, muralMoving mural scroll-through: -1 = whole board, else paper index (useMuralSteps)
 * }
 */
export const SceneContext = createContext(null)

export function useScene() {
  const scene = useContext(SceneContext)
  if (!scene) throw new Error('useScene() must be used inside <SceneContext.Provider>')
  return scene
}
