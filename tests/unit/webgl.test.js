import { describe, expect, it } from 'vitest'
import { classifyWebGL } from '../../src/lib/webgl.js'

describe('classifyWebGL', () => {
  it('reports no WebGL when no context can be created', () => {
    expect(classifyWebGL({ context: false, hardwareContext: false })).toBe('none')
  })

  it('reports software rendering when the browser refuses a context without performance caveats', () => {
    expect(classifyWebGL({ context: true, hardwareContext: false, renderer: 'ANGLE (AMD Radeon RX 6600)' })).toBe('software')
  })

  it('reports software rendering for known software rasterizers', () => {
    for (const renderer of [
      'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device), SwiftShader driver)',
      'llvmpipe (LLVM 15.0.7, 256 bits)',
      'Microsoft Basic Render Driver',
    ]) {
      expect(classifyWebGL({ context: true, hardwareContext: true, renderer })).toBe('software')
    }
  })

  it('reports hardware rendering for a GPU renderer', () => {
    expect(
      classifyWebGL({ context: true, hardwareContext: true, renderer: 'ANGLE (AMD, AMD Radeon RX 6600 Direct3D11 vs_5_0 ps_5_0, D3D11)' }),
    ).toBe('hardware')
  })
})
