# Reporte DEV-FRONT — Ronda 1

Fecha: 2026-12-03 · Rama: `feat/frontend`, creada desde `5c637c5` (punta de `master`; no existe `main`).
**Integrar desde `feat/frontend`, no desde `agent/front`** (esa rama del plan quedó sin uso).

## Estado

| Tarea | Estado | Commit |
|---|---|---|
| FRONT-01 vite y puerto 5174 | ✅ Completa | `154e0bc` |
| FRONT-02 debounce y Amigos | ✅ Completa | `965fde7` |
| FRONT-03 ErrorBoundary, `useApi`, paginación | ✅ Completa | `25725c6`, `bfa91d5` |
| FRONT-04 menú compacto y a11y | ✅ Completa (sin PR; capturas aparte) | `a42079a` |
| FRONT-05 exportación y enlaces públicos | ⚠️ Front completo; falta BACK-05 (B-3) | `8030727`, `0550ea5` |

En cada commit: `npm run lint` y `npm run build` sin errores. No hay pruebas de frontend (H-19). Las pruebas del servidor no se corrieron aquí: no se tocó nada de `server/`.

**Cómo se verificó:** en Chrome, contra un servidor simulado fuera del repo que sirve `client/dist` e imita `/api` (incluidos C-1 y C-2). **Nada se probó contra el backend real**, ni en Firefox o Safari.

## Pendiente y bloqueos

### B-1 y B-2 · Resueltos
El usuario autorizó los dos cambios: `ErrorBoundary` envuelve la app en `main.jsx` y la ruta pública `/compartida/:token` está en `App.jsx`. Ambos se comprobaron en la app compilada. Cada uno va en un commit aparte porque no se reescribe el historial.

**Integrar FRONT-05 junto con BACK-05 o después:** sin ese backend, exportar y los enlaces públicos solo muestran error. FRONT-01 a 04 se pueden integrar ya (para dejar fuera FRONT-05: no tomar `8030727` ni `0550ea5`).

### B-3 · BACK-05 no existe todavía (FRONT-05)
Exportar y enlaces públicos llaman a C-1 y C-2 tal cual; sin backend muestran error. Hay `TODO(BACK-05)` en `ExportMenu.jsx`, `ShareLinksPanel.jsx` y `SharedListPage.jsx`. Falta probar contra el backend real: descarga, tildes en Excel y enlace en ventana privada.

### B-4 · Referencias al puerto 5173 en archivos ajenos
- Lead: `README.md:50` y `README.md:53`.
- DEV-BACK: `server/.env.example:3` (`CLIENT_ORIGIN`) y `server/src/config.js:31`.

Con el proxy de Vite no rompe nada; solo afectaría a quien llame al backend sin proxy.

## Decisiones tomadas

- **FRONT-01:** vite 8.3.8 y no 8.4.1: corrige la vulnerabilidad sin salir de 8.3.x. `npm audit`: 0.
- **FRONT-02:** cada buscador conserva sus valores (anime 3 letras/500 ms, personas 2/350). «Solicitudes recibidas» y «enviadas» ahora se ven siempre, para tener carga, error y vacío; si falla la petición, las dos muestran el error.
- **FRONT-03:** `MyListPage.jsx` no necesitó cambios. `FirstPageLink` se exporta desde `CatalogResults.jsx` y también lo usa `NewsPage`. Aparece además con el 400 de páginas mayores que 1000.
- **FRONT-04:** el menú compacto actúa por debajo de 900 px, con y sin sesión.
- **FRONT-05:** `api/client.js` separa una función `request()` común a `api()` y a la nueva `downloadFile()`. El panel de enlaces va plegado y pide la lista solo al abrirlo.

## Cómo probar a mano

Preparación: `cd client && npm install`. Hace falta el backend en `:3000` (con `server/.env`). `npm run dev` abre en `http://localhost:5174`; si el puerto está ocupado, falla a propósito (`strictPort`). Usa dos cuentas, A y B.

**FRONT-01**
1. `npm audit` → 0 vulnerabilidades.
2. `npm run dev` → levanta en 5174 (aquí no se pudo ver arrancar: otro vite ocupaba el puerto).

**FRONT-02**
1. B envía solicitud a A.
2. A, en `/amigos`, busca a B (aparece «Aceptar»).
3. A acepta desde «Solicitudes recibidas» → el resultado de búsqueda pasa a «Comparar gustos» sin recargar.
4. Con el backend apagado, buscar → error con «Reintentar»; encenderlo y reintentar.
5. En `/`, escribir 3 letras → aparecen sugerencias.

**FRONT-03**
1. `/noticias?pagina=999`, `/?pagina=999` y `/buscar?q=naruto&pagina=999` → «Ir a la primera página»; en la búsqueda conserva `q`.
2. En `/mi-lista`, con red lenta (DevTools), cambiar un estado y pasar enseguida a otra pestaña → los contadores no se descuadran.
3. Para ver el `ErrorBoundary`: en DevTools, sustituir la respuesta de `/api/me/list` por `{}` (Network → Override content) y recargar → «Algo salió mal» con «Recargar».

**FRONT-04**
1. A 375 px: la barra ocupa una fila.
2. Tab hasta «Menú», Enter, Tab entre enlaces, Esc → se cierra y el foco vuelve al botón.
3. Elegir un enlace → se cierra; «atrás» no lo reabre.
4. A 900 px o más: barra como antes, sin botón.
5. En «Comparar gustos», cada porcentaje lleva su explicación visible.

**FRONT-05** (tras BACK-05)
1. En `/mi-lista`, exportar CSV y JSON, de la pestaña y de toda la lista → nombre `animestack-<usuario>-<fecha>`.
2. Abrir «Enlaces públicos», crear uno, copiarlo y abrirlo en una ventana privada.
3. Revocarlo y recargar la ventana privada → «Este enlace no existe o fue revocado».

---

# Ronda 2

Fecha: 2026-12-03 · Rama: `feat/frontend` (`git merge --ff-only master` desde `fe830ab`). Plan: `.agents/PLAN-R2.md`.

| Tarea | Estado | Commit |
|---|---|---|
| FRONT-09 infraestructura de pruebas | ✅ (ya integrada en `master`) | `716d45c` |
| FRONT-06 exportación contra el backend real | ✅ | `f974b1c` |
| FRONT-07 carga diferida y CSS por zonas | ✅ | `92c00e3` |
| FRONT-08 regla de usuario, clave de tema, exports | ✅ | `3c8e6fd` |

`npm run lint`, `npm run build` y `npm test` en verde antes de cada commit. En mi rama no hay pruebas (`passWithNoTests`); además corrí sobre el código final una copia temporal de `client/tests` de `master`: 27/27. `git merge-tree` contra `master` (`016adfc`): sin conflictos.

## FRONT-09

- `npm test` = `vitest run`, entorno `jsdom`, pruebas en `client/tests/**/*.test.{js,jsx}`, `tests/setup.js` obligatorio (es de QA).
- Sin `globals`: cada suite o el setup debe llamar a `afterEach(cleanup)`.
- `@testing-library/dom` entra como peer en el lockfile; no está listado en `package.json`.

## FRONT-06

Backend real con `CATALOG_PROVIDER=fixture` y `animestack_test`, front en `:5199`. Se quitaron los tres `TODO(BACK-05)`; no hubo nada que corregir.

| Navegador | Resultado |
|---|---|
| Chrome 158 | 31/31 |
| Firefox 159 | 31/31 |

Cubre descargas CSV/JSON (nombre, BOM, filtro, escapado, forma de C-1), crear, copiar y pegar, revocar, ventana sin sesión a 375 px, token inválido y límite de 10 enlaces.

- El CSV abre en Excel con tildes, ñ, comas y comillas correctas. **Aviso:** este equipo usa `,` como separador de listas; en un Excel configurado con `;` saldría todo en una columna (C-1 fija la coma).
- El catálogo `fixture` no trae tildes: se cambió en `animestack_test` el título guardado del usuario de la prueba.
- Se instaló Playwright 1.65.2 y `@playwright/test` fuera del repo (scratchpad) y su Firefox en `%LOCALAPPDATA%\ms-playwright`.
- Safari no se probó.

## FRONT-07

- Las 12 páginas usan `React.lazy` con `<Suspense fallback={<Loader />}>`. JS principal: 323 → 271 kB, más un archivo por página.
- `App.css` borrado (autorizado) y repartido en `client/src/styles/`: `layout`, `catalog`, `news`, `theme`, `friends`, `export`, `profile`. El orden de importación de `App.jsx` es parte de la cascada.
- `theme.css` (botón de tema y barra fija) no está dentro de `layout.css` porque sobrescribe reglas de catálogo y noticias.
- `main.jsx` no necesitó cambios.

**Sin diferencias visuales:** 65 vistas a 375 y 1280 px, claro y oscuro: 0 diferencias de estilos calculados. Solo difiere la captura del menú móvil, por el texto «hace N minutos» (en esa vista el reloj no estaba fijado; también difiere entre dos pasadas sin cambios).

Capturas: [1280 px](front-07/antes-despues-1280.jpg) · [375 px](front-07/antes-despues-375.jpg).

**E2E:** copia de los specs fuera del repo, contra `:5199` y `:3200`, no con `e2e/playwright.config.js`. 2/2 en desarrollo y 2/2 sobre el build; tras FRONT-08, los specs actuales de `master` (listas y exportación): 4/4. Falta la pasada oficial de QA o del Lead al integrar. El backend usado se arrancó antes de que `master` avanzara a `016adfc`.

## FRONT-08

