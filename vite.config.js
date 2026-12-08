import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  base: process.env.VITE_BASE_PATH || '/',
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        // Keep the large, rarely-changing 3D libraries in their own cached chunk.
        manualChunks: (id) => {
          if (!id.includes('node_modules')) return undefined
          if (/[\\/]node_modules[\\/](three|three-stdlib|postprocessing|@react-three|maath|troika-|camera-controls|meshline|stats-gl|detect-gpu)/.test(id)) return 'three'
          if (/[\\/]node_modules[\\/](react|react-dom|scheduler|gsap)[\\/]/.test(id)) return 'vendor'
          return undefined
        },
      },
    },
  },
})
