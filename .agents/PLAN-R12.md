# PLAN — Ronda 12: catálogo con AniList y búsqueda abierta

Base: `main` con la ronda 11 integrada. Siguen valiendo las reglas, la propiedad de archivos y la definición de terminado de `.agents/PLAN.md` §0. **Sin dependencias npm nuevas. Sin cambios de esquema.**

## 0. Decisiones del usuario (2026-12-07)

- **API nueva aprobada: AniList** (`https://graphql.anilist.co`, GraphQL, gratis, sin clave). Motivo: RapidAPI da ~250 consultas/mes y Jikan sigue caído; AniList permite 30 consultas/minuto (límite actual, «degradado» desde 90) sin cupo mensual.
- Se agrega como **tercer proveedor** (`CATALOG_PROVIDER=anilist`) y pasa a ser el de producción y el local. `rapidapi` queda de respaldo y `jikan` para cuando vuelva.
- Con la cuota resuelta, **la búsqueda se abre a visitantes** (cierra lo que la ronda 11 dejó con cuenta).

## 1. Contrato C-11

### Proveedor `anilist` (`server/src/services/catalog/anilist.js`)

- Misma interfaz que los otros: `search(q, page)`, `seasonNow(page)`, `top(page)`, `detail(malId)`; sin `animeNews` (las noticias por anime siguen saliendo del RSS de ANN filtrado por título, como con `rapidapi`).
- `POST https://graphql.anilist.co` con `{ query, variables }` (consultas fijas en el código; el texto del usuario solo va en `variables`, nunca concatenado en la consulta). `http.js` se amplía para aceptar método y cuerpo sin cambiar el comportamiento de los otros proveedores.
- **Ids:** la app sigue usando `malId`. Se piden `idMal` y se **descartan** los resultados sin `idMal`. `detail(malId)` usa `Media(idMal: $id, type: ANIME)`; si no existe → 404 `catalog.notFound`.
- **Contenido adulto:** `isAdult: false` en todas las consultas (paridad con `sfw`).
- **Listas:** `Page(page, perPage: 24) { pageInfo { hasNextPage } media(...) }`.
  - `search`: `search: $q`, `sort: SEARCH_MATCH`.
  - `seasonNow`: temporada y año actuales (`currentSeason`), `sort: POPULARITY_DESC`. (AniList solo trae los que empiezan esta temporada; los que continúan, como One Piece, no salen: aceptado.)
  - `top`: `sort: SCORE_DESC`.
  - `pagination: { page, lastPage: null, hasNextPage }`.
- **Normalización** al modelo de siempre (`toAnimeSummary` / `toAnimeDetail`):
  - `malId` ← `idMal`; `title` ← `title.romaji`; `titleEnglish` ← `title.english` o null; `imageUrl` ← `coverImage.large` (con `safeUrl`).
  - `type` ← `format` (`TV`, `TV_SHORT`→TV, `MOVIE`→Movie, `OVA`, `ONA`, `SPECIAL`→Special, `MUSIC`→Music), con los mismos textos que muestran los otros proveedores.
  - `episodes`; `score` ← `averageScore / 10` con un decimal (escala 0–10 como MAL) o null; `year` ← `seasonYear` o `startDate.year`.
  - `airingStatus`: `RELEASING`/`HIATUS` → airing, `FINISHED`/`CANCELLED` → finished, `NOT_YET_RELEASED` → upcoming; `airing` = airingStatus === 'airing'. `status` con los mismos textos que hoy.
  - Detalle: `synopsis` ← `description(asHtml: false)` **sin etiquetas HTML** (`<br>`, `<i>`…) y con las entidades decodificadas; `genres`; `season` en minúsculas; `durationMinutes` ← `duration`; `rank` ← el ranking `RATED` de todos los tiempos o null; `scoredBy` null; `trailerYoutubeId` ← `trailer.id` solo si `trailer.site === 'youtube'`.
- **Límites hacia AniList:** cola con `minIntervalMs: 2000` y `maxPerWindow: 30` por minuto; reintento ante 429 respetando `Retry-After`; caché como los demás (`MAX_TTL`, 500 entradas). Errores GraphQL en el cuerpo (`errors`) → 404 si es «Not Found», si no 502 `catalog.unavailable`.
- Configuración: `CATALOG_PROVIDER` acepta `anilist`; sin variables nuevas. `.env.example` y `render.yaml` (`CATALOG_PROVIDER: anilist`) actualizados. El `.env` local lo cambia el Lead.

### Búsqueda abierta

- `GET /api/anime/search` pasa a `optionalAuth`, con el cupo de visitante de C-10 (60/hora por IP, compartido) y el de usuario como hoy.
- Cliente: `/buscar` sale de `ProtectedRoute`; el buscador de la barra pide sugerencias también al visitante. Se quita el desvío al login de la ronda 11 para la búsqueda.

## 2. Tareas

| ID | Agente | Qué | Archivos |
|---|---|---|---|
| **BACK-23** | DEV-BACK | Proveedor `anilist`, `http.js` con POST, configuración, `.env.example`, `render.yaml`, búsqueda con `optionalAuth`. | `server/src/**`, `server/.env.example`, `render.yaml` |
| **FRONT-23** | DEV-FRONT | `/buscar` pública y sugerencias para visitantes. Revisar que la ficha se vea bien sin `scoredBy` y con sinopsis de AniList. | `client/src/**` |
| **QA-27** | REVIEWER-QA | Proveedor con `fetch` simulado: consultas con `variables` (nunca el texto en la consulta), descarte sin `idMal`, `isAdult`, normalización completa (tipos, puntuación, estados, sinopsis sin HTML, tráiler solo YouTube), 404, errores GraphQL, 429 con `Retry-After`, caché. Búsqueda de visitante 200 y su cupo. Cliente y E2E: buscar sin cuenta. Una comprobación manual contra AniList real (pocas consultas). Revisión QA-13. | `server/tests/**`, `client/tests/**`, `e2e/**`, `.agents/reports/qa.md` |

## 3. Orden

```
(ronda 11 integrada) ─► BACK-23 ──┐
                       FRONT-23 ─┼─► QA-27 ─► Lead cambia CATALOG_PROVIDER, integra, pruebas, push y comprobación en producción
```

## 4. Cierre (2026-12-07)

- Integrado en `main` con `--no-ff`: `feat/backend` @ b98330c (BACK-23), `feat/frontend` @ 34a4f68 (FRONT-23, con el merge de R11-Q1), `feat/qa-tests` @ 9effa5b (QA-27). Veredicto QA-13: los dos aprobados.
- Pruebas en `main`: servidor 639/639, cliente 271/271, oxlint 0, build bien, E2E 78/78. `.env` local con `CATALOG_PROVIDER=anilist`.
- Producción (6f7e9d3): Render tomó `CATALOG_PROVIDER=anilist` de `render.yaml`. Sin cuenta: búsqueda «one piece», temporada y top con 24 resultados de AniList; ficha 52991 con portada de AniList y la tarjeta «Crea una cuenta»; 25 imágenes en la portada, ninguna rota.
- Antes, la ronda 11 no arrancó en Render porque `CATALOG_PROVIDER=anilist` se puso antes de desplegar este código; se volvió a `rapidapi` hasta este deploy.
- INFO de QA: la cola hacia AniList no tiene tope (muchas búsquedas distintas a la vez esperan ~2 s cada una); un 400 de AniList sale como `catalog.badSearch`; las sugerencias del visitante gastan el mismo cupo de 60/hora. La nota se muestra con dos decimales (`9.00`) aunque AniList solo da uno.
