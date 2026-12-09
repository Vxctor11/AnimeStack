import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'

// Margen que ocupa el desvanecido de cada borde: la pestaña activa queda fuera de él.
const EDGE = 40

// Desliza la fila (nunca la página) hasta que la pestaña activa se vea entera.
function revealActive(nav) {
  const active = nav.querySelector('[aria-current="page"]')
  if (!active) return
  const row = nav.getBoundingClientRect()
  const tab = active.getBoundingClientRect()
  if (tab.left < row.left + EDGE) nav.scrollLeft -= row.left + EDGE - tab.left
  else if (tab.right > row.right - EDGE) nav.scrollLeft += tab.right - row.right + EDGE
}

// Pestañas como enlaces (el estado vive en la URL, así se pueden compartir y usar "atrás").
// Si no caben, la fila se desliza: se desvanece el borde que tiene más y la activa queda a la vista.
export default function Tabs({ tabs, current, label }) {
  const navRef = useRef(null)
  const [more, setMore] = useState({ start: false, end: false })
  // Cambia cuando cambia el ancho del contenido (idioma o contadores que llegan tarde).
  const content = tabs.map((tab) => `${tab.label}${tab.count ?? ''}`).join('|')

  // Qué bordes tienen más pestañas.
  useEffect(() => {
    const nav = navRef.current
    const update = () => {
      const start = nav.scrollLeft > 4
      const end = nav.scrollLeft + nav.clientWidth < nav.scrollWidth - 4
      setMore((m) => (m.start === start && m.end === end ? m : { start, end }))
    }
    update()
    nav.addEventListener('scroll', update, { passive: true })
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(update) : null
    observer?.observe(nav)
    return () => {
      nav.removeEventListener('scroll', update)
      observer?.disconnect()
    }
  }, [content, current])

  // Al cargar y al cambiar de pestaña. Las fuentes propias cambian los anchos al llegar.
  useEffect(() => {
    const nav = navRef.current
    let alive = true
    revealActive(nav)
    document.fonts?.ready.then(() => alive && revealActive(nav))
    return () => {
      alive = false
    }
  }, [content, current])

  return (
    <nav
      ref={navRef}
      className="tabs"
      aria-label={label}
      {...(more.start && { 'data-more-start': '' })}
      {...(more.end && { 'data-more-end': '' })}
    >
      {tabs.map((tab) => (
        <Link
          key={tab.id}
          to={tab.to}
          className={tab.id === current ? 'tab active' : 'tab'}
          aria-current={tab.id === current ? 'page' : undefined}
        >
          {tab.label}
          {tab.count !== undefined && <span className="tab-count">{tab.count}</span>}
        </Link>
      ))}
    </nav>
  )
}