- `lib/validation.js`: los caracteres permitidos se definen una vez; de ahí salen `USERNAME_RE` y `USERNAME_PARTIAL_RE` (búsqueda de Amigos).
- `lib/theme.js`: `THEME_STORAGE_KEY`; `index.html` la repite con un comentario.
- `AnimeCard` y `ApiError` ya no se exportan (nadie los importaba).
- Comprobado en Chrome 10/10: validación en registro y perfil, búsqueda de amigos y tema tras recargar.

## Bloqueos y avisos

- Ningún bloqueo.
- Lead: `CLAUDE.md:7` todavía menciona `App.css`.

## Cómo probar a mano

1. **FRONT-06:** en `/mi-lista`, los pasos de FRONT-05 de la ronda 1.
2. **FRONT-07:** `cd client && npm run build` → varios archivos JS. En la app, cambiar de página con red lenta (DevTools) y recargar en `/noticias` → se ve «Cargando».
3. **FRONT-08:** en `/registro`, el usuario `a b` se rechaza; en `/amigos`, buscar con espacios no consulta; cambiar el tema y recargar → se conserva.

---

# Ronda 3

Fecha: 2026-12-03 · Rama: `feat/frontend` (`git merge --ff-only master` desde `660796e`). Plan: `.agents/PLAN-R3.md`.

| Tarea | Estado | Commit |
|---|---|---|
| FRONT-10 separador del CSV según la región | ✅ front; falta verlo con BACK-11 | `516dcfc` |
| FRONT-11 aviso dentro de `<main>` si falla una página (R2-F1) | ✅ | `cefa95d` |

`npm run lint`, `npm run build` y `npm test` (32/32, las pruebas existentes; las nuevas son QA-12) en verde. No corrí el E2E: en la ronda 3 lo corre el Lead.

## FRONT-10

- `lib/csv.js`: `csvSeparator(locale = navigator.language)`. `ExportMenu` añade `sep=semicolon` solo en CSV y solo cuando aplica.
- Valores comprobados: `es-ES`, `es-AR`, `de-DE`, `fr-FR`, `pt-BR`, `es` → `semicolon`; `en-US`, `es-MX`, `es-419`, `ja-JP`, locale inválido o vacío → `comma`.
- En Chrome y Firefox, con el backend real: `es-ES` y `es-AR` piden `?format=csv&status=watched&sep=semicolon`; `en-US` y `es-MX` no mandan `sep`; JSON nunca lo manda.

**Pendiente al integrar:** el backend de `660796e` no rechaza `sep` con un 400, lo ignora y responde 200 **con comas**. No se ha visto un CSV con `;` ni abierto en un Excel en español (el de este equipo usa `,`).

**Límite:** se mira el idioma del navegador, pero Excel usa la configuración regional de Windows. Si no coinciden (navegador en inglés en un Windows en español, o al revés), el CSV puede salir en una sola columna.

## FRONT-11

- `ErrorBoundary` acepta `fallback` y `resetKey`, opcionales: el boundary raíz se comporta igual.
- `App.jsx`: boundary dentro de `<main>`, alrededor del `Suspense`, con `resetKey={pathname}`. Cambiar solo la query (`?estado=…`) no lo reinicia.
- Mensaje: «No se pudo mostrar la página. Revisa tu conexión y vuelve a intentarlo.» con «Reintentar» (recarga).

**Verificado** sobre el build, con la red cortada, a 1280 y 375 px: Chrome 16/16 y Firefox 16/16. Con red de vuelta otra ruta carga; la página que falló sigue fallando hasta pulsar «Reintentar» (React guarda el fallo de la descarga). Si se pulsa todavía sin red, el navegador muestra su propia página de error.

## Bloqueos

Ninguno.

## Cómo probar a mano

1. **FRONT-10:** con el navegador en español de España y BACK-11 integrado, exportar CSV en `/mi-lista` → en la pestaña Red, `sep=semicolon`; abrir en Excel → columnas separadas. Con inglés (EE. UU.), sin `sep`.
2. **FRONT-11:** `npm run build && npm run preview`, entrar, DevTools → Network → Offline, pulsar «Noticias» → aviso con la barra visible. Volver a Online, pulsar «Amigos» → carga.

---

# Ronda 4

Fecha: 2026-12-04 · Rama: `feat/frontend` (`git merge --ff-only main` desde `d9920ca`). Plan: `.agents/PLAN-R4.md`.

## FRONT-12: títulos en inglés

- `lib/titles.js`: `displayTitle`, `originalTitle` (japonés, solo si hay inglés y es distinto) y `compareByTitle`. `components/OriginalTitle.jsx` pinta el subtítulo.
- Aplicado en: tarjetas de catálogo y búsqueda, sugerencias del buscador, ficha (título, `alt` y tráiler), Mi lista y su confirmación de «Quitar», perfiles, lista compartida y comparación (recomendaciones y en común).
- En la ficha el japonés se ve completo (puede ocupar varias líneas); en las demás vistas va en una línea con «…».
- La comparación se reordena en el front por el nombre visible. BACK-17 (`dfee486`) ya ordena igual, así que es redundante.

**Verificado:** lint, build y `npm test` 55/55. Sobre el build, con la API simulada (nombres largos, sin inglés e idénticos), Chrome y Firefox a 375 y 1280 px: sin scroll horizontal, subtítulos dentro de su caja, columnas iguales; 0 fallos.

**No verificado:** contra el backend de BACK-17. El catálogo `fixture` usa el mismo nombre en inglés y japonés, así que con él no aparece ningún subtítulo.

**Cómo probar a mano:** con un catálogo real y BACK-17, abrir `/` y `/mi-lista`: nombre en inglés y debajo, en gris, el japonés. Los animes sin inglés muestran solo el japonés.

---

# Ronda 5

Fecha: 2026-12-04 · Rama: `feat/frontend` (`git merge --ff-only main` desde `24a8ab7`). Plan: `.agents/PLAN-R5.md`.

| Tarea | Estado | Commit |
|---|---|---|
| FRONT-13 infraestructura de idioma | ✅ | `37f2770` |
| FRONT-14 traducción de vistas y componentes | ✅ | `cbcb103` |

Sin dependencias nuevas. Pendientes y bloqueos del front: ninguno.

## FRONT-13

- `i18n/language.js` (detección C-5 y guardado), `i18n/translate.js` (interpolación `{nombre}`), `context/LanguageContext.jsx` (`useI18n`, `useT`, `<html lang>`, `<title>`), `components/LanguageSelector.jsx` junto al botón de tema.
- `api/client.js` manda `Accept-Language` en todas las peticiones, descargas incluidas.
- Fechas, números y tiempos relativos con `Intl` en el idioma activo.
- Si el idioma se cambia en otra pestaña, las demás lo toman.

## FRONT-14

- `i18n/es.js` e `i18n/en.js`: 290 claves cada uno, mismas claves y variables. Los estados en inglés son «Watched», «Watching», «Plan to watch» y «Dropped», igual que en los mensajes de BACK-18 (`bc220f3`).
- Los textos en español no cambian; el único nuevo es la etiqueta del selector («Idioma»).

**Verificado:** lint, build y `npm test` 69/69; ninguna prueba de QA falló. Paridad de diccionarios sin claves que falten ni sobren. Sobre el build, con la API simulada, Chrome y Firefox, es y en, 375 y 1280 px, 16 vistas: sin scroll horizontal, sin textos del otro idioma, sin claves sin traducir y sin botones cortados. También el recortador de avatar a 375 px y el cambio de idioma con errores de formulario a la vista.

**No verificado:** contra el backend de BACK-18. No corrí el E2E.

## Para QA y el Lead

- Sin `LanguageProvider` la interfaz sale en español (por eso las pruebas actuales siguen en verde). Para probar componentes en inglés: envolver en `LanguageProvider` y poner `localStorage.animestack_lang = 'en'` o simular `navigator.languages`. `Accept-Language` usa el idioma detectado aunque no haya proveedor.
- En español las notas del catálogo salen con coma («8,50»), por `Intl`.
- `STATUSES` ya no tiene `label` (usar `statusLabel(valor, t)`); `formatRelative(iso, lang, now)`; `SearchBar` ya no exporta `SEARCH_TIP`.
- El E2E usa `es-ES` por defecto.
- El `<title>` es «AnimeStack» en los dos idiomas. No añadí títulos por página.
- El separador del CSV sigue saliendo del idioma del navegador, no del selector.
- Los mensajes del servidor ya visibles quedan en el idioma anterior hasta la siguiente petición.
- Sin traducir (externo): nombres de anime, géneros, sinopsis y noticias.
- Por debajo de 900 px el selector está dentro del menú, como el botón de tema.

## Cómo probar a mano

1. Navegador en español → la app sale en español; en cualquier otro idioma (sin `animestack_lang` guardado) → en inglés.
2. Pulsar «EN» / «ES» junto al botón de tema y recargar → se conserva.
3. DevTools → Network: las peticiones a `/api/*` llevan `Accept-Language`, también al exportar CSV o JSON.
4. A 375 px, recorrer las vistas en los dos idiomas.

---

# Ronda 6

Fecha: 2026-12-04 · Rama: `feat/frontend` (`git merge --ff-only main` desde `d7b47e3`). Plan: `.agents/PLAN-R6.md`.

## FRONT-15: etiqueta de estado de emisión (`dd5aa4d`)

- `components/AiringBadge.jsx`: lee `airingStatus` (C-6). Con `null`, ausente o un valor desconocido no pinta nada. Clases `airing-badge` y `airing-airing | airing-finished | airing-upcoming`.
- En las tarjetas del catálogo (`AnimeGrid`, debajo de tipo y episodios) y en la ficha (debajo del título). Mi lista y los perfiles no cambian.
- Textos: las claves `airing.*` que ya existían en es/en. Colores en `catalog.css`, claro y oscuro.

