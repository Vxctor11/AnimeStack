// Estados de la lista: valor de la API y slug para la URL. El texto sale del diccionario.
export const STATUSES = [
  { value: 'watching', slug: 'viendo' },
  { value: 'plan_to_watch', slug: 'quiero-ver' },
  { value: 'watched', slug: 'visto' },
  { value: 'dropped', slug: 'abandonado' },
]

export const statusLabel = (value, t) => (STATUSES.some((s) => s.value === value) ? t(`status.${value}`) : value)
export const statusFromSlug = (slug) => STATUSES.find((s) => s.slug === slug) ?? STATUSES[0]

// Los episodios solo se cuentan en estos estados (igual que en el backend).
export const countsEpisodes = (status) => status === 'watching' || status === 'dropped'
