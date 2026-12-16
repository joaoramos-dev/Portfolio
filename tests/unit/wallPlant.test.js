import { readFile } from 'node:fs/promises'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { getBounds } from '@gltf-transform/functions'
import { MeshoptDecoder } from 'meshoptimizer'
import { MeshStandardMaterial, ShaderLib, Vector3 } from 'three'
import { beforeAll, describe, expect, it } from 'vitest'
import { MODEL_PATHS } from '../../src/config/assetManifest.js'
import { BACKDROP_WALL } from '../../src/config/scene.js'
import { registerVertexLight, setLampLightmapFactor, setRoomLightmapPower, unregisterVertexLight } from '../../src/lib/lightmap/registry.js'

describe('shipped wall plant', () => {
  let root
  beforeAll(async () => {
    await MeshoptDecoder.ready
    const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
    root = (await io.readBinary(new Uint8Array(await readFile(`public/${MODEL_PATHS.wallPlant}`)))).getRoot()
  })

  it('is two meshes, each with its baked light per vertex', () => {
    const meshes = root.listMeshes()
    expect(meshes.map((mesh) => mesh.getName()).sort()).toEqual(['WallPlantLeaves', 'WallPlantParts'])
    for (const mesh of meshes) {
      const [primitive] = mesh.listPrimitives()
      for (const name of ['_LIGHT_ROOM', '_LIGHT_LAMP']) {
        expect(primitive.getAttribute(name).getCount()).toBe(primitive.getAttribute('POSITION').getCount())
      }
      expect(mesh.getExtras().lightScale.room).toBeGreaterThan(0)
      expect(mesh.getExtras().lightScale.lamp).toBeGreaterThan(0)
    }
  })

  it('hangs in front of the wall, under the ceiling and above the desk', () => {
    const { min, max } = getBounds(root.listScenes()[0])
    expect(min[0]).toBeGreaterThanOrEqual(BACKDROP_WALL.position[0] - 1e-3)
    expect(max[1]).toBeLessThan(BACKDROP_WALL.position[1] + BACKDROP_WALL.size[1] / 2)
    expect(min[1]).toBeGreaterThan(1.15)
  })
})

describe('registerVertexLight', () => {
  const compile = (material) => {
    const { vertexShader, fragmentShader } = ShaderLib.standard
    const shader = { uniforms: {}, vertexShader, fragmentShader }
    material.onBeforeCompile(shader)
    return shader
  }

  it('adds the baked light to the standard material shader', () => {
    const material = new MeshStandardMaterial()
    registerVertexLight(material, { scale: { room: 2, lamp: 3 }, direction: new Vector3(0, 1, 0) })
    const { vertexShader, fragmentShader } = compile(material)
    expect(vertexShader).toContain('attribute vec4 _light_room;')
    expect(vertexShader).toContain('vBakedIrradiance = ')
    expect(fragmentShader).toContain('varying vec3 vBakedIrradiance;')
    expect(fragmentShader).toContain('irradiance += vBakedIrradiance')
    unregisterVertexLight(material)
  })

  it('follows the room power and the lamp, also when registered later', () => {
    setRoomLightmapPower(0.5)
    setLampLightmapFactor(0)
    const material = new MeshStandardMaterial()
    registerVertexLight(material, { scale: { room: 2, lamp: 3 }, direction: new Vector3(0, 1, 0) })
    const { uniforms } = compile(material)
    expect(uniforms.roomVertexLight.value).toBe(1)
    expect(uniforms.lampVertexLight.value.toArray()).toEqual([0, 0, 0])
    setRoomLightmapPower(1)
    setLampLightmapFactor(1)
    expect(uniforms.roomVertexLight.value).toBe(2)
    expect(uniforms.lampVertexLight.value.toArray()).toEqual([3, 3, 3])
    unregisterVertexLight(material)
    setLampLightmapFactor(0.5)
    expect(uniforms.lampVertexLight.value.toArray()).toEqual([3, 3, 3])
    setLampLightmapFactor(1)
  })
})
