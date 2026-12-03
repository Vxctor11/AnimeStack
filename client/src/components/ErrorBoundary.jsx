import { Component } from 'react'

// Si algo falla al dibujar, muestra un aviso en vez de dejar la pantalla en blanco.
// `fallback` sustituye el aviso a página completa; al cambiar `resetKey` vuelve a intentarlo.
export default class ErrorBoundary extends Component {
  state = { failed: false, resetKey: this.props.resetKey }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  // Se compara al dibujar (y no tras dibujar) para que un fallo en la ruta nueva no se borre.
  static getDerivedStateFromProps({ resetKey }, state) {
    return resetKey === state.resetKey ? null : { failed: false, resetKey }
  }

  render() {
    if (!this.state.failed) return this.props.children
    if (this.props.fallback) return this.props.fallback
    return (
      <main className="container">
        <div className="feedback feedback-error" role="alert">
          <p>Algo salió mal al mostrar la página.</p>
          <button type="button" className="btn btn-secondary" onClick={() => window.location.reload()}>
            Recargar
          </button>
        </div>
      </main>
    )
  }
}
