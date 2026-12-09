# PLAN — Ronda 18: «Catálogo» como pestaña principal de la portada

Base: `main` @ `bf048ea`. Siguen valiendo las reglas de `.agents/PLAN.md` §0:
- commits **sin** `Co-Authored-By` ni `Claude-Session`;
- nadie hace merge ni push a `main`;
- **sin dependencias nuevas, sin cambios de esquema y sin APIs nuevas**: todo sale de AniList, que ya está aprobada.

## 0. Pedido del usuario (2026-12-09)

> «Quiero que salga el catálogo regular y tener en un tab aparte los que están de temporada.»

Como referencia de *estructura* (no de estilo) dio el «Directorio» de un sitio de anime: listado completo con filtros, orden y paginación. Eligió la versión **completa**: orden + filtros de género, tipo, estado y año.

## 1. Contrato C-18

### Back: `GET /api/anime/browse`

Abierto a visitantes como el resto de `/api/anime/*` (`optionalAuth` + `openCatalogLimiter`, 60/h por IP). Se registra **antes** de `/:malId`.

Query (todo opcional; validación con zod, errores con claves i18n es/en nuevas `validation.browse.*`):

| Parámetro | Valores | AniList |
|---|---|---|
| `page` | como `pageQuery` | `Page(page)` |
| `sort` | `popularity` (defecto) · `score` · `recent` · `title` | `POPULARITY_DESC` · `SCORE_DESC` · `START_DATE_DESC` · `TITLE_ROMAJI` |
| `genres` | igual que en `/search` (lista fija `SEARCH_GENRES`, sin distinguir mayúsculas, sin repetir, máx. 3, lógica Y) — reutilizar `genresParam` | `genre_in` |
| `format` | `tv` · `movie` · `ova` · `ona` · `special` | `format` (`TV`, `MOVIE`, `OVA`, `ONA`, `SPECIAL`) |
| `status` | `airing` · `finished` · `upcoming` | `status` (`RELEASING`, `FINISHED`, `NOT_YET_RELEASED`) |
| `year` | entero de 1960 al año actual + 2 | `startDate_like: "<year>%"` |

- Con `sort=recent` y **sin** `status`, se excluye lo no estrenado (`status_not: NOT_YET_RELEASED`) para que no salgan anuncios con fechas lejanas primero.
- Siempre `type: ANIME, isAdult: false` (`LIST_ARGS`).
- Respuesta: **el mismo formato que `/search`, `/season` y `/top`** (`items` + `pagination`), con el mismo `SUMMARY_FIELDS`.
- Caché en memoria como la búsqueda, con clave estable (parámetros normalizados y géneros ordenados).
- Proveedores: `anilist` → `browse(filters, page)`; `fixture` → filtra y ordena los datos del fixture con las mismas reglas (para el E2E: que haya al menos un caso por tipo/estado y dos años distintos); `jikan` y `rapidapi` sin el método → **501** como en C-15/C-16.
- Parámetros desconocidos se ignoran; valores inválidos → 400 con la clave i18n.

### Front: portada (`ExplorePage`)

- Pestañas, en este orden: **Catálogo** (por defecto, `/`) · **De temporada** (`/?vista=temporada`) · **Top de siempre** (`/?vista=top`).
  - es: «Catálogo» / «De temporada» / «Top de siempre»; en: «Catalog» / «This season» / «All-time top».
  - Título y subtítulo de Catálogo: «Catálogo de anime» — «Todos los animes, con filtros y orden.» / «Anime catalog» — «Every anime, with filters and sorting.»
  - Temporada y Top no cambian (solo de posición y la etiqueta «Del momento» → «De temporada»).
