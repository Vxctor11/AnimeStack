// CSV según RFC 4180, con BOM para que Excel reconozca las tildes.
const BOM = '﻿';
// Una celda que empieza así se interpretaría como fórmula en una hoja de cálculo.
const FORMULA = /^[=+\-@]/;

function cell(value) {
  if (value == null) return '';
  let text = String(value);
  if (typeof value === 'string' && FORMULA.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export function toCsv(header, rows) {
  return BOM + [header, ...rows].map((row) => `${row.map(cell).join(',')}\r\n`).join('');
}
