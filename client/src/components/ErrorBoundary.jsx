import { Component } from 'react'

// Si algo falla al dibujar, muestra un aviso en vez de dejar la pantalla en blanco.
export default class ErrorBoundary extends Component {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (!this.state.failed) return this.props.children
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
