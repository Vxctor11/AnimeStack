import { Link } from 'react-router'
import { EmptyState } from '../components/Feedback.jsx'
import { useT } from '../context/LanguageContext.jsx'

export default function NotFoundPage() {
  const t = useT()
  return (
    <section className="page">
      <EmptyState title={t('notFound.title')}>
        <Link to="/">{t('notFound.home')}</Link>
      </EmptyState>
    </section>
  )
}