**Verificado:** lint, build y client tests 109/109. Sobre el build, con la API simulada, Chrome y Firefox, es y en, claro y oscuro, 320, 375 y 1280 px: 0 fallos. Contraste en claro 6,49 / 7,56 / 6,37 y en oscuro 9,57 / 8,71 / 9,32 (verde / gris / ámbar). La etiqueta no tapa imagen, título ni meta, y no hay scroll horizontal.

**No verificado:** contra el backend de BACK-19. No corrí el E2E.

**Avisos:**
- En este worktree no está instalado `server/node_modules`, y `client/tests/english.test.jsx` importa validadores del servidor (`zod`): con `npm test` esa suite no carga. La corrí con una config temporal fuera del repo que apunta a la copia de `zod` del checkout principal; no instalé nada.
- Por decisión del Lead, la ficha ya no muestra «Estado» en «Información»: lo reemplaza la etiqueta. Se quitan `formatAiring` y la clave `detail.status`. Hasta que entre BACK-19 (`airingStatus`), la ficha no muestra el estado de emisión.

**Cómo probar a mano:** con BACK-19, abrir `/`, buscar un anime y entrar en su ficha → etiqueta verde, gris o ámbar con su texto; cambiar de tema y de idioma.

---

# Ronda 7

Fecha: 2026-12-04 · Rama: `feat/frontend` (`git merge --ff-only main` desde `f7f00d9`). Plan: `.agents/PLAN-R7.md`.

## FRONT-16: quitar la exportación CSV/JSON (`981eb53`)

- Borrados `components/ExportMenu.jsx` y `lib/csv.js`; `MyListPage` ya no lo usa.
- `styles/export.css` pasa a `styles/share.css`, sin las reglas de `.export-menu`. Los estilos de compartir no cambian.
- Quitados `downloadFile` de `api/client.js` y las claves `export.*` y `error.download` (esta solo la usaba la descarga) de es/en. Quedan 284 claves en cada idioma.

**Verificado:** lint y build. Client tests: 112 pasan y fallan los 3 archivos previstos (`ExportMenu.test.jsx` y `csv.test.js` no cargan; en `language.test.jsx`, el caso de `downloadFile`), que ajusta QA-22. Mi lista sobre el build, con la API simulada, Chrome y Firefox, es y en, claro y oscuro, 375 y 1280 px, con el panel de compartir cerrado y abierto: 0 fallos.

**No verificado:** contra el backend de BACK-20. No corrí el E2E.

**Pendiente de QA:** `Accept-Language` en descargas ya no aplica.

**Cómo probar a mano:** abrir `/mi-lista`: bajo las pestañas solo está «Enlaces públicos»; crear, copiar y revocar un enlace funcionan como antes.

---

# Ronda 8

Fecha: 2026-12-04 · Rama: `feat/frontend` (`git merge --ff-only main` desde `e0e4afd`). Plan: `.agents/PLAN-R8.md`.

## FRONT-17: puntuar con 5 estrellas (`29b8f08`)

- `components/StarRating.jsx` sustituye al `<select>` de `EntryEditor` (C-7). Cada estrella lleva `data-fill="full|half|empty"`; el texto está en `.star-rating-value`.
- Mientras guarda se ve ya el valor nuevo, deshabilitado; si falla, vuelve al anterior.
- Con teclado, al deshabilitarse el grupo el navegador quita el foco; se devuelve a la opción elegida para poder seguir con las flechas.
- Textos nuevos `entry.oneStar`, `entry.stars`, `entry.clearScore`; en inglés `entry.score` pasa de «Score» a «Rating». `SCORES` borrado.

**Verificado:** lint, build y client tests 114/114. Sobre el build, con la API simulada, Chrome y Firefox: clic en las 10 mitades, repetir no borra, previsualización, «Quitar nota», teclado (Tab, espacio, flechas, foco), error, toque, es/en, claro/oscuro, 320/375/1280 en Mi lista y en la ficha: 0 fallos. Contraste en claro 5,02 (estrella llena) y 6,09 (vacía y texto); en oscuro 10,21 y 7,31.

**No verificado:** contra el backend real, lector de pantalla ni Safari. No corrí el E2E.

**Aviso:** a 320 px en Mi lista no caben 5 estrellas de 40 px: se quedan en 36 px de ancho (cada mitad 18 px, 40 de alto). A 375 px y en la ficha miden 40.

**Cómo probar a mano:** en `/mi-lista`, con un anime que no sea «Quiero ver»: clic en la mitad izquierda de la cuarta estrella → «3,5 / 5»; recargar → se mantiene; «Quitar nota» → «Sin puntuar». Con Tab y las flechas, subir y bajar de media en media.

---

# Ronda 9

Fecha: 2026-12-07 · Rama: `feat/frontend` (`git merge --ff-only main` desde `364a49f`). Plan: `.agents/PLAN-R9.md` (contrato C-8).

## FRONT-18: tokens, fuentes, barra, ficha, catálogo y noticias (`8763848`)

- **Tokens** en `index.css`: claro «Bento» (`--bg #f2f1ee`, bloques blancos de radio 22) y oscuro «Póster» (`--bg #100e1a`, superficies de cristal con `backdrop-filter`). Los nombres antiguos (`--primary`, `--primary-text`, `--on-primary`, `--brand-red`) siguen como alias de `--accent*`.
- **Fuentes autoalojadas** (sin CDN) en `client/public/fonts/`: Bricolage Grotesque (700/800) y Onest (400/600), variables, `latin` y `latin-ext` con `unicode-range` y `font-display: swap`. Preload con `crossorigin` de las dos `latin` en `index.html`. Licencias OFL de las dos familias en `LICENSE-OFL.txt`.
- **Barra:** en claro, barra plana con enlaces en píldora; en oscuro, píldora de cristal flotante. Sticky solo desde 900 px (en móvil sigue en el flujo).
- **Ficha** en bloques (título, MyAnimeList, Mi lista, sinopsis, datos, tráiler, noticias). En oscuro, la portada desenfocada va detrás (`.anime-backdrop`, `aria-hidden`, `alt=""`; no se pinta en claro ni con `prefers-reduced-transparency`). «Mi lista» es un bloque de tinta en claro y de cristal con tinte en oscuro, con barra de progreso de episodios.
- **Catálogo:** tarjetas como bloque en claro y portada sola en oscuro; pestañas y buscador en píldora.
- **Noticias:** sin degradados, categorías en minúscula, «Ver todas» / «See all» sin flecha (`news.seeAll`).

### Tabla de contrastes (WCAG, medida con los valores de los tokens)

Texto: mínimo 4,5:1. Elementos de interfaz (bordes de campo, estrellas): mínimo 3:1.

| Par | Ratio |
|---|---|
| CLARO texto `#16151a` / `#fff` | 18,16 |
| CLARO texto / fondo `#f2f1ee` | 16,08 |
| CLARO atenuado `#6c6a72` / `#fff` | 5,33 |
| CLARO atenuado / fondo `#f2f1ee` | 4,72 |
| CLARO acento-texto `#be123c` / `#fff` | 6,29 |
| CLARO acento-texto / fondo `#f2f1ee` | 5,56 |
| CLARO botón: blanco / `#e11d48` | 4,70 |
| CLARO borde de campo `#8a8791` / `#fff` (UI) | 3,53 |
| CLARO borde de campo / campo `#f7f6f3` (UI) | 3,26 |
| CLARO peligro `#c0262d` / `#fdecec` | 5,17 |
| CLARO estrella `#b45309` / `#fff` (UI) | 5,02 |
| CLARO bloque tinta: `#fff` / `#16151a` | 18,16 |
| CLARO bloque tinta: atenuado `#c9c7d1` | 10,87 |
| CLARO bloque tinta: acento `#ff8a95` | 8,06 |
| CLARO bloque tinta: estrella `#fbbf24` (UI) | 10,88 |
| CLARO bloque tinta: borde `#8e8ba3` (UI) | 5,51 |
| OSCURO texto `#f5f4fa` / fondo `#100e1a` | 17,46 |
| OSCURO texto / cristal `#1e1c28` | 15,34 |
| OSCURO atenuado `#b9b6cc` / fondo | 9,66 |
| OSCURO atenuado / cristal | 8,49 |
| OSCURO atenuado / cristal doble `#2c2a35` | 7,13 |
| OSCURO acento `#ff4d5e` / fondo | 5,89 |
| OSCURO acento / cristal | 5,17 |
| OSCURO botón: `#16151a` / `#ff4d5e` | 5,60 |
| OSCURO botón hover `#16151a` / `#ff7280` | 6,89 |
| OSCURO borde de campo `#7c7a94` / fondo (UI) | 4,61 |
| OSCURO peligro `#ff8a95` / `#3a1a1f` | 6,92 |
| OSCURO estrella `#ffd166` / cristal (UI) | 11,63 |
| Insignias de categoría (peor caso de las 12) claro / oscuro | 6,77 / 5,86 |
| Avatar: blanco sobre `hsl(h 65% 30%)` (peor tono, 160) | 5,02 |

Como pedía el Lead, el blanco sobre `#ff4d5e` no llega a 4,5 (≈3,0): en oscuro los botones con acento llevan texto oscuro (`--on-accent #16151a`, 5,60). En claro el blanco sobre `#e11d48` da 4,70.

Además de la tabla de tokens, un escáner dentro del navegador compara el color de cada texto visible con su fondo compuesto (capas de cristal incluidas): 0 textos bajo AA en Explorar, Top, ficha y Noticias, en Chrome y Firefox, es/en, claro/oscuro, 320/375/1280 px, también con un póster blanco en la ficha oscura. Encontró dos fallos reales que ya están corregidos: el bloque «Mi lista» en claro quedaba blanco sobre blanco (`background: var(--text)` con `--text` redefinido dentro de la misma regla) y las tarjetas de noticias de la ficha en oscuro daban 4,38:1 por apilar dos capas de cristal.