- **Barra de filtros** (solo en Catálogo), debajo de las pestañas: cuatro desplegables con el estilo de píldora ya existente (`base-select`): **Orden** (Popularidad · Mejor puntuados · Más recientes · A–Z), **Tipo** (Todos · TV · Película · OVA · ONA · Especial), **Estado** (Todos · En emisión · Finalizado · Próximamente), **Año** (Todos · año actual + 1 … 1960). Botón «Limpiar filtros» visible solo si hay alguno activo.
- **Géneros**: la fila de chips que ya está bajo la barra de búsqueda, **en la portada**, filtra el catálogo en el sitio (pone `generos` en la URL de `/` y lleva a la pestaña Catálogo si estabas en otra) en vez de ir a `/buscar`. En `/buscar` los chips siguen como hoy. Mismo tope de 3 y mismo aviso.
- **URL** como fuente de verdad: `orden`, `tipo`, `estado`, `anio`, `generos`, `page`. Valores por defecto no se escriben. Cambiar cualquier filtro vuelve a la página 1. Atrás/adelante del navegador funcionan.
- Estados: carga (esqueletos como hoy), error con reintentar, vacío «No hay animes con esos filtros.» + «Limpiar filtros». 501 → mensaje de que el catálogo no está disponible.
- Responsive desde 375 px: los desplegables en 2 columnas, sin scroll horizontal. «Te puede gustar» sigue encima de las pestañas (solo con sesión).
- Todo texto nuevo en `es.js` y `en.js` con las mismas claves.

## 2. Tareas

- **DEV-BACK (BACK-34)**: endpoint, validación, `anilist.browse`, `fixture.browse`, 501, i18n del back, pruebas.
- **DEV-FRONT (FRONT-xx)**: pestañas, barra de filtros, chips en modo filtro en la portada, URL, estados, i18n, pruebas del cliente.
- **QA**: pruebas de validación y combinaciones en el server, E2E (pestaña por defecto, cada filtro cambia URL y resultados, géneros desde la portada, atrás/adelante, limpiar, pestaña temporada, visitante, 375 px y en inglés).

## 3. Cierre (2026-12-09) ✅

- BACK-34 `62d5f76`: `GET /api/anime/browse` (C-18), `genresParam` común en `validators/common.js`, fixture con 9001–9005.
- FRONT `aff54ec`: pestañas Catálogo / De temporada / Top, barra de filtros, chips de la portada en modo filtro. Desviación aceptada: la página va en la URL como `pagina` (como en el resto de la app), no `page`.
- QA `b555b90`: `e2e/tests/catalog-browse.spec.js` (12 × 2 viewports) y 4 casos más en `browse.test.js`; un E2E viejo esperaba «Animes del momento».
- Suites en `main`: server 899/899 · cliente 426/426 · E2E 133 + 1 omitida.
- Ojo: dos corridas de Playwright a la vez (Lead y QA) chocan en los puertos 3100/5180 y la base de pruebas; en Windows a veces quedan vivos los `webServer` tras una corrida.

**Nota de BACK-34 (AniList):** en la consulta de `browse`, lo que no se filtra **no se manda** en `variables`. Un `null` en `format`, `status` o `startDate_like` no se ignora en AniList: filtra por «sin valor» (0 resultados) o da 400. Con `sort=recent` se añade `startDate_greater: 19600000` para que no salgan primero los animes sin fecha de inicio.


## 4. Ajuste (2026-12-09)

El usuario pidió quitar los desplegables (Orden/Tipo/Estado/Año) de la pestaña Catálogo. FRONT `9e1a12c`: se borró `BrowseFilters`; el Catálogo va por popularidad y solo filtra con los chips de género; `orden`, `tipo`, `estado`, `anio` en la URL se ignoran. QA `a5d18ba`: E2E adaptado. El endpoint del back no cambia. Suites: cliente 424/424 · E2E 129 + 1 omitida.

## 5. «Para ti» (2026-12-09)

El usuario eligió mover «Te puede gustar» (C-15) a una pestaña. FRONT `4952d73` + `e11d9be` (pestaña activa a la vista y bordes desvanecidos en `Tabs`, que heredan Mi lista y el perfil). QA `ad9a42d`/`d645082`. Suites: cliente 432/432 · E2E 133 + 1 omitida. El back no cambia.
