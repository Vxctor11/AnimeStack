// Excel separa las columnas de un CSV según la configuración regional: donde el decimal es «,»
// (es-ES, es-AR…) espera «;», y en el resto «,». Devuelve el valor de `sep` del contrato C-1 v2.
export function csvSeparator(locale = navigator.language) {
  try {
    const parts = new Intl.NumberFormat(locale).formatToParts(1.5)
    return parts.find((part) => part.type === 'decimal')?.value === ',' ? 'semicolon' : 'comma'
  } catch {
    return 'comma'
  }
}
