import { useMemo } from 'react'
import Hotspot from '../interaction/Hotspot.jsx'
import MonitorScreen from '../../terminal/MonitorScreen.jsx'
import { useCrtModel } from './useCrtModel.js'
import { useHoverHighlight } from './useHoverHighlight.js'
import { useLampModel } from './useLampModel.js'
import { useMuralPropsModel, useMuralStepDim } from './useMuralPropsModel.js'
import { usePropsLightmap } from './usePropsLightmap.js'
import { useRoomModel } from './useRoomModel.js'
import { useShaderWarmup } from './useShaderWarmup.js'

// Start the downloads as soon as this module is evaluated instead of waiting for React to
// mount. The room model is excluded: it needs the KTX2 loader to be initialized by the
// renderer first (scene/renderer.js), and its bytes are already preloaded by index.html.
useCrtModel.preload()
useMuralPropsModel.preload()
useLampModel.preload()

/** Meshes of each focusable object: highlighted on hover and hit-tested by its hotspot. */
function getFocusTargets(room, crt) {
  const meshesOf = (root) => {
    const meshes = []
    root?.traverse((node) => {
      if (node.isMesh) meshes.push(node)
    })
    return meshes
  }
  return {
    computer: ['Monitor', 'Computer'].flatMap((name) => meshesOf(crt.getObjectByName(name))),
    mural: meshesOf(room.getObjectByName('PinBoard')),
    photo: meshesOf(room.getObjectByName('PhotoFrame_10x15')),
  }
}

/** Every glTF model of the room, the CRT terminal and the focus hotspots. */
export default function AssetModel({ onLoaded }) {
  const room = useRoomModel()
  const { crt, screenGeometry } = useCrtModel(room)
  const mural = useMuralPropsModel()
  useMuralStepDim(mural)
  const lamp = useLampModel(room)
  const models = useMemo(() => [room, crt, lamp, mural], [room, crt, lamp, mural])
  usePropsLightmap(models)
  useShaderWarmup(models, onLoaded)
  const focusTargets = useMemo(() => getFocusTargets(room, crt), [room, crt])
  useHoverHighlight(focusTargets)

  return (
    <>
      <primitive object={room} />
      <primitive object={crt} />
      <MonitorScreen geometry={screenGeometry} />
      <primitive object={lamp} />
      <primitive object={mural} />
      {Object.entries(focusTargets).map(([focus, targets]) => (
        <Hotspot key={focus} focus={focus} targets={targets} />
      ))}
    </>
  )
}
