import React from 'react'

/**
 * Generic error boundary. Works in both the DOM tree and the R3F scene graph (it renders
 * nothing of its own), so it can wrap individual 3D components as well as the whole app.
 *
 * - `fallback`: node rendered after an error (defaults to null).
 * - `onError(error)`: called once, e.g. to let the boot sequence continue without the part.
 * - `label`: used in the single console message for the failure.
 */
export default class ErrorBoundary extends React.Component {
  state = { error: null }

  static getDerivedStateFromError(error) {
    return { error }
  }

  componentDidCatch(error) {
    if (this.reported) return
    this.reported = true
    console.warn(`[${this.props.label || 'ErrorBoundary'}] rendering failed; showing fallback.`, error)
    this.props.onError?.(error)
  }

  render() {
    if (this.state.error) return this.props.fallback ?? null
    return this.props.children
  }
}
