import { Fragment, useEffect, useId, useRef, useState } from 'react'
import { useI18n } from '../context/LanguageContext.jsx'
import { formatStars } from '../lib/format.js'

const STAR = 'M12 2.6l2.8 5.8 6.3.9-4.6 4.4 1.1 6.3L12 17l-5.6 3 1.1-6.3-4.6-4.4 6.3-.9z'

// Puntuación con 5 estrellas y medias (contrato C-7). value: entero 1–10 o null; cada media estrella es un punto.
// onRate(valor | null) guarda y devuelve una promesa que no falla (los errores los muestra quien guarda).
export default function StarRating({ value, disabled, onRate }) {
  const id = useId()
  const { t, lang } = useI18n()
  const [pending, setPending] = useState() // valor que se está guardando (undefined = ninguno)
  const [hover, setHover] = useState(null)
  const root = useRef(null)
  const refocus = useRef(false)

  const chosen = pending === undefined ? value : pending
  const shown = disabled ? chosen : (hover ?? chosen)

  async function rate(next) {
    // Al deshabilitarse mientras guarda, el navegador quita el foco: se devuelve para poder seguir con las flechas.
    refocus.current = document.activeElement?.matches(':focus-visible') && root.current.contains(document.activeElement)
    setHover(null)
    setPending(next)
    await onRate(next)
    setPending(undefined)
  }

  useEffect(() => {
    if (disabled || !refocus.current) return
    refocus.current = false
    const active = document.activeElement
    if (active && active !== document.body && !root.current.contains(active)) return // ya está en otro sitio
    ;(root.current.querySelector('input:checked') ?? root.current.querySelector('input')).focus()
  }, [disabled])

  const name = (score) =>
    score === 2 ? t('entry.oneStar') : t('entry.stars', { count: formatStars(score, lang) })

  return (
    <fieldset className="star-rating" ref={root} disabled={disabled}>
      <legend>{t('entry.score')}</legend>
      <div className="star-rating-row">
        <div className="star-rating-stars" onPointerLeave={() => setHover(null)}>
          {[1, 2, 3, 4, 5].map((n) => {
            const fill = shown >= 2 * n ? 'full' : shown === 2 * n - 1 ? 'half' : 'empty'
            const width = fill === 'full' ? 24 : 12
            return (
              <span key={n} className="star" data-fill={fill}>
                <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                  <path className="star-outline" d={STAR} />
                  {fill !== 'empty' && (
                    // El svg interior recorta la estrella llena por la mitad.
                    <svg width={width} height="24" viewBox={`0 0 ${width} 24`}>
                      <path className="star-fill" d={STAR} />
                    </svg>
                  )}
                </svg>
                {[2 * n - 1, 2 * n].map((score) => (
                  <Fragment key={score}>
                    <input
                      type="radio"
                      id={`${id}-${score}`}
                      name={id}
                      value={score}
                      checked={chosen === score}
                      onChange={() => rate(score)}
                      aria-label={name(score)}
                    />
                    <label
                      htmlFor={`${id}-${score}`}
                      className={score % 2 ? 'star-half-left' : 'star-half-right'}
                      onPointerEnter={(e) => e.pointerType === 'mouse' && setHover(score)}
                    />
                  </Fragment>
                ))}
              </span>
            )
          })}
        </div>
        <span className="star-rating-value">{shown == null ? t('entry.noScore') : `${formatStars(shown, lang)} / 5`}</span>
        {value != null && (
          <button type="button" className="btn-link star-rating-clear" onClick={() => rate(null)}>
            {t('entry.clearScore')}
          </button>
        )}
      </div>
    </fieldset>
  )
}
