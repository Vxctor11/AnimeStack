import { useT } from '../context/LanguageContext.jsx'

const LABELS = { airing: 'airing.current', finished: 'airing.finished', upcoming: 'airing.upcoming' }

// Estado de emisión (contrato C-6). Con null o un valor desconocido no se pinta nada.
export default function AiringBadge({ status }) {
  const t = useT()
  if (!Object.hasOwn(LABELS, status)) return null
  return <span className={`airing-badge airing-${status}`}>{t(LABELS[status])}</span>
}
