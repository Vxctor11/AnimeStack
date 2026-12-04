import { useEffect, useRef, useState } from 'react'
import { useT } from '../context/LanguageContext.jsx'

// Vista previa para ajustar el avatar antes de subirlo: arrastrar para mover,
// deslizador / rueda / botones para agrandar o encoger, y Cancelar o Guardar.
const VIEW = 260 // lado del recuadro en pantalla (cabe en 375 px)
const OUTPUT = 256 // lado de la imagen que se sube
const ZOOM_STEP = 1.15
const KEY_STEP = 10

const clamp = (v, min, max) => Math.min(max, Math.max(min, v))

// Si la imagen es más grande que el recuadro, no deja huecos; si es más pequeña, no se sale.
function clampOffset(offset, scale, img) {
  const limitX = Math.abs(img.naturalWidth * scale - VIEW) / 2
  const limitY = Math.abs(img.naturalHeight * scale - VIEW) / 2
  return { x: clamp(offset.x, -limitX, limitX), y: clamp(offset.y, -limitY, limitY) }
}

async function renderBlob(img, scale, offset) {
  const k = OUTPUT / VIEW
  const w = img.naturalWidth * scale
  const h = img.naturalHeight * scale
  const canvas = document.createElement('canvas')
  canvas.width = OUTPUT
  canvas.height = OUTPUT
  const ctx = canvas.getContext('2d')
  ctx.imageSmoothingQuality = 'high'
  const draw = (background) => {
    ctx.clearRect(0, 0, OUTPUT, OUTPUT)
    if (background) {
      ctx.fillStyle = background
      ctx.fillRect(0, 0, OUTPUT, OUTPUT)
    }
    ctx.drawImage(img, (VIEW / 2 + offset.x - w / 2) * k, (VIEW / 2 + offset.y - h / 2) * k, w * k, h * k)
  }
  const toBlob = (type) => new Promise((resolve) => canvas.toBlob(resolve, type, 0.88))
  draw(null)
  const webp = await toBlob('image/webp')
  if (webp?.type === 'image/webp') return webp
  // Safari antiguo no genera WebP: JPEG no tiene transparencia, así que fondo blanco.
  draw('#ffffff')
  return toBlob('image/jpeg')
}

export default function AvatarCropper({ image, onCancel, onConfirm }) {
  const t = useT()
  const dialogRef = useRef(null)
  const dragRef = useRef(null)
  const viewRef = useRef(null)
  const zoomRef = useRef(null)
  const coverScale = VIEW / Math.min(image.naturalWidth, image.naturalHeight)
  const minScale = VIEW / Math.max(image.naturalWidth, image.naturalHeight) // imagen entera
  const maxScale = coverScale * 4
  const [scale, setScale] = useState(coverScale)
  const [offset, setOffset] = useState({ x: 0, y: 0 })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => {
    const dialog = dialogRef.current
    dialog.showModal()
    return () => dialog.close()
  }, [])

  function zoomTo(next) {
    if (next === 'in') next = scale * ZOOM_STEP
    if (next === 'out') next = scale / ZOOM_STEP
    const s = clamp(next, minScale, maxScale)
    // Mantiene centrado el mismo punto de la imagen al cambiar el tamaño.
    setOffset((o) => clampOffset({ x: (o.x * s) / scale, y: (o.y * s) / scale }, s, image))
    setScale(s)
  }

  useEffect(() => {
    zoomRef.current = zoomTo
  })

  // La rueda se escucha a mano (no pasiva) para que no desplace la página al hacer zoom.
  useEffect(() => {
    const view = viewRef.current
    const onWheel = (e) => {
      e.preventDefault()
      zoomRef.current(e.deltaY < 0 ? 'in' : 'out')
    }
    view.addEventListener('wheel', onWheel, { passive: false })
    return () => view.removeEventListener('wheel', onWheel)
  }, [])

  function move(dx, dy) {
    setOffset((o) => clampOffset({ x: o.x + dx, y: o.y + dy }, scale, image))
  }

  function onPointerDown(e) {
    e.currentTarget.setPointerCapture(e.pointerId)
    dragRef.current = { x: e.clientX, y: e.clientY }
  }

  function onPointerMove(e) {
    if (!dragRef.current) return
    move(e.clientX - dragRef.current.x, e.clientY - dragRef.current.y)
    dragRef.current = { x: e.clientX, y: e.clientY }
  }

  function onKeyDown(e) {
    const moves = { ArrowLeft: [-KEY_STEP, 0], ArrowRight: [KEY_STEP, 0], ArrowUp: [0, -KEY_STEP], ArrowDown: [0, KEY_STEP] }
    if (moves[e.key]) {
      e.preventDefault()
      move(...moves[e.key])
    } else if (e.key === '+' || e.key === '=') zoomTo(scale * ZOOM_STEP)
    else if (e.key === '-') zoomTo(scale / ZOOM_STEP)
  }

  async function save() {
    setBusy(true)
    setError(null)
    try {
      await onConfirm(await renderBlob(image, scale, offset))
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  // Esc y el fondo del diálogo cancelan (salvo mientras se guarda).
  function handleCancelEvent(e) {
    e.preventDefault()
    if (!busy) onCancel()
  }

  const w = image.naturalWidth * scale
  const h = image.naturalHeight * scale
  const percent = Math.round((scale / coverScale) * 100)

  return (
    <dialog ref={dialogRef} className="cropper-dialog" aria-labelledby="cropper-title" onCancel={handleCancelEvent}>
      <h2 id="cropper-title">{t('cropper.title')}</h2>
      <p className="muted small">{t('cropper.help')}</p>

      <div
        ref={viewRef}
        className="cropper-view"
        style={{ width: VIEW, height: VIEW }}
        tabIndex={0}
        role="application"
        aria-label={t('cropper.preview')}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={() => (dragRef.current = null)}
        onPointerCancel={() => (dragRef.current = null)}
        onKeyDown={onKeyDown}
      >
        <img
          src={image.src}
          alt=""
          draggable={false}
          style={{ width: w, height: h, left: VIEW / 2 + offset.x - w / 2, top: VIEW / 2 + offset.y - h / 2 }}
        />
        <span className="cropper-mask" aria-hidden="true" />
      </div>

      <div className="cropper-zoom">
        <button type="button" className="btn btn-secondary btn-small" onClick={() => zoomTo(scale / ZOOM_STEP)} aria-label={t('cropper.zoomOut')}>
          −
        </button>
        <label htmlFor="cropper-zoom-range" className="visually-hidden">
          {t('cropper.size')}
        </label>
        <input
          id="cropper-zoom-range"
          type="range"
          min={minScale}
          max={maxScale}
          step="any"
          value={scale}
          aria-valuetext={t('cropper.percent', { percent })}
          onChange={(e) => zoomTo(Number(e.target.value))}
        />
        <button type="button" className="btn btn-secondary btn-small" onClick={() => zoomTo(scale * ZOOM_STEP)} aria-label={t('cropper.zoomIn')}>
          +
        </button>
      </div>
      <button
        type="button"
        className="btn-link cropper-reset"
        onClick={() => {
          setScale(coverScale)
          setOffset({ x: 0, y: 0 })
        }}
      >
        {t('cropper.reset')}
      </button>

      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}

      <div className="cropper-actions">
        <button type="button" className="btn btn-secondary" onClick={onCancel} disabled={busy}>
          {t('common.cancel')}
        </button>
        <button type="button" className="btn btn-primary" onClick={save} disabled={busy}>
          {t(busy ? 'common.saving' : 'cropper.save')}
        </button>
      </div>
    </dialog>
  )
}
