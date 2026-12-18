import { createContext, useContext } from 'react'

/**
 * State shared by the scene graph and the HTML overlays (created in Experience.jsx):
 * {
 *   focus, changeFocus, hovered, hover,   camera focus and overview hover (useFocusController)
 *   interactionsEnabled, cameraMoving,    hotspots accept clicks (lamp on, camera idle, overview); focus tween running
 *   sceneReady, bootStep, bootClockStart, power-on sequence (useBootSequence)
 *   roomPower,                            room light the current boot step settles at
 *   reducedMotion, lowQuality,            motion preference and adaptive-quality flag
 *   lite,                                 WebGL rendered in software: no shadows, smoke, post-fx
 *   terminalPointer,                      ref: pointer is over the CRT screen (suppresses other hovers)
 *   muralStep, goToMuralStep, muralMoving mural scroll-through: -1 = whole board, else stop index (useMuralSteps)
 *   muralPaper, muralPart                 the stop's paper index (-1 = board) and half (0, 1 or null; muralStops)
 *   intruderPhase, intruderClock, provokeIntruder   easter egg behind the poster (useIntruder); phase null = off
 * }
 */
export const SceneContext = createContext(null)

export function useScene() {
  const scene = useContext(SceneContext)
  if (!scene) throw new Error('useScene() must be used inside <SceneContext.Provider>')
  return scene
}
