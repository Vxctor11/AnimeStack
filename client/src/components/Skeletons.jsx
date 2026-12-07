// Esqueletos de carga (reemplazan al spinner en catálogo, ficha, Mi lista, perfil y lista compartida).
// Cada uno anuncia el texto de carga al lector de pantalla y oculta el dibujo con aria-hidden.
// Usan las mismas clases que el contenido real para ocupar el mismo espacio.

function SkeletonStatus({ text, children }) {
  return (
    <div role="status" aria-live="polite">
      <span className="visually-hidden">{text}</span>
      {children}
    </div>
  )
}

const range = (count) => Array.from({ length: count }, (_, i) => i)

// Cuadrícula de tarjetas: catálogo, resultados y lista compartida.
export function CatalogSkeleton({ text, count = 10 }) {
  return (
    <SkeletonStatus text={text}>
      <ul className="anime-grid" aria-hidden="true">
        {range(count).map((i) => (
          <li key={i}>
            <div className="anime-card">
              <div className="anime-card-cover skeleton-box" />
              <span className="skeleton-line skeleton-card-title" />
              <span className="skeleton-line skeleton-short skeleton-card-meta" />
              <span className="skeleton-line skeleton-badge" />
            </div>
          </li>
        ))}
      </ul>
    </SkeletonStatus>
  )
}

// Ficha: portada, título, MyAnimeList, Mi lista y dos bloques de texto.
export function AnimeDetailSkeleton({ text }) {
  return (
    <SkeletonStatus text={text}>
      <div className="page anime-detail" aria-hidden="true">
        <div className="anime-detail-cover skeleton-box" />
        <div className="anime-detail-main">
          <span className="skeleton-line skeleton-heading" />
          <span className="skeleton-line skeleton-short" />
          <span className="skeleton-line skeleton-badge" />
        </div>
        <div className="anime-mal block">
          <span className="skeleton-line skeleton-short" />
          <span className="skeleton-line skeleton-score" />
          <span className="skeleton-line skeleton-row" />
          <span className="skeleton-line skeleton-row" />
        </div>
        <div className="list-controls">
          <span className="skeleton-line skeleton-short skeleton-heading" />
          <span className="skeleton-line skeleton-row" />
          <span className="skeleton-line skeleton-row" />
          <span className="skeleton-line skeleton-row" />
        </div>
        <section>
          <span className="skeleton-line skeleton-short skeleton-heading" />
          <span className="skeleton-line" />
          <span className="skeleton-line" />
          <span className="skeleton-line skeleton-short" />
        </section>
        <section>
          <span className="skeleton-line skeleton-short skeleton-heading" />
          <span className="skeleton-line" />
          <span className="skeleton-line skeleton-short" />
        </section>
      </div>
    </SkeletonStatus>
  )
}

// Mi lista: filas con portada y controles.
export function MyListSkeleton({ text, count = 3 }) {
  return (
    <SkeletonStatus text={text}>
      <ul className="my-list" aria-hidden="true">
        {range(count).map((i) => (
          <li key={i} className="my-list-item">
            <div className="my-list-cover skeleton-box" />
            <div className="my-list-body">
              <span className="skeleton-line skeleton-heading" />
              <span className="skeleton-line skeleton-row" />
              <span className="skeleton-line skeleton-row" />
            </div>
          </li>
        ))}
      </ul>
    </SkeletonStatus>
  )
}

// Lista de otro usuario en su perfil: filas compactas.
export function ProfileListSkeleton({ text, count = 5 }) {
  return (
    <SkeletonStatus text={text}>
      <ul className="profile-list" aria-hidden="true">
        {range(count).map((i) => (
          <li key={i}>
            <div className="profile-entry">
              <span className="profile-entry-noimg skeleton-box" />
              <span className="profile-entry-text skeleton-lines">
                <span className="skeleton-line skeleton-short" />
                <span className="skeleton-line skeleton-faint" />
              </span>
            </div>
          </li>
        ))}
      </ul>
    </SkeletonStatus>
  )
}

// Cabecera del perfil: avatar, nombre y contadores.
export function ProfileHeaderSkeleton({ text }) {
  return (
    <SkeletonStatus text={text}>
      <div className="profile-header" aria-hidden="true">
        <span className="skeleton-box skeleton-avatar" />
        <div className="profile-header-text skeleton-lines">
          <span className="skeleton-line skeleton-heading" />
          <span className="skeleton-line skeleton-short" />
        </div>
      </div>
    </SkeletonStatus>
  )
}
