import { useT } from '../context/LanguageContext.jsx'

const HEX_COLOR = /^#[0-9a-f]{6}$/i

// «Dónde verlo» (C-17): plataformas de streaming de la ficha. El back ya filtra, pero aquí también
// se exige https y un color hexadecimal válido antes de pintar nada que venga de fuera.
export default function WhereToWatch({ streaming }) {
  const t = useT()
  const sites = (Array.isArray(streaming) ? streaming : []).filter(
    (s) => s && typeof s.site === 'string' && s.site && typeof s.url === 'string' && s.url.startsWith('https://'),
  )

  return (
    <>
      <h2>{t('detail.whereToWatch')}</h2>
      {sites.length > 0 ? (
        <>
          <p className="anime-mal-meta">{t('detail.watchOn')}</p>
          <ul className="stream-list">
            {sites.map((s) => (
              <li key={s.site}>
                <a
                  className="stream-pill"
                  href={s.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={t('detail.watchOnSite', { site: s.site })}
                >
                  <span
                    className="stream-dot"
                    aria-hidden="true"
                    style={typeof s.color === 'string' && HEX_COLOR.test(s.color) ? { backgroundColor: s.color } : undefined}
                  />
                  <span>{s.site}</span>
                  <span className="stream-arrow" aria-hidden="true">↗</span>
                </a>
              </li>
            ))}
          </ul>
          <p className="anime-mal-meta">{t('detail.availabilityNote')}</p>
        </>
      ) : (
        <p className="anime-mal-meta">{t('detail.noStreaming')}</p>
      )}
    </>
  )
}
