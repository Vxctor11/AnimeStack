# PLAN — Ronda 16: filtro por géneros en la búsqueda

Base: `main` @ `b225eed`. Valen las reglas de `.agents/PLAN.md` §0: commits **sin** `Co-Authored-By` ni `Claude-Session`; nadie hace merge ni push a `main`. **Sin dependencias nuevas, sin cambios de esquema y sin APIs nuevas**: los géneros salen de AniList, que ya está aprobada.

## 0. Pedido del usuario (2026-12-08)

> «En el searchbar podemos agregar un pequeño icono para los filtros por géneros y que salgan los distintos animes.»

## 1. Contrato C-16

### Géneros permitidos (lista fija, igual en back y front)

`Action, Adventure, Comedy, Drama, Ecchi, Fantasy, Horror, Mahou Shoujo, Mecha, Music, Mystery, Psychological, Romance, Sci-Fi, Slice of Life, Sports, Supernatural, Thriller`

- Es el `GenreCollection` de AniList **sin `Hentai`**.
- Los nombres se muestran **tal cual, en inglés**, igual que las etiquetas de género de la ficha y las tarjetas.

### `GET /api/anime/search?q=&genres=&page=` (abierta a visitantes, como hoy)

- **`q`**: ahora es opcional, pero se exige **`q` o `genres`**. Sin ninguno de los dos → 400 `validation.search.required`. Con `q`, los límites siguen como están.
- **`genres`**: lista separada por comas. Cada valor tiene que estar en la lista fija, sin distinguir mayúsculas; el back lo normaliza al nombre exacto. Máximo **3** géneros, sin repetir. Un género desconocido o más de 3 → 400 `validation.search.genres`.
- **Varios géneros = Y**: el anime tiene que tener todos.
- **Orden**: con `q`, `SEARCH_MATCH` (como hoy); solo con géneros, `POPULARITY_DESC`.
- **Respuesta**: igual que la búsqueda de hoy, con `items` y la paginación de siempre.
- **Caché**: la clave lleva `q`, los géneros ordenados y la página.

### Proveedores

- **`anilist`**:
  - consulta fija con `$genres: [String]` → `media(search: $q, genre_in: $genres, …)`;
  - si falta `q` o `genres`, esa variable va como `null` (AniList ignora un argumento en `null`);
  - el texto de la consulta no depende de la entrada del usuario.
- **`fixture`**: filtra sus datos por géneros (Y) para las pruebas y el E2E.
- **`jikan` y `rapidapi`**: no filtran por género. Con `genres` → **501** `search.genresUnavailable`; sin `genres`, todo sigue como hoy.

### Textos del back

En es y en: `validation.search.genres`, `search.genresUnavailable`.

### Front

- **Botón en la barra de búsqueda (`SearchBar`)**:
  - un icono pequeño de filtros (SVG en línea, «sliders» o embudo) dentro de la barra, junto al botón Buscar;
  - es un `button` con `aria-label` «Filtrar por género» / «Filter by genre», `aria-expanded` y `aria-controls`;
  - si hay géneros elegidos, lleva un contador pequeño.
- **Panel**:
  - se abre debajo de la barra;
  - muestra los géneros como **chips seleccionables** (`button` con `aria-pressed`), con un máximo de 3; al llegar a 3, los demás quedan deshabilitados y aparece el aviso «Máximo 3 géneros»;
  - abajo, los botones «Limpiar» y «Ver resultados».
  - **Cierre**: con Escape, con un clic fuera o al aplicar. Al cerrarse, el foco vuelve al icono.
  - **Móvil (375 px)**: ocupa todo el ancho y no provoca scroll horizontal.
- **Aplicar**: navega a `/buscar?q=…&generos=Action,Drama` (cada parámetro solo si tiene valor). Se puede buscar **solo** por géneros, con el texto vacío.
- **Página de búsqueda (`SearchPage`)**:
  - lee `q` y `generos`;
  - muestra los géneros activos como chips con una × para quitar cada uno;
  - subtítulo: «Resultados para "x"», «Animes de Action + Drama» o los dos juntos;
  - resultados y paginación con `CatalogResults`, como hoy;
  - estados de carga, error y vacío (`Feedback.jsx`), con un texto de vacío propio para géneros;
  - **501**: aviso «El filtro por género no está disponible ahora».
- **Sugerencias**: las de la barra siguen funcionando con el texto como hoy.
- **Temas**: claro y oscuro con los tokens de siempre; chip elegido en el color de acento. Todo texto nuevo va en es y en, con las mismas claves.

## 2. Tareas

| ID | Agente | Qué | Archivos |
|---|---|---|---|
| **BACK-28** | DEV-BACK | Validación (`q` o `genres`, lista fija, máximo 3), `anilist` con `genre_in`, `fixture`, 501 en los demás proveedores, i18n | `server/src/**` |
| **FRONT-27** | DEV-FRONT | Icono y panel de géneros en `SearchBar`, chips en `SearchPage`, estados, i18n y CSS | `client/src/**` |
| **QA-33** | QA | Ver detalle abajo | `server/tests/**`, `client/tests/**`, `e2e/**`, `.agents/reports/qa.md` |
| **LEAD** | Lead | Integrar, probar contra AniList real y hacer el deploy cuando el usuario lo apruebe | `.agents/**`, `CLAUDE.md` |

**QA-33** cubre:
- **Server**:
  - validación: falta `q` y `genres`, género desconocido, más de 3, repetidos, mayúsculas;
  - la consulta usa `genre_in` con variables y `null` para lo que falta, y el orden por popularidad sin `q`;
  - clave de caché;
  - `fixture` filtra con Y;
  - 501 con los demás proveedores;
  - visitante con el cupo por IP.
