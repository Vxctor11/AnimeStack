import { useT } from '../context/LanguageContext.jsx'

const HEX_COLOR = /^#[0-9a-f]{6}$/i

// Colores de marca que preferimos al que trae AniList (clave: nombre del sitio en minúsculas).
// Si el sitio no está aquí, se usa el color de AniList (y si no hay, gris).
const BRAND_COLORS = {
  'amazon prime video': '#00A8E1', // azul de Prime Video (AniList trae el naranja de Amazon)
  'prime video': '#00A8E1',
  crunchyroll: '#F47521',
  netflix: '#E50914',
  hulu: '#1CE783',
  'disney plus': '#113CCF',
  'disney+': '#113CCF',
  'hbo max': '#991EEB',
  max: '#002BE7',
  hidive: '#00AEEF',
  funimation: '#5B0BB5',
  youtube: '#FF0000',
  'bilibili tv': '#00A1D6',
  'paramount plus': '#0064FF',
  'paramount+': '#0064FF',
  peacock: '#000000',
  'apple tv': '#000000',
  'adult swim': '#000000',
  'tubi tv': '#7408FF',
  tubi: '#7408FF',
  'retrocrush': '#E4002B',
}

function dotColor({ site, color }) {
  const brand = BRAND_COLORS[site.trim().toLowerCase()]
  if (brand) return brand
  return typeof color === 'string' && HEX_COLOR.test(color) ? color : null
}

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
                    style={dotColor(s) ? { backgroundColor: dotColor(s) } : undefined}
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
