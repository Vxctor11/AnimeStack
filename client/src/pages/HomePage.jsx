import { useAuth } from '../context/AuthContext.jsx'

// Portada provisional: en la Fase 2 se convierte en "Explorar" (temporada y top).
export default function HomePage() {
  const { user } = useAuth()
  return (
    <section className="page">
      <h1>¡Hola, {user.username}!</h1>
      <p>Tu sesión está iniciada. El catálogo y tus listas llegan en la siguiente fase.</p>
    </section>
  )
}