- **Client**:
  - el panel abre y cierra con Escape, con clic fuera y al aplicar, y el foco vuelve al icono;
  - `aria-pressed`, el máximo de 3 y el contador;
  - la URL que se genera;
  - los chips de `SearchPage` y el quitar con ×;
  - el 501.
- **E2E** con `fixture`:
  - un visitante filtra por un género sin texto y ve resultados;
  - con dos géneros salen menos resultados;
  - quitar un chip actualiza los resultados;
  - móvil a 375 px sin scroll horizontal.

Orden: BACK-28 y FRONT-27 en paralelo, programando contra el contrato. QA-33 empieza cuando estén los dos.

## 3. Terminado

`server: npm test` · `client: npm run lint && npm run build && npx vitest run` · `e2e: npx playwright test` en verde. Reportes ✅ / 🧪 / ⚠️ en `.agents/reports/<agente>.md`.

## 4. Cierre (2026-12-08)

Commits: BACK-28 `bf765a2`, FRONT-27 `53d6136` y QA-33 `16b9074`, integrados en `main`.

Probado contra AniList real en local:
- Sports + Romance → Blue Box, Chihayafuru…
- `sports` en minúsculas se normaliza.
- `naruto` + Action funciona.
- Hentai y 4 géneros → 400.

Desviaciones aceptadas:
- El orden va como variable `$sort`; la consulta sigue siendo fija.
- El botón «Buscar» también aplica los géneros.
- El panel se abre en línea, no flota.

🧪 server 797/797 · client 358/358 · e2e 98/98.

## 5. Ajuste: fila de chips al estilo YouTube (FRONT-28 / QA-34, 2026-12-08)

El usuario eligió cambiar el icono y su panel por **una fila de chips de género debajo de la barra de búsqueda**. Se desliza de lado, siempre está visible y cada toque aplica el filtro. El contrato C-16 del back **no cambia**.

### FRONT-28 (`client/src/**`)

**Qué se quita**
- En `SearchBar`, el icono de filtro, el panel, el contador y «Limpiar» / «Ver resultados».
- En `SearchPage`, la lista de «Géneros activos» con la × (ahora sobra, porque la fila ya marca lo que está elegido). El subtítulo se queda («Animes de A + B», etc.).

**La fila** (en un componente propio, por ejemplo `GenreChips`, que `SearchBar` pinta debajo de la barra, así sale en la portada y en `/buscar`)
- **Contenido:** el primer chip es «Todos» / «All» y después vienen los 18 géneros, en el orden de `lib/genres.js`.
- **Accesibilidad:** el contenedor es `role="group"` con `aria-label` «Géneros» / «Genres». Cada chip es un `button` con `aria-pressed`.
- **Deslizar:** una sola línea con `overflow-x: auto`, `scroll-snap` suave y la barra de scroll oculta, con un degradado de desvanecido en el borde que tiene más contenido.
  - En móvil la fila llega hasta el borde de la pantalla y no provoca scroll horizontal en la página.
  - Desde 720 px, si hay desbordamiento, aparecen flechas ‹ › a los lados, como en YouTube. Son `aria-hidden` y `tabindex=-1`, porque los chips ya se recorren con Tab.

**Cómo funciona un toque**
- **En un género:** lo quita o lo agrega y navega a `/buscar?q=<q actual de la URL, si hay>&generos=…`. Se pueden elegir hasta 3 (lógica Y).
- **Con 3 elegidos:** los demás quedan `disabled` y un `role="status"` pequeño dice «Máximo 3 géneros».
- **Quitar el último género:** si hay `q`, navega a `/buscar?q=…`. Si no hay `q`, a `/buscar` sin parámetros, que muestra su estado vacío de siempre.
- **«Todos»:** está `aria-pressed=true` cuando no hay ningún género elegido. Al pulsarlo se quitan todos los géneros, como en el punto anterior.
- **Al montar:** el chip elegido se desplaza a la vista con `scrollIntoView({ inline: 'nearest' })`, sin mover la página.

**Lo demás**
- Los chips ocupan poco (unos 32 px de alto). El elegido va en el color de acento; «Todos», cuando está activo, va en `--text` sobre `--bg`, como las pestañas «Del momento / Top».
- Debe verse bien en claro y oscuro, a 375 y 1280 px. Las sugerencias de texto de la barra siguen igual.
- Los textos nuevos van en es y en; las claves que ya no se usen se borran de los dos diccionarios.
- `npm run lint && npm run build && npx vitest run`. Las pruebas que dependen del panel viejo (`client/tests/genreFilter.test.jsx`) se van a romper: no las arregles tú, eso lo hace QA-34. Solo dime cuáles fallan.

### QA-34

Reescribir las pruebas del filtro para la fila:
- **Cliente:** la fila con «Todos» activo al inicio; un toque navega con la URL correcta; quitar un género; el máximo de 3 con su status; «Todos» limpia; `q` se conserva.
- **E2E (`genre-filter.spec.js`):** un visitante toca Action y ve 3; agrega Drama y ve 1; toca Drama otra vez y vuelve a ver 3; «Todos» limpia. A 375 px no hay scroll horizontal en la página, y la fila se puede deslizar.

### Cierre del §5 (2026-12-08)

- FRONT-28 `6bc945e`, QA-34 `5bc2292`, Lead `e24d6d7` (flechas centradas en la línea de chips; el aviso solo ocupa espacio cuando aparece).
- 🧪 server 797/797 · client 359/359 · e2e 96/96.
