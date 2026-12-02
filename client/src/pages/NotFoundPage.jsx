import { Link } from 'react-router'
import { EmptyState } from '../components/Feedback.jsx'

export default function NotFoundPage() {
  return (
    <section className="page">
      <EmptyState title="Esta página no existe">
        <Link to="/">Volver al inicio</Link>
      </EmptyState>
    </section>
  )
}
