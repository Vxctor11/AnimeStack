import { originalTitle } from '../lib/titles.js'

// El nombre japonés, en gris y en una línea, debajo del título principal.
export default function OriginalTitle({ anime }) {
  const text = originalTitle(anime)
  if (!text) return null
  return (
    <span className="original-title" title={text}>
      {text}
    </span>
  )
}
