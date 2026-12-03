// CSV según RFC 4180, con BOM para que Excel reconozca las tildes.
const BOM = '﻿';
// Una celda que empieza así se interpretaría como fórmula en una hoja de cálculo.
const FORMULA = /^[=+\-@]/;

function cell(value, separator) {
  if (value == null) return '';
  let text = String(value);
  if (typeof value === 'string' && FORMULA.test(text)) text = `'${text}`;
  const needsQuotes = text.includes(separator) || /["\r\n]/.test(text);
  return needsQuotes ? `"${text.replaceAll('"', '""')}"` : text;
}

export function toCsv(header, rows, separator = ',') {
  const line = (row) => `${row.map((value) => cell(value, separator)).join(separator)}\r\n`;
  return BOM + [header, ...rows].map(line).join('');
}
