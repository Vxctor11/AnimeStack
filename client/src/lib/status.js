// Estados de la lista: valor de la API, texto en pantalla y slug para la URL.
export const STATUSES = [
  { value: 'watching', label: 'Viendo', slug: 'viendo' },
  { value: 'plan_to_watch', label: 'Quiero ver', slug: 'quiero-ver' },
  { value: 'watched', label: 'Visto', slug: 'visto' },
  { value: 'dropped', label: 'Abandonado', slug: 'abandonado' },
]

export const statusLabel = (value) => STATUSES.find((s) => s.value === value)?.label ?? value
export const statusFromSlug = (slug) => STATUSES.find((s) => s.slug === slug) ?? STATUSES[0]

// Los episodios solo se cuentan en estos estados (igual que en el backend).
export const countsEpisodes = (status) => status === 'watching' || status === 'dropped'

export const SCORES = [10, 9, 8, 7, 6, 5, 4, 3, 2, 1]
