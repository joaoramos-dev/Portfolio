import { useWallPlantModel } from '../models/useWallPlantModel.js'

/** Golden pothos on a wall shelf, trailing down the top-right corner above the computer. */
export default function WallPlant() {
  return <primitive object={useWallPlantModel()} dispose={null} />
}