Las insignias de categoría de QA (`#847eed` sobre `#21234f`, 4,36:1 en oscuro) quedan resueltas: el texto pasa a `color-mix(accent 55%, tinta)`.

### Peso de las fuentes

| Archivo | Bytes |
|---|---|
| `bricolage-grotesque-latin.woff2` | 41.344 |
| `bricolage-grotesque-latin-ext.woff2` | 18.668 |
| `onest-latin.woff2` | 33.760 |
| `onest-latin-ext.woff2` | 28.452 |
| Total woff2 | 122.224 (≈ 119 KB) |
| `LICENSE-OFL.txt` | 8.843 |

El navegador solo descarga las `latin-ext` si la página lleva caracteres de ese rango; con el preload, el arranque pide 75.104 bytes (las dos `latin`).

## FRONT-19: resto de pantallas y esqueletos de carga (`1a11969`)

- **Pantallas con el sistema nuevo:** Mi lista (filas en bloque, panel de enlaces), perfil propio y ajeno (cabecera, ajustes, lista), lista compartida, Amigos, Comparar gustos, inicio de sesión, registro, 404 y el recortador de avatar. Bloques de radio 22, bordes de campo con `--control-border`, píldoras, y los bloques de Amigos/Perfil/Comparar entran en el grupo de bloques de `theme.css` (borde y, en oscuro, cristal). El medidor de compatibilidad usa `--surface-solid` por dentro (con el cristal translúcido se veía el relleno cónico a través).
- **Avatares:** el fondo de la inicial baja a 30 % de luminosidad (blanco sobre 52 % daba 1,89:1 en verdes).
- **Esqueletos** (`components/Skeletons.jsx`, `styles/skeleton.css`): catálogo, lista compartida (cuadrícula de tarjetas), ficha (bloques), Mi lista (filas), cabecera y lista del perfil. Cada uno es un `role="status"` con el texto de carga de siempre (mismas claves `*.loading`) oculto a la vista y el dibujo con `aria-hidden`. Usan las clases reales (`anime-grid`, `anime-card-cover`, `my-list-item`…), así que la cuadrícula y las portadas ocupan lo mismo que el contenido. El brillo solo se anima sin `prefers-reduced-motion`.
- **El spinner se queda** en: comprobación de sesión, `Suspense` de rutas, búsqueda de amigos, panel de enlaces, comparación, amigos y los controles de lista de la ficha.


### Correcciones tras la revisión de QA (`7827b86`)

- **R9-Q1:** el fondo de `.cover-placeholder` pasa de `--border` a una mezcla más clara (`--border` 55 % sobre `--surface-solid`). «Sin imagen» da 4,63:1 en claro (`#6c6a72` sobre `#f0efec`) y 6,09:1 en oscuro (`#b9b6cc` sobre `#363542`).
- **R9-Q2:** el bloque «Mi lista» en oscuro tenía base de cristal y, con un póster claro detrás, el fondo subía y «Quitar nota» bajaba de 4,5:1. Ahora la base es opaca (`--surface-solid` + el tinte rojo, fondo fijo ≈ `#3e232f`, el peor tramo) y los enlaces de acento dentro de ese bloque usan `#ff8a95`: 6,27:1, sin depender del póster. El rojo `#ff4d5e` daba 4,35:1 sobre ese fondo.
- **R9-Q5:** «en MyAnimeList» pasa a «Nota en MyAnimeList» / «MyAnimeList score» (misma clave `detail.onMal`).
- **Mi escáner no veía los degradados de fondo** (por eso no detectó R9-Q2) ni las portadas sin imagen (mis datos simulados siempre llevaban imagen). Ya compone la capa de degradado y se pasó también con portadas vacías. 0 fallos en Chrome y Firefox con póster oscuro, póster blanco y sin imagen.
- Avatares (INFO de QA): ya estaban corregidos en `1a11969` (30 % de luminosidad, 5,02:1).

## Verificado

- Lint, build y client tests 149/149 en verde en cada punta. Sin cambios de dependencias, esquema ni servidor.
- Sobre el build, con la API simulada, Chrome y Firefox (Firefox sin 320 px): 9 pantallas en FRONT-19 y 4 en FRONT-18, es/en, claro/oscuro, 320/375/1280 px: sin scroll horizontal, 0 textos bajo AA, 0 errores de página.
- Esqueletos con la API lenta (1,5 s), en 3 combinaciones de idioma/tema/ancho y en Chrome y Firefox: aparecen, anuncian «Cargando…»/«Loading…», sin spinner en las pantallas que los llevan, sin desbordar.
- Nombres accesibles y roles sin cambios; no toqué `client/tests`, `server/tests` ni `e2e`.

## No verificado

- Contra el backend real, lector de pantalla ni Safari. No corrí el E2E.
- `prefers-reduced-transparency` (fondos opacos y ficha sin portada) y `prefers-reduced-motion`: están en el CSS pero no los probé con la opción activada.

## Avisos

- La barra solo es sticky desde 900 px; en móvil sigue en el flujo, a propósito (la píldora flotante tapa el contenido en pantallas bajas).
- A 375 px las pestañas de estado de Mi lista se desplazan en horizontal dentro de su contenedor (el documento no desborda).
- En la ficha, el bloque «MyAnimeList» se estira hasta la altura de «Mi lista»: queda aire dentro; es consecuencia de la rejilla de C-8.

## Cómo probar a mano

1. `cd client && npm run build && npm run preview`. Cambiar entre claro y oscuro con el botón de la barra y entre ES y EN.
2. Ficha `/anime/:id`: en oscuro se ve la portada desenfocada detrás y en claro no; «Mi lista» es oscuro en claro.
3. Con DevTools → Network → «Slow 3G»: ver los esqueletos en catálogo, ficha, `/mi-lista`, `/u/:usuario` y `/compartida/:token`.
4. Con `prefers-reduced-motion` en DevTools → Rendering: los esqueletos no se animan. Con `prefers-reduced-transparency`: los bloques de cristal pasan a opacos y la ficha pierde la portada de fondo.


---

## FRONT-20: resplandor del póster y bloque de MyAnimeList (ronda 9, retoques)

- **R9-L1:** en oscuro, `.anime-backdrop` pasa de caja absoluta dentro del artículo (de ahí la banda a ~55 px y los bordes en x≈40 y x≈1240) a `position: fixed` a todo el ancho de la ventana, detrás de la página y bajo la barra. Más color: `blur(70px) saturate(1.9)`, opacidad 0,8, sin el degradado oscuro encima. Se desvanece por los lados y hacia abajo con `mask-image` radial (`ellipse 56% 100% at 50% 0%`), sin cortes. Sigue siendo decorativo (`aria-hidden`), solo en oscuro y se oculta con `prefers-reduced-transparency`.
- **Contraste con el resplandor más fuerte:** los bloques de la ficha en oscuro tienen una base casi opaca (`--surface-solid` al 78 %). Medido sobre píxeles reales (texto invisible, mayor contraste de cada rectángulo de texto frente al fondo, 57 textos a 1280 px y 48 a 375 px) con cuatro pósters extremos: verde-azul tipo Frieren, blanco, amarillo saturado y magenta-naranja. 0 textos bajo AA.
- **Dos fallos que salieron de esa medida y están corregidos:** la píldora de la barra en oscuro era cristal puro (blanco al 8 %) y el texto de la barra bajaba a 1,0–2,6:1 sobre un resplandor claro; ahora lleva base casi opaca (`--surface-solid` al 82 %). Y en móvil la barra no estaba posicionada, así que el resplandor fijo (dentro del contexto de apilamiento de la ficha) se pintaba encima de ella; ahora `.navbar` tiene `position: relative; z-index: 40`.
- **R9-L2:** el bloque «Nota en MyAnimeList» queda con el contenido arriba y lleva dentro los datos (tipo, episodios, temporada, duración, ranking) como `dl.facts`, con `aria-label` = «Datos» / «Details» (clave `detail.facts`). La sección «Datos» de abajo y la línea «TV · N eps» (que repetía tipo y episodios) desaparecen. Mismos textos y claves i18n. Esqueleto de la ficha ajustado.
- **Verificado:** lint, build y client tests 180/180. Chrome (1280 y 375 px, es/en, claro y oscuro) y Firefox (1280): sin scroll horizontal; menú móvil abierto sobre el resplandor; repetí los escaneos de FRONT-18 y FRONT-19 (13 pantallas, es/en, claro/oscuro, 320/375/1280): 0 fallos.
- **No verificado:** E2E, backend real, Safari, portadas reales de producción (usé gradientes sintéticos).

### Correcciones tras la revisión de QA (FRONT-20)

- **R9-L3:** con `prefers-reduced-transparency`, los bloques de la ficha en oscuro (título, MyAnimeList, secciones) usan `background: var(--surface-solid)`. La regla va después de la de `color-mix` para que gane.
- **R9-L4:** el selector pasa a `section:not(.list-controls)`, así «Mi lista» en oscuro recupera el tinte del acento y la base opaca de R9-Q2 (comprobado en el navegador: `linear-gradient(rgba(255,77,94,.14) …)` sobre `rgb(27 25 40)`).
- **R9-L5:** «Datos» / «Details» vuelve a ser un `<h2>` real (clave `detail.facts`) dentro del bloque MyAnimeList, con filete encima y tamaño discreto; se quitó el `aria-label` del `<dl>`. Orden de títulos: h1, h2 Datos, h2 Mi lista, h2 Sinopsis, h2 Tráiler, h2 Noticias relacionadas.
- Lint, build y 180 tests del cliente en verde; contraste sobre píxeles con los 4 pósters extremos a 1280 y 375 px: 0 fallos. No pude activar `prefers-reduced-transparency` en el navegador de pruebas: la regla está en el CSS pero no la vi funcionando.


