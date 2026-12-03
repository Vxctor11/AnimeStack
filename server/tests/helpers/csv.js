// Parser CSV mínimo según RFC 4180 (comillas dobles, "" escapado, saltos dentro de comillas).
// Devuelve las filas como arrays de strings. Exige \r\n como fin de línea.
// `sep` es el separador de campos: ',' por defecto, ';' para C-1 v2 con sep=semicolon.
export function parseCsv(text, sep = ',') {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        quoted = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      quoted = true;
    } else if (ch === sep) {
      row.push(cell);
      cell = '';
    } else if (ch === '\r' && text[i + 1] === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
      i++;
    } else if (ch === '\n') {
      throw new Error(`Salto de línea sin \\r fuera de comillas en la posición ${i}`);
    } else {
      cell += ch;
    }
  }
  if (cell !== '' || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}
