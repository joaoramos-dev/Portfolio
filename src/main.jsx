import React from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
// Self-hosted web fonts (latin subset; covers pt-BR and English), only the weights in use:
// DM Sans 400/500 (UI), DM Mono 400 (labels + terminal canvas), Playfair Display 600 (name).
import '@fontsource/dm-sans/latin-400.css'
import '@fontsource/dm-sans/latin-500.css'
import '@fontsource/dm-mono/latin-400.css'
import '@fontsource/playfair-display/latin-600.css'
import './styles/base.css'
import './styles/scene.css'
import './styles/focus-panel.css'
import './styles/loading-overlay.css'
import './styles/scene-controls.css'
import './styles/static-fallback.css'

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