---

# Ronda 10

Fecha: 2026-12-07 · Rama: `feat/frontend` (`git merge --ff-only main` desde `126a633` hasta `d9c157f`). Plan: `.agents/PLAN-R10.md` (contrato C-9).

## FRONT-21: recuperar la contraseña

- **Login:** enlace «¿Olvidaste tu contraseña?» / «Forgot your password?» bajo el campo de contraseña, hacia `/recuperar`.
- **`/recuperar`** (`pages/ForgotPasswordPage.jsx`): un campo de email (misma comprobación que el registro, ahora en `lib/validation.js` → `EMAIL_RE`, que usa también `RegisterPage`). `POST /api/auth/forgot-password {email}`; con 204 siempre el mismo aviso neutro («Si hay una cuenta con ese correo, te enviamos un enlace. Revisa también el spam.») en un `role="status"`, y el foco pasa al `<h1>`. Botón deshabilitado y «Enviando…» mientras carga. 429, red o servidor: el mensaje del servidor (ya traducido) o «No se pudo conectar…» en un `role="alert"`, con el formulario intacto para reintentar.
- **`/restablecer`** (`pages/ResetPasswordPage.jsx`): lee el token del fragmento `#token=` (con forma base64url, 16–256 caracteres), lo quita de la URL con `history.replaceState` (conservando `history.state` de React Router) y lo deja solo en memoria. También reacciona a `hashchange` por si se pega otro enlace en la misma pestaña. Contraseña nueva + repetirla con las reglas y mensajes del registro (mínimo 8, coinciden). `POST /api/auth/reset-password {token, password}`:
  - 204 → «Contraseña cambiada» con el botón «Iniciar sesión» (no inicia sesión sola) y el token se descarta.
  - 400 con `fields` → el error se pinta en el campo y se sigue en el formulario.
  - 400 sin `fields` → «Enlace no válido» con «El enlace no es válido o ya caducó.» y botón «Pedir otro enlace» hacia `/recuperar`.
  - 429, red o 5xx → mensaje en `role="alert"` y se puede reintentar con el mismo enlace.
  - Sin token o con un token mal formado → la misma pantalla de enlace no válido, sin llamar al servidor.
- Las dos rutas son públicas y están **fuera** de `PublicOnlyRoute`: el enlace del correo funciona aunque haya una sesión abierta en ese navegador (al cambiar la contraseña el servidor cierra las sesiones).
- 17 claves nuevas `auth.*` en es y en, con las mismas claves. Estilo de la ronda 9 (`auth-card`, píldoras, `form-error`); clases nuevas `.auth-forgot`, `.auth-intro`, `.auth-notice`. A 320/375 px caben sin scroll horizontal.
- Accesibilidad: etiquetas asociadas, `aria-invalid`/`aria-describedby` de `FormField`, `autocomplete="new-password"` / `email`, el foco va al título al cambiar de pantalla (envío, éxito, enlace no válido), alertas con `role="alert"`, avisos con `role="status"`, enlace-botón con `<a>`.

**Verificado** (sobre el build, con la API simulada): lint, build y client tests 180/180. Chrome (es/en, claro/oscuro, 320/375/1280 px) y Firefox (375 y 1280): enlace en el login, email inválido sin petición, 429, red, carga, mensaje neutro, foco, `Accept-Language` enviado (`es`/`en`), cuerpo de las dos peticiones, token fuera de la URL y del historial, token no presente en la URL de la petición ni en el `Referer`, contraseña corta/distinta, 400 con campos, 429 en el restablecimiento, éxito, 400 → enlace no válido → «Pedir otro enlace», sin token, token corto, con sesión abierta, envío con Enter: 0 fallos; 0 textos bajo AA y sin scroll horizontal en las 8 pantallas.

**No verificado:** contra el backend real de BACK-21 (la API estaba simulada), lector de pantalla, Safari ni el E2E. Supongo que un 400 de `reset-password` con `fields` es un error de contraseña y sin `fields` es enlace no válido; si BACK-21 devuelve otra forma, hay que ajustarlo.

**Cómo probar a mano:** en `/login`, pulsar «¿Olvidaste tu contraseña?», enviar un email → aviso neutro. Abrir `/restablecer#token=<token del correo/log>`: la URL queda en `/restablecer`; elegir contraseña nueva → «Contraseña cambiada» → «Iniciar sesión». Repetir el mismo enlace → «Enlace no válido».


---

# Ronda 11

Fecha: 2026-12-07 · Rama: `feat/frontend` (`git merge --ff-only main` hasta `8abf26c`). Plan: `.agents/PLAN-R11.md` (contrato C-10, apartado Cliente).

## FRONT-22: ver sin cuenta

