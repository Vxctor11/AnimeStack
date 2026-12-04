# PLAN — Ronda 4: títulos en inglés

Base: `main` @ `9ce5f21` (en producción: Netlify + Render + TiDB). Siguen valiendo las reglas, la propiedad de archivos y la definición de terminado de `.agents/PLAN.md` §0. La rama de trabajo es `main` (antes `master`): cada agente hace `git merge --ff-only main` antes de empezar.

## 0. Decisión del usuario (2026-12-04)

«Inglés principal»: en toda la app se muestra el nombre en inglés y, debajo y en gris, el japonés (romaji). Si el anime no tiene nombre en inglés, se muestra solo el japonés. El usuario aprobó el cambio de esquema (columna nueva en `user_anime`).

## 1. Contrato C-4

- **Esquema:** `user_anime.title_english VARCHAR(255) NULL`, agregado en `schema.sql` y en `ADDED_COLUMNS` de `migrate.js`. `NULL` = todavía no se consultó; `''` = se consultó y no tiene nombre en inglés.
- **API:** toda entrada de lista lleva `titleEnglish: string | null` (`''` y `NULL` se devuelven como `null`). Aplica a `GET /api/me/list`, `PUT/PATCH /api/me/list/:malId`, `GET /api/users/:username/list`, `GET /api/public/share/:token` y `GET /api/friends/:username/compare` (`common[]` y `recommendations[]`). El catálogo ya devuelve `titleEnglish`.
- **Guardar:** al insertar o refrescar los metadatos, se guarda `title_english` = el inglés del catálogo, o `''` si no tiene. `PUT` consulta el catálogo también cuando la fila existente tiene `title_english IS NULL` (una sola vez por anime).
- **Relleno:** `npm run db:backfill-titles` busca los `mal_id` distintos con `title_english IS NULL`, los consulta en el catálogo respetando el límite y la caché, y los guarda (o `''`). Es idempotente. Lo corre el Lead en producción.
- **Exportación (C-1 v3):** el CSV agrega la columna `title_english` justo después de `title`, y el JSON agrega `titleEnglish` en cada item. Lo demás no cambia.
- **Front:** `displayTitle(x) = x.titleEnglish || x.title`. El subtítulo en gris es `x.title`, solo cuando hay inglés y es distinto. Va en tarjetas del catálogo, detalle, Mi lista, perfiles, lista compartida, comparación y recomendaciones. Para ordenar por nombre se usa el título que se muestra.

## 2. Tareas

| ID | Agente | Qué | Archivos |
|---|---|---|---|
| **BACK-17** | DEV-BACK | C-4 del lado del servidor: esquema, guardar, `titleEnglish` en todas las respuestas, el script de relleno y C-1 v3. | `server/sql/schema.sql`, `server/scripts/*`, `server/src/**`, `server/package.json` (script) |
| **FRONT-12** | DEV-FRONT | C-4 del lado del front: `displayTitle` en `client/src/lib/`, aplicado en todas las vistas, y el subtítulo en gris. Responsive desde 375 px. | `client/src/**` |
| **QA-19** | REVIEWER-QA | Pruebas del servidor (columna, `NULL` → consulta una vez, `''` no vuelve a consultar, `titleEnglish` en cada endpoint, CSV/JSON, script de relleno idempotente), del cliente (`displayTitle` y el subtítulo) y del E2E (cabecera del CSV). Revisión QA-13 de las dos ramas. | `server/tests/**`, `client/tests/**`, `e2e/**`, `.agents/reports/qa.md` |

## 3. Orden

```
BACK-17 ─┐
FRONT-12 ┼─► QA-19 ─► Lead integra, migra producción (Render lo hace en el build), corre el relleno y verifica en producción
```

## 4. Cierre de la ronda 4 (Lead, 2026-12-04)

Integrada en `main` y en producción: feat/backend (`c3fc16f`, BACK-17), feat/frontend (`bce95da`, FRONT-12) y feat/qa-tests (`c423679`, QA-19). QA-13 dio APROBADO a las dos ramas de código.

Verificación: server 403/403, client 69/69, lint y build OK, E2E 8/8 (incluye `titles.spec.js` con el fixture 5114). La columna `title_english` está en producción (la agregó el build de Render). El relleno se corrió en producción: 1 anime y 1 consulta a RapidAPI, sin fallos. Prueba de humo en producción con un usuario temporal, ya borrado: «Shingeki no Kyojin» → `titleEnglish` «Attack on Titan»; el CSV trae `title_english`.

Abiertos (INFO, aceptados): R4-B6 (una fila con NULL gasta una consulta en su primer PUT; en producción ya no queda ninguna), R4-F1 (el nombre accesible del enlace lleva los dos títulos) y R4-F2 (el orden del front repite el del servidor).


Siguiente: `.agents/PLAN-R5.md` (ronda 5: idioma según el dispositivo).
