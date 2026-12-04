import { useI18n, useT } from '../context/LanguageContext.jsx'
import { formatDate } from '../lib/format.js'
import { categoryStyle, formatRelative, kindLabel } from '../lib/news.js'

// Tarjeta de noticia: toda la tarjeta es un enlace al artículo original.
export function NewsCard({ item, featured = false, compact = false }) {
  const { t, lang } = useI18n()
  const category = categoryStyle(item.category, lang)
  const kind = kindLabel(item.kind, lang)
  const HeadingTag = featured ? 'h2' : 'h3'
  const className = ['news-card', featured && 'news-card-featured', compact && 'news-card-compact'].filter(Boolean).join(' ')

  return (
    <a href={item.url} target="_blank" rel="noopener noreferrer" className={className} style={{ '--accent': category.color }}>
      <div className="news-badges">
        {featured && <span className="news-badge news-badge-strong">{t('news.featured')}</span>}
        {category.label && <span className="news-badge">{category.label}</span>}
        {kind && <span className="news-badge news-badge-outline">{kind}</span>}
      </div>
      <HeadingTag className="news-card-title">{item.title}</HeadingTag>
      {item.excerpt && !compact && <p className="news-card-excerpt">{item.excerpt}</p>}
      <div className="news-card-footer">
        <span>
          {item.date && (
            <time dateTime={item.date} title={formatDate(item.date, lang)}>
              {formatRelative(item.date, lang)}
            </time>
          )}
          {item.date && ' · '}
          {item.source}
        </span>
        <span className="news-card-cta" aria-hidden="true">
          {t('news.read')}
        </span>
      </div>
      <span className="visually-hidden">{t('news.newTab')}</span>
    </a>
  )
}

export function NewsSkeleton({ count = 6 }) {
  const t = useT()
  return (
    <div role="status" aria-live="polite">
      <span className="visually-hidden">{t('news.loading')}</span>
      <ul className="news-grid" aria-hidden="true">
        {Array.from({ length: count }, (_, i) => (
          <li key={i} className="news-card news-skeleton">
            <span className="skeleton-line skeleton-badge" />
            <span className="skeleton-line" />
            <span className="skeleton-line skeleton-short" />
            <span className="skeleton-line skeleton-faint" />
          </li>
        ))}
      </ul>
    </div>
  )
}

export default function NewsList({ items }) {
  return (
    <ul className="news-grid">
      {items.map((item) => (
        <li key={item.id}>
          <NewsCard item={item} />
        </li>
      ))}
    </ul>
  )
}