- **Rutas:** `/`, `/anime/:malId` y `/noticias` van en un grupo nuevo `OpenRoute` (`RouteGuards.jsx`): espera a saber si hay sesión (`SessionGate`, para no pintar un instante como visitante a quien sí la tiene) y nunca redirige. `/buscar`, `/mi-lista`, `/amigos…` y `/u/:username` siguen en `ProtectedRoute` (sin sesión → `/login` con `state.from`).
- **Barra del visitante:** Explorar, Noticias, selector ES/EN y tema, y los botones «Iniciar sesión» / «Crear cuenta» (clases `.nav-cta`, `.nav-cta-primary`). Sigue siendo un solo `<nav>` con la misma etiqueta de antes (`nav.account`: «Cuenta» / «Account»), así que `App.boundary.test.jsx` no cambia. En móvil, dentro del menú desplegable.
- **Ficha:** `GuestListCard` (`section.list-controls.guest-card`, título «Crea una cuenta», texto «Crea una cuenta para guardar este anime en tu lista y puntuarlo.» y botones «Crear cuenta» → `/registro`, «Iniciar sesión» → `/login`, ambos con `state.from` = la ficha) sustituye a `ListControls` cuando no hay usuario. `AnimePage` decide con `useAuth()`, de modo que `ListControls` (y su `GET /me/list/:id`) ni se monta para el visitante.
- **Buscador de la barra:** un visitante no pide sugerencias a `/anime/search` (`enabled: open && Boolean(user)` y sin panel); al enviar va a `/login` con `from` = `/buscar?q=…`.
- **`from` en login y registro:** `lib/redirect.js` → `safeFrom()` acepta solo rutas internas: empieza por `/`, no por `//` ni `/\`, sin caracteres de control y que no sea `/login`, `/registro`, `/recuperar` ni `/restablecer` (evita bucles). Si no pasa, se usa `/`. Login y registro vuelven a `from`; el enlace login↔registro lo conserva; con `from` se muestra el aviso «Inicia sesión o crea una cuenta para continuar» (`auth.fromNotice`).
- **`PublicOnlyRoute`** ahora redirige a `safeFrom(state.from) ?? '/'` cuando ya hay sesión. Antes mandaba siempre a `/` y competía con el `navigate(from)` de la propia página: al registrarse desde una ficha llegaba a `/anime/1` y un instante después a `/` (lo vi en el navegador).
- **Cerrar sesión:** `NavBar` solo va a `/login` si la página actual es privada; en `/`, `/noticias`, `/anime/:id`, `/compartida/…`, `/recuperar` y `/restablecer` (`isOpenPath`) se queda ahí como visitante.
- **401 en página abierta:** `AuthContext` ya pone `user = null` con `SESSION_EXPIRED_EVENT`; como esas rutas no tienen `ProtectedRoute`, la página se queda y pasa a mostrar la tarjeta de visitante. En una privada, `ProtectedRoute` manda al login como antes.
- **`client/public/robots.txt`:** `User-agent: *`, `Disallow: /api/`, `Disallow: /anime/`.
- **Textos** (es y en, mismas claves): `auth.fromNotice`, `guest.title`, `guest.prompt`. Los botones reutilizan `nav.login` / `nav.register`.
- **Archivos:** `App.jsx`, `components/{RouteGuards,NavBar,SearchBar,GuestListCard}.jsx`, `pages/{AnimePage,LoginPage,RegisterPage}.jsx`, `lib/redirect.js`, `i18n/{es,en}.js`, `styles/{layout,catalog}.css`, `public/robots.txt`.

**Verificado** (sobre el build, con la API simulada): lint, build y client tests 207/207 (sin tocar tests). Chrome (es/en, claro/oscuro, 320/375/1280 px) y Firefox (375, es/en): visitante en `/`, `/noticias` y `/anime/1` sin redirección; barra con los cuatro enlaces y sin Mi lista; tarjeta en la ficha y **ninguna petición a `/me/*` ni a `/anime/search` mientras es visitante**; «Crear cuenta» → `/registro` con aviso → registro → vuelve a `/anime/1` con «Mi lista»; enlace login↔registro conserva `from`; en el buscador no hay sugerencias, Enter lleva a `/login` y tras entrar vuelve a `/buscar?q=naruto`; cerrar sesión en la ficha la deja como visitante, en `/mi-lista` va a `/login`; `/buscar` y `/amigos` sin sesión → `/login`; un 401 en `/me/list/1` deja la ficha como visitante; `safeFrom` rechaza `//evil.com`, `https://…`, `javascript:`, `/\evil.com`, `\evil.com`, caracteres de control y las pantallas de acceso. Sin scroll horizontal y contraste (texto frente a su fondo compuesto) sin fallos en todas las combinaciones.

**No verificado:** contra el backend real de BACK-22 (API simulada), E2E, Safari, lector de pantalla. Al arrancar, el cliente sigue llamando a `GET /api/auth/me` y un visitante recibe 401 ahí (es la comprobación de sesión; si QA exige «ninguna respuesta 401» hasta registrarse, hay que decidir si `/auth/me` responde 200 con `user: null`, que sería un cambio de contrato).

**Cómo probar a mano:** sin sesión, abrir `/`, entrar a una ficha: aparece «Crea una cuenta» en lugar de «Mi lista». Pulsar «Crear cuenta», registrarse: se vuelve a la misma ficha y se puede puntuar. Escribir en el buscador (sin sugerencias) y Enter → login → resultados. Cerrar sesión en una ficha: se queda ahí. `/login` con `state.from` = `//evil.com` → tras entrar va a `/`.

---

# Ronda 12

Fecha: 2026-12-07 · Rama: `feat/frontend` (`git merge main` hasta `7d82082`, commits encima de `4131425`). Plan: `.agents/PLAN-R12.md` (C-11, «Búsqueda abierta»).

## FRONT-23: búsqueda abierta

- **`/buscar` pública:** pasa al grupo `OpenRoute` de `App.jsx` (sale de `ProtectedRoute`).
- **Buscador de la barra:** vuelve a pedir sugerencias a todos (`SearchBar.jsx` ya no usa `useAuth`); se quitó el desvío al login (Enter → `/buscar?q=…` también para el visitante). `safeFrom`/`from` del login y registro siguen igual para las demás rutas privadas.
- **Ficha con datos de AniList:** el cliente no usa `scoredBy`. Sin puntuación se ve «Sin puntuación todavía» / «Not rated yet»; sin episodios «Desconocido»; sin duración y sin ranking esos datos se omiten. La sinopsis ya iba con `white-space: pre-line` (respeta los saltos de línea); añadí `overflow-wrap: anywhere` porque una URL larga sin espacios desbordaba la página (scroll horizontal a 320/375/1280).
- **Textos que nombraban MyAnimeList** (ya no es la fuente): `detail.onMal` → «Puntuación» / «Score», `detail.synopsisSource` → «Sinopsis original (en inglés).» / «Original synopsis.», `explore.topSubtitle` → «Los mejor puntuados.» / «The highest rated.». Las claves no cambian. Ningún test del cliente ni E2E los comprueba (solo un título de test E2E menciona «bloque MyAnimeList»).
- **Archivos:** `App.jsx`, `components/SearchBar.jsx`, `i18n/{es,en}.js`, `styles/catalog.css`.

**Verificado** (build, API simulada): lint, build, client tests 207/207. Chrome (es/en, claro/oscuro, 320/375/1280) y Firefox 375: `/buscar` sin sesión no redirige y muestra resultados; el visitante recibe sugerencias y pide `/anime/search`; Enter → `/buscar`; ficha con `score: null`, `scoredBy: null`, sin episodios, sinopsis con párrafos y una palabra de 190 caracteres: sin «NaN/undefined/null», sin scroll horizontal, contraste sin fallos, sin peticiones a `/me/*`.
**No verificado:** contra el backend/AniList reales, E2E, Safari.

## R11-Q1 (QA-26): restablecer con la sesión abierta

Rama `fix/r11-q1` desde `4131425`, commit `[FRONT-22 R11-Q1]`, mergeada en `feat/frontend`. `ResetPasswordPage` llama a `checkSession()` al recibir el 204: el servidor revoca las sesiones de esa cuenta, así que `GET /auth/me` da 401, `user` pasa a `null` y «Iniciar sesión» muestra el formulario en vez de mandar a `/`. Si el restablecimiento era de otra cuenta, la sesión sigue valiendo y no se cierra. Verificado en Chrome y Firefox (API simulada): misma cuenta → `/login` con formulario; otra cuenta → `/`. Lint, build y 207/207 tests.

---

# Ronda 13

Fecha: 2026-12-08 · Rama: `feat/frontend` (`git merge main` @ `3462ef3`). Plan: `.agents/PLAN-R13.md` (C-12, «Front»).

## FRONT-24: avisos de amistad por correo

- ✅ **Selector ES/EN:** `LanguageSelector` acepta un `onChange` opcional que se llama solo si el idioma cambia (sigue sin depender de `useAuth`, así `language.test.jsx` lo dibuja suelto). `NavBar` le pasa `saveLanguage`: con sesión manda `PATCH /api/account/preferences { lang }` (con el `Accept-Language` ya en el idioma nuevo) y, si responde, actualiza el usuario de `AuthContext` (solo si sigue siendo el mismo `id`). Si falla: sin error y sin deshacer. El visitante no manda nada.
- ✅ **Interruptor** (`NotificationsToggle` dentro del panel «Editar perfil» de `ProfileSettings`, bloque `.settings-block` con título «Avisos por correo» / «Email notifications»):
  - `<input type="checkbox" id="email-notifications">` dentro de un `<label for>` → rol **checkbox**, nombre «Avisarme por correo cuando me envíen o acepten una solicitud de amistad» / «Email me when someone sends or accepts a friend request». Valor: `user.emailNotifications` (si falta, encendido).
  - Al cambiar: se marca enseguida, `aria-busy` y `PATCH … { emailNotifications }`; mientras guarda se ignoran más clics (un solo PATCH). `role="status"` muestra «Guardando…» / «Saving…» y luego «Guardado» / «Saved»; con error, vuelve al valor anterior, el status queda vacío y sale `role="alert"` «No se pudo guardar el cambio. Inténtalo de nuevo.» / «Couldn't save the change. Please try again.». Con éxito, `updateUser(data.user)`.
- **Archivos:** `api/preferences.js` (nuevo: `PREFERENCES_PATH` + `savePreferences`), `components/{LanguageSelector,NavBar,ProfileSettings}.jsx`, `i18n/{es,en}.js` (`settings.notifications`, `settings.emailNotifications`, `settings.saved`, `settings.notificationsError`), `styles/profile.css` (`.check-field`, `.settings-status`; checkbox de 1,25 rem con `accent-color: var(--accent)`, colores por tokens en los dos temas).

🧪 **Verificado:** `npm run lint` (0), `npm run build`, `npx vitest run` 274/274 (ninguna prueba vieja rota). Con una prueba temporal (no commiteada, API simulada): PATCH con `{ emailNotifications: false }`, estados guardando → guardado, error → vuelve al valor y alerta, doble clic → un solo PATCH; selector con sesión → PATCH `{ lang: 'en' }`, un 500 no deshace ni muestra error, repetir el mismo idioma no manda nada; visitante → ningún PATCH.

⚠️ **No verificado:** contra el backend real de BACK-24; en navegador (375 px, claro/oscuro) solo por revisión del CSS (bloque de una columna por debajo de 720 px, texto que se parte, colores por tokens). **Ruta:** el Lead fijó `PATCH /api/me/account/preferences`; `PREFERENCES_PATH` = `/me/account/preferences` (commit aparte).

---

# Ronda 15

Fecha: 2026-12-08 · Rama: `feat/frontend` (`git merge main`). Plan: `.agents/PLAN-R15.md` (C-15, «Front»).

## FRONT-26: «Te puede gustar»

- ✅ **`components/Recommendations.jsx`** (nuevo), montado en `ExplorePage` solo si hay `user`, entre el buscador y las pestañas. `useApi('/me/recommendations')`.
  - Sección `<section data-testid="recommendations" aria-labelledby="reco-title">` con `<h2>` «Te puede gustar» / «Recommended for you».
  - Fila deslizable `ul.reco-row` (grid de una fila, `overflow-x: auto`, snap; 9,5 rem por tarjeta, 10,5 rem desde 640 px) con la tarjeta del catálogo.
  - Cada tarjeta: enlace `/anime/:malId` y `p.reco-because`: «Porque te gustó X» / «Because you liked X»; con dos semillas «Porque te gustaron X y Y» / «Because you liked X and Y» (`displayTitle`, máx. 2 líneas).
  - Carga: esqueleto de 4 tarjetas con `role="status"` y texto oculto «Buscando recomendaciones…» / «Finding recommendations…».
  - Error: `ErrorMessage` (`role="alert"`, mensaje del servidor) + «Reintentar».
  - `reason: "needsList"` (o lista vacía): `EmptyState` «Puntúa algunos animes de tu lista para recibir recomendaciones» / «Rate a few anime in your list to get recommendations», con enlace «Ir a Mi lista» / «Go to My list» → `/mi-lista`. Para `items: []` sin `reason` el texto es «Todavía no tenemos recomendaciones para ti.» / «We don't have recommendations for you yet.».
  - **501:** el componente devuelve `null` (no se ve ni el título).
- **Visitante:** `ExplorePage` no monta el componente → ninguna petición a `/api/me/*`.
- **`components/AnimeCard.jsx`** (nuevo): la tarjeta salió de `AnimeGrid.jsx` (sin cambios de aspecto) y acepta `children`; `AnimeGrid` la importa.
- **Textos** (es y en, mismas claves): `recommendations.{title,loading,needsList,empty,goToList,because,becauseTwo}`. **CSS:** `styles/catalog.css` (`.reco`, `.reco-row`, `.reco-because`).

🧪 **Verificado:** lint 0, build, `vitest run` 324/324. En Chromium sobre el build, API simulada, 375 y 1280 px, claro y oscuro: ok (6 tarjetas, sin scroll horizontal de la página), needsList, error 502, 501 (sin sección), carga (4 esqueletos) y visitante (0 peticiones `/me/*`, sin sección).

⚠️ **Notas:** no probado contra el back real de BACK-27 ni en Safari/iPhone. En móvil la sección sale después de «Últimas noticias» y antes de las pestañas (el orden móvil de `.home` ya intercalaba las noticias tras el buscador; no lo toqué). El reporte va en `dev-front.md` (el archivo que ya existía), no en `front.md`.

---

# Ronda 16

Fecha: 2026-12-08 · Rama: `feat/frontend` (`git merge main` @ `03182c5`). Plan: `.agents/PLAN-R16.md` (C-16, «Front»).

## FRONT-27: filtro por géneros en la búsqueda

- ✅ **`lib/genres.js`** (nuevo): `GENRES` (los 18 de C-16, en inglés), `MAX_GENRES = 3`, `parseGenres(valor)` (nombres exactos, sin mayúsculas/repetidos/desconocidos, máx. 3) y `searchPath(q, géneros)` (`/buscar?q=…&generos=A,B`, cada parámetro solo si tiene valor, comas literales).
- ✅ **`SearchBar`** (props nuevas `initialGenres`): botón-icono de «sliders» (SVG en línea, 44×44, en píldora) entre el campo y «Buscar». Panel en línea debajo de la barra (ancho completo) con chips, aviso, «Limpiar» y «Ver resultados». Se cierra con Escape (desde cualquier control de la barra), clic fuera o al aplicar; el foco vuelve al icono (tras el clic fuera, solo si no se pulsó otro control; tras aplicar, el icono de la página nueva recibe el foco con `location.state.focusFilter`). «Buscar» también aplica los géneros elegidos, y se puede buscar solo por géneros; sin texto ni géneros sigue saliendo `search.required`. Las sugerencias por texto no cambian y abrir el panel cierra su lista.
- ✅ **`SearchPage`**: lee `q` y `generos` (los desconocidos o repetidos se descartan sin error, máx. 3), chips activos con × (enlace que quita ese género, `replace`), subtítulo según el caso y `CatalogResults` con `/anime/search?q=&genres=` (cada parámetro solo si tiene valor). `CatalogResults` ganó la prop opcional `unavailableText`: con 501 muestra ese aviso (sin «Reintentar»).
- **i18n** (es y en, mismas claves): `search.{filter,filterCount,genres,genresMax,genresClear,genresApply,activeGenres,removeGenre,resultsForWithGenres,animesOf,noResultsGenres,genresUnavailable}`. **CSS:** `styles/catalog.css` (`.search-filter-btn`, `.search-filter-count`, `.genre-panel`, `.genre-chip`, `.active-genres`, `.active-genre`).

**Para el E2E / pruebas** (nombres en es / en):
- Icono: `button` «Filtrar por género» / «Filter by genre», con `aria-expanded` y `aria-controls` (el id del panel, solo con el panel abierto). Contador: `.search-filter-count` (aria-hidden; el botón lleva `aria-describedby` a un texto oculto «Géneros elegidos: N» / «Selected genres: N»).
- Panel: `group` «Géneros» / «Genres» (`.genre-panel`). Chips: `button` con el nombre del género (`Action`…), `aria-pressed`; al llegar a 3 los demás quedan `disabled` y `role="status"` dice «Máximo 3 géneros» / «Up to 3 genres». Botones «Limpiar» / «Clear» y «Ver resultados» / «Show results».
- `/buscar`: lista «Géneros activos» / «Active genres» con items `.active-genre`; cada × es un enlace «Quitar el género Action» / «Remove genre Action». Subtítulos: «Resultados para «x»», «Animes de Action + Drama», «Resultados para «x» en Action» / «Results for “x” in Action», «Anime in Action + Drama». Vacío: «Sin resultados» + «Ningún anime reúne todos esos géneros. Prueba con menos.». 501: `role="alert"` «El filtro por género no está disponible ahora.» / «Genre filtering isn’t available right now.».

🧪 **Verificado:** lint 0, build, `vitest run` 333/333. En Chromium sobre el build con la API simulada, 375 y 1280 px, claro y oscuro: abrir/cerrar, 3 elegidos (15 deshabilitados, aviso, contador), Escape y clic fuera (foco en el icono), aplicar → `/buscar?generos=Action,Drama,Comedy` con foco en el icono, petición `/anime/search?genres=Action,Drama,Comedy&page=1`, quitar × → URL sin ese género, 501, URL con géneros inválidos saneada, `q` + género. Sin scroll horizontal a 375 px.

⚠️ **No verificado:** contra el back real de BACK-28, Safari/iPhone, E2E. Arreglé de paso un fallo visto en pruebas: el chip elegido con el ratón encima se quedaba con el texto del color del fondo (el `:hover` ganaba al estado elegido).

---

## FRONT-28: fila de chips de género (reemplaza el icono con panel de FRONT-27)

Rama `feat/frontend` (`git merge main` @ `1becea1`). Contrato: `.agents/PLAN-R16.md` §5.

- ✅ **Quitado:** de `SearchBar`, el icono, el panel, el contador, «Limpiar» y «Ver resultados» (y el estado y el foco que los acompañaban); de `SearchPage`, la lista de géneros activos con ×; del CSS, todo el panel (incluido el ajuste `4abb907`); de es/en, `search.{filter,filterCount,genresClear,genresApply,activeGenres,removeGenre}`.
- ✅ **`components/GenreChips.jsx`** (nuevo), pintado por `SearchBar` al final de su `<form>` (así sale en la portada y en `/buscar`, con el orden móvil de la portada intacto). El estado vive en la URL: lee `q` y `generos`; un toque en un género lo quita o lo agrega y navega a `/buscar?q=…&generos=…` (máx. 3, lógica Y; quitar el último con `q` → `/buscar?q=…`, sin `q` → `/buscar`). «Todos» está `aria-pressed` sin géneros y los quita todos. Con 3, los demás `disabled` y `role="status"` «Máximo 3 géneros» (el sitio se reserva, no salta el diseño).
- **Fila:** una línea con `overflow-x: auto`, `scroll-snap`, sin barra de scroll, degradados en el borde con más contenido (`--bg`) y, desde 720 px, flechas ‹ › (`aria-hidden`, `tabindex=-1`) solo si hay desbordamiento por ese lado. En móvil llega al borde de la pantalla (margen negativo del contenedor). Al montar, el chip elegido se pone a la vista con `scrollIntoView({ inline: 'nearest', block: 'nearest' })`. «Todos» activo: `--text` sobre `--bg`; elegido: acento.
- `SearchBar` conserva los géneros de la URL al buscar un texto (`/buscar?q=naruto&generos=Action`); con géneros y sin texto, «Buscar» también busca. `SearchPage` ahora usa `key={q}` en la barra para que la fila no pierda su desplazamiento al cambiar de género.
- **i18n:** `search.genresAll` («Todos» / «All»); se reutilizan `search.genres` (etiqueta del grupo) y `search.genresMax`.

🧪 **Verificado:** lint 0, build. En Chromium sobre el build (API simulada), claro y oscuro, 375 y 1280 px: «Todos» activo al inicio, 19 botones en el grupo, toque → URL correcta y petición `genres=…`, 3 elegidos (15 deshabilitados + status), quitar uno, «Todos» → `/buscar` con su estado vacío, `q` conservado al quitar el último, el elegido se desplaza a la vista al montar (p. ej. Thriller a 375 px), la fila conserva su desplazamiento al cambiar de género, degradados y flechas (solo a 1280 px, aparecen/desaparecen según el borde), sin scroll horizontal de la página en ningún caso.

⚠️ **`vitest run`:** 343 pasan y fallan 15, todas de `tests/genreFilter.test.jsx` (12 de «SearchBar: panel de géneros»: icono, abrir, elegir/quitar, máximo 3, contador, Escape, clic fuera, Limpiar, Ver resultados, solo géneros, texto + géneros y Escape desde el campo; y 3 de «SearchPage: chips activos, subtítulos y 501»: chips activos con ×, quitar con ×, quitar el último). Las de `lib/genres` y el resto de «SearchPage» (subtítulos, 501) siguen en verde. No las toqué (QA-34). No verificado: back real, Safari/iPhone, E2E.

---

# Ronda 17

## FRONT-29: «Dónde verlo» en la ficha

Rama `feat/frontend` (`git merge main` @ `fb7b358`). Contrato: `.agents/PLAN-R17.md` (C-17, «Front»).

- ✅ **`components/WhereToWatch.jsx`** (nuevo), pintado por `AnimePage` dentro de `.anime-mal`, debajo de Tipo/Episodios/Temporada/Duración/Ranking. Usa el mismo `<h2>` del bloque (que ya lleva la línea separadora de arriba): «Dónde verlo» / «Where to watch».
  - Con plataformas: texto «Lo puedes ver en:» / «You can watch it on:», `ul.stream-list` con una píldora (`a.stream-pill`) por sitio, y la nota «La disponibilidad puede variar según tu país.» / «Availability may vary by country.».
  - Sin plataformas (`[]` o sin el campo): «No conocemos plataformas para este anime.» / «We don't know where to stream this one yet.», sin nota.
  - Cada píldora: `<a href target="_blank" rel="noopener noreferrer" aria-label="Ver en X (se abre en otra pestaña)">` con un punto `.stream-dot` (`aria-hidden`, color del sitio o gris `--text-muted`), el nombre y `↗` (`aria-hidden`). Estilo de los chips de género; hover con el color de acento; el texto siempre en `--text` (el color del sitio solo va en el punto).
  - Visitantes: lo ven igual (la ficha es abierta).
- **Defensa en el front:** solo se pintan sitios con `url` que empiece por `https://` y nombre no vacío, y el color solo si es `#rrggbb`; si no, punto gris. Lo demás lo filtra el back (C-17).
- **Textos** (es y en, mismas claves): `detail.{whereToWatch,watchOn,watchOnSite,availabilityNote,noStreaming}`. **CSS:** `styles/catalog.css` (`.stream-list`, `.stream-pill`, `.stream-dot`, `.stream-arrow`).

🧪 **Verificado:** lint 0, build, `vitest run` 359/359. En Chromium sobre el build (API simulada), claro y oscuro, 375 y 1280 px: 5 píldoras (la de `http:` descartada), nombres accesibles, `target`/`rel`/`href` correctos, puntos con el color del sitio y gris sin color o con color inválido, texto en `--text` (rgb(22,21,26) claro / rgb(245,244,250) oscuro), un nombre larguísimo que pasa a la línea siguiente sin desbordar, estados vacío y sin campo, 0 px de scroll horizontal.

⚠️ **No verificado:** contra el back real de BACK-29, Safari/iPhone, E2E.

---

# Ronda 18

## FRONT-30: «Catálogo» como pestaña principal (C-18)

Rama `feat/frontend` (`git merge origin/main` @ `eb610fe`). Contrato: `.agents/PLAN-R18.md`.

- ✅ **Pestañas** en `ExplorePage`: Catálogo (por defecto, `/`) · De temporada (`/?vista=temporada`) · Top de siempre (`/?vista=top`); es/en «Catalog / This season / All-time top». `explore.season` pasa de «Del momento» a «De temporada» / «This season». Título y subtítulo del Catálogo nuevos (`explore.catalogTitle/Subtitle`).
- ✅ **`components/BrowseFilters.jsx`** (solo en Catálogo, bajo las pestañas): Orden, Tipo, Estado y Año como `<select>` con etiqueta (mismo estilo píldora y `base-select` que los desplegables de Mi lista) y «Limpiar filtros» solo si hay alguno activo (también cuenta los géneros). 2 columnas a 375 px, una fila desde 720 px; opciones en una sola línea.
- ✅ **URL como fuente de verdad** (`lib/browse.js`): `orden|tipo|estado|anio|generos` (+ `pagina`, el parámetro de página que ya usa toda la app); los valores por defecto no se escriben; cada cambio borra `pagina` (vuelve a la 1) y se guarda con `push`, así «atrás/adelante» funcionan. Valores inválidos se ignoran (nunca llega un 400). Mapeo a la API: `orden→sort`, `tipo→format`, `estado→status`, `anio→year`, `generos→genres`; endpoint `/anime/browse` (+ `page=` lo añade `CatalogResults`).
- ✅ **Chips de género** (`GenreChips mode="filter"`, que `ExplorePage` pide por `SearchBar genreMode="filter"`): ponen `generos` en `/`, conservan el resto de filtros, quitan `vista` (salta a Catálogo desde otra pestaña) y la página. Mismo tope de 3 y aviso. «Todos» quita los géneros (y no hace nada si no hay). En `/buscar` siguen como antes.
- ✅ **Estados:** carga (esqueletos de siempre), error con «Reintentar», vacío con filtros «No hay animes con esos filtros.» + botón «Limpiar filtros» (sin filtros, el vacío de siempre), 501 con `filters.unavailable` («El catálogo con filtros no está disponible ahora.»), sin «Reintentar». «Te puede gustar» sigue encima de las pestañas, solo con sesión. El visitante ve el catálogo y no pide nada a `/api/me/*`.
- `CatalogResults` ganó `emptyAction` (contenido extra en el vacío).
- **i18n** (mismas claves): `explore.{catalog,catalogTitle,catalogSubtitle}`, `filters.{label,sort,sort.popularity,sort.score,sort.recent,sort.title,type,status,year,all,clear,empty,unavailable}`; los tipos y estados reutilizan `type.*` y `airing.*`.

**Selectores para QA:** pestañas `nav` «Secciones del catálogo» con enlaces «Catálogo / De temporada / Top de siempre»; filtros `form[role=group]` «Filtros del catálogo» (`.browse-filters`) con `combobox` «Orden», «Tipo», «Estado», «Año» (valores `popularity|score|recent|title`, `tv|movie|ova|ona|special`, `airing|finished|upcoming`, el año) y `button` «Limpiar filtros» (`.browse-clear`); chips: `group` «Géneros» con `button` por género y «Todos».

🧪 **Pruebas:** lint 0, build, `vitest run` 426/426. Nuevas: `tests/browseCatalog.test.jsx` (27: parseo y mapeo a la API, pestañas por defecto y en inglés, filtros↔URL, volver al valor por defecto, página 1, limpiar, chips en modo filtro incl. salto desde temporada y tope de 3, estados de carga/error/vacío/501, visitante). En Chromium sobre el build (API simulada), 375 y 1280 px, claro y oscuro: sin scroll horizontal, URL y petición `/anime/browse?sort=score&format=tv&year=2020&genres=Action&page=1`, atrás desde temporada, vacío con limpiar.

⚠️ **Tests viejos tocados (mínimo, por el cambio de contrato):** al ser Catálogo la pestaña por defecto, `visitor.test.jsx` y `anilistDetail.test.jsx` ahora simulan también `/anime/browse`; `recommendations.test.jsx` espera el título del catálogo en vez del de temporada; y en `visitor.test.jsx` el combobox del buscador se pide por nombre (los `<select>` de la barra de filtros también tienen rol combobox).
⚠️ **No verificado:** contra el back real de BACK-34 (con `CATALOG_PROVIDER=fixture`), Safari/iPhone (conserva el `<select>` nativo), E2E.

---

## Ajuste de C-18: catálogo sin desplegables de filtros (2026-12-09)

Pedido del usuario: «de la pestaña de catálogo remueve los filtros» (Orden/Tipo/Estado/Año). El Catálogo queda por popularidad y filtrable solo por los chips de género de la portada (modo filtro, sin cambios).

- Borrados `components/BrowseFilters.jsx` y su CSS (`.browse-filters`, `.browse-field`, `.browse-clear` y su inclusión en las listas de `select`). `lib/browse.js` queda con `parseBrowse` (solo `generos`), `hasBrowseFilters`, `browseEndpoint` (solo `genres`), `withFilters` y `searchString`. `orden`, `tipo`, `estado` y `anio` de URLs viejas se ignoran, no llegan a la API y `withFilters` los limpia al navegar.
- Vacío con géneros: «No hay animes con esos filtros.» + «Limpiar filtros» (quita `generos`); 501 igual. Subtítulo: «Todos los animes, de los más populares a los menos.» / «Every anime, most popular first.».
- i18n: borradas `filters.{label,sort,sort.*,type,status,year,all}`; quedan `filters.clear/empty/unavailable`.
- `tests/browseCatalog.test.jsx` reescrito (sin desplegables; no hay comboboxes de filtro; URL vieja ignorada y `/anime/browse` sin parámetros; géneros siguen funcionando, tope de 3, «Todos», estados).

🧪 lint 0, build, `vitest run` 424/424; en Chromium, claro/oscuro y 375/1280 px, sin `<select>` en la portada, `/anime/browse?page=1` con una URL vieja, 0 px de scroll horizontal.

---

## «Te puede gustar» como pestaña «Para ti» (2026-12-09)

Elegido por el usuario (ajuste de C-15/C-18, solo front).

- Se quitó la fila de encima de las pestañas. Con sesión las pestañas son **Catálogo · Para ti · De temporada · Top de siempre**; «Para ti» = `/?vista=para-ti`. Sin sesión la pestaña no aparece y esa URL muestra el Catálogo, sin pedir nada a `/api/me/*`.
- `Recommendations.jsx` ahora es el contenido de la pestaña: cuadrícula `anime-grid` (hasta 12, sin paginación) con «Porque te gustó…» bajo cada tarjeta; carga con `CatalogSkeleton` (12), error con «Reintentar», `needsList`/vacío con enlace a Mi lista, y 501 → «Las recomendaciones no están disponibles ahora.» sin «Reintentar». Sigue `data-testid="recommendations"` (ya sin `<section>` ni `<h2>`).
- h1 «Para ti» / «For you», subtítulo `explore.forYouSubtitle`. Los chips de género desde «Para ti» saltan a Catálogo.
- i18n: nuevas `explore.forYou`, `explore.forYouSubtitle`, `recommendations.unavailable`; borrada `recommendations.title`. CSS: fuera `.reco`, `.reco h2` y `.reco-row` (queda `.reco-because`).
- De paso: `VIEWS[params.get('vista')]` aceptaba claves del prototipo (`?vista=constructor`); ahora la pestaña se busca en la lista de las disponibles.
- `tests/recommendations.test.jsx` ajustado (cuadrícula, 501 con mensaje, pestaña solo con sesión, visitante con `?vista=para-ti`, chip → Catálogo).

🧪 lint 0, build, `vitest run` 428/428. Chromium (API simulada), 375/1280 px, claro y oscuro: 12 tarjetas, sin paginación ni scroll horizontal; needsList, error, 501, carga; visitante ve Catálogo con 0 peticiones a `/me/*`. ⚠️ No probado contra el back real; E2E sin correr (los de recomendaciones deben ir a la pestaña).

---

## Pestañas: la activa a la vista y desvanecido (2026-12-09)

- `Tabs` (portada, Mi lista y perfil): al cargar, al cambiar de pestaña y cuando llegan las fuentes o cambian etiquetas/contadores, desliza solo la fila (`scrollLeft`, sin animación; la página no se mueve) hasta que la activa se vea entera, fuera del margen del desvanecido. Si no caben, `data-more-start` / `data-more-end` marcan el borde con más y se desvanece con `mask-image` (sin envoltorio ni color de fondo).
- `tests/tabs.test.jsx` (4, con medidas simuladas porque jsdom no mide ni desliza). 🧪 lint 0, build, `vitest run` 432/432; Chromium 375 px, claro y oscuro: la activa queda dentro de la fila en `/`, `?vista=top`, `?vista=temporada`, `?vista=para-ti` y al hacer clic, `scrollY` 0, sin scroll horizontal. E2E sin correr.
