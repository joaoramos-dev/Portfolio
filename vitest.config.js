import { defineConfig } from 'vitest/config'

// Unit tests cover the pure modules (math, parsers, command registry, i18n, asset manifest),
// so they run in plain Node: no DOM emulation needed.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/unit/**/*.test.js'],
    coverage: {
      provider: 'v8',
      include: ['src/lib/**', 'src/terminal/commands.js', 'src/i18n/**', 'src/config/**'],
      reporter: ['text', 'html'],
    },
  },
})
