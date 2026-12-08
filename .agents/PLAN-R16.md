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
