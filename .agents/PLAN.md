# PLAN — Ronda 1 del equipo de agentes

Base: `.agents/AUDIT.md` (los IDs H-xx remiten a sus hallazgos). Objetivo de la ronda: **estabilizar lo que existe y dejar una red de pruebas**. La única feature nueva es la Fase 5 (exportación), que ya está dentro del alcance aprobado, y va al final de cada cola.

## 0. Reglas del equipo

1. **Ramas y worktrees:** cada agente trabaja en su rama, creada desde `master` **después de LEAD-00**: `agent/front`, `agent/back`, `agent/qa`. Worktrees en `../AnimeStack-front`, `../AnimeStack-back`, `../AnimeStack-qa`. Integra el Lead con merge en `master`.
2. **Regla de oro: cada archivo tiene un solo dueño.** Si una tarea necesita un archivo ajeno, se pide al dueño a través del Lead; nunca se edita.
3. **Propiedad de archivos:**

   | Dueño | Archivos |
   |---|---|
   | **DEV-BACK** | `server/src/**`, `server/sql/**`, `server/scripts/**`, `server/package.json`, `server/package-lock.json`, `server/.env.example` |
   | **DEV-FRONT** | `client/src/**`, `client/index.html`, `client/public/**`, `client/vite.config.js`, `client/package.json`, `client/package-lock.json` |
   | **REVIEWER-QA** | `server/tests/**`, `server/vitest.config.js`, `e2e/**` (proyecto nuevo, con su propio `package.json`) |
   | **Lead** | `.agents/**`, `README.md`, `CLAUDE.md`, `.gitignore` |

4. **Nadie toca `.env` ni credenciales.** Las dependencias nuevas que no estén en la lista aprobada de `CLAUDE.md` necesitan el OK del usuario antes de instalarse (afecta a QA-04).
5. **Cambiar el esquema requiere aprobación del usuario.** Esta ronda **no** cambia el esquema: `share_links` ya existe. El índice de H-29 y el `token_version` de H-09 quedan en el backlog hasta que haya aprobación.
6. **Definición de terminado (todas las tareas):** `client: npm run lint && npm run build` sin errores; `server: npm test` en verde (una vez hecho LEAD-01); nada fuera de los archivos asignados; commits convencionales **sin líneas `Co-Authored-By` ni `Claude-Session`**; QA revisa la rama antes del merge.
7. UI y mensajes en español; código en inglés. Responsive desde 375 px, con estados de carga, error y vacío.

## Estado (2026-12-03)

> **Ronda 1 cerrada e integrada en `master` (`40ffe9a`).** La verificación y las siguientes instrucciones están en **`.agents/PLAN-R2.md`**.

- ✅ **LEAD-00:** línea base commiteada en `master` (`cad8caf`). Ramas y worktrees creados: `agent/front` → `../AnimeStack-front`, `agent/back` → `../AnimeStack-back`, `agent/qa` → `../AnimeStack-qa`.
- ✅ **LEAD-01:** GRANT aplicado y `animestack_test` migrada. `server: npm test` = **114/116**. Los 2 fallos son exactamente H-03 (QA-01).
- ⏳ **LEAD-02:** la rotación de la key de RapidAPI la hace el usuario.
- ✅ El usuario dio el OK (2026-12-03), que incluye Playwright para QA-04.
- ⚠️ **Los worktrees no tienen `node_modules` ni `server/.env`** (ambos ignorados por git). Cada agente corre `npm install` en su worktree. El `.env` lo copia **el usuario** (los agentes no tocan credenciales). Mientras tanto, QA puede correr las pruebas desde el repo principal.

## 1. Tareas del Lead (bloqueantes, antes de abrir worktrees)

| ID | Descripción | Criterio de terminado |
|---|---|---|
| **LEAD-00** (H-01, CRÍTICO) | Con el OK del usuario, commitear en `master` el working tree actual (fases 2–4, avatar, cambio de nombre) como línea base: `feat: catálogo, listas, noticias, amigos y perfil (fases 2–4)`. Después, crear las 3 ramas y worktrees. | `git status` limpio en `master`; `git worktree list` muestra los 3 worktrees; `client/src/pages/ComparePage.jsx` existe en cada uno. |
| **LEAD-01** (H-02, ALTO) | Pedir al usuario que aplique `GRANT ALL PRIVILEGES ON animestack_test.* TO 'animestack'@'localhost'` y ejecutar `npm run db:migrate:test`. | `server: npm test` ya no muestra "Access denied". Los fallos que queden son de código. |
| **LEAD-02** (H-06, ALTO) | Pedir al usuario que rote la key de RapidAPI y la actualice él mismo en su `server/.env`. | El usuario confirma la rotación. Nadie del equipo ve la key. |
| **LEAD-03** | Al cerrar la ronda, actualizar `README.md` y `CLAUDE.md` (fase 5, `CATALOG_PROVIDER=fixture`, cómo correr el E2E). | Los docs reflejan lo que se mergeó. |

## 2. Contratos entre front y back

### C-1. Exportación de la lista (BACK-05 ⇄ FRONT-05)

`GET /api/me/export?format=csv|json&status=<watched|watching|plan_to_watch|dropped>` (con sesión; `status` es opcional: si falta, se exporta todo)

- **200 CSV**
  - Cabeceras: `Content-Type: text/csv; charset=utf-8` y `Content-Disposition: attachment; filename="animestack-<username>-<YYYY-MM-DD>.csv"`.
  - Cuerpo: empieza con BOM UTF-8; separador `,`; fin de línea `\r\n`; valores escapados según RFC 4180.
  - Una fórmula al inicio de una celda (`= + - @`) se neutraliza con un `'` delante.
  - Columnas, en orden: `mal_id,title,status,episodes_watched,episodes_total,score,genres,updated_at`. `genres` va separado por `|`; `updated_at` en ISO-8601; los vacíos quedan vacíos.
- **200 JSON**
  - Cabeceras: mismo `Content-Disposition` con `.json` y `Content-Type: application/json; charset=utf-8`.
  - Cuerpo:
    ```json
    { "exportedAt": "ISO", "user": { "username": "str" }, "statusFilter": null,
      "items": [ { "malId": 1, "title": "str", "imageUrl": "str|null", "genres": ["str"], "episodesTotal": 26, "status": "watched", "episodesWatched": 26, "score": 9, "updatedAt": "ISO" } ] }
    ```
    `items` tiene la misma forma que `GET /api/me/list`.
- **Errores:** 400 si `format` o `status` no son válidos (`{error, fields}`); 401 sin sesión.

### C-2. Enlaces públicos revocables (BACK-05 ⇄ FRONT-05)

**Forma de `ShareLink`:**
```json
{ "id": 1, "token": "43 chars base64url", "url": "/compartida/<token>", "statusFilter": "watched|watching|plan_to_watch|dropped|null", "createdAt": "ISO", "revokedAt": "ISO|null" }
```

**Endpoints:**

| Método y ruta | Sesión | Respuesta |
|---|---|---|
| `POST /api/me/share-links`, body `{ "status": <estado> \| null }` (estricto) | Sí | `201 { link: ShareLink }`. Token = 32 bytes aleatorios en base64url. Máximo 10 enlaces activos por usuario; con más → 409. |
| `GET /api/me/share-links` | Sí | `200 { items: ShareLink[] }`, del más nuevo al más viejo, incluidos los revocados. |
| `DELETE /api/me/share-links/:id` | Sí | `204`. Marca `revoked_at`. 404 si no existe, no es mío o ya estaba revocado. |
| `GET /api/public/share/:token` | **No** (con rate limit) | `200 { owner: { username }, statusFilter, items: [{ malId, title, imageUrl, status, episodesWatched, episodesTotal, score }] }`. Nunca devuelve email ni ids internos. Responde **404** igual si el token no existe o está revocado. Token inválido (no son 43 caracteres base64url) → 404. |

**Front:** ruta pública `/compartida/:token`, fuera de `ProtectedRoute`. La gestión de enlaces y la descarga van en `/mi-lista`.

### C-3. Proveedor de catálogo de prueba para el E2E (BACK-04 ⇄ QA-04)

- `CATALOG_PROVIDER=fixture` usa datos locales, sin red.
- El servidor **no arranca** con `fixture` si `NODE_ENV=production`.
- Mismo modelo normalizado que Jikan y RapidAPI.
- Datos mínimos garantizados:
  - Animes con id `1` (Cowboy Bebop, 26 eps), `21` (One Piece, episodios `null`, en emisión) y `5114` (FMA: Brotherhood, 64 eps).
  - `search("bebop")` devuelve el id 1.
  - `seasonNow` y `top` devuelven esos 3.
  - `detail(id)` responde 404 (`HttpError`) para cualquier otro id.

## 3. Tareas por agente

Orden = prioridad. Máximo 5 por agente.

### DEV-BACK

| ID | Descripción | Archivos | Terminado cuando |
|---|---|---|---|
| **BACK-01** (H-04, ALTO; H-22, H-23) | Parchear dependencias vulnerables (`npm audit fix`, sin saltos de versión mayor). Además: mapear al status correcto los errores 4xx de body-parser con `err.status` < 500 y `err.expose`; avatar con cuerpo vacío → 400. | `server/package.json`, `server/package-lock.json`, `server/src/middleware/errorHandler.js`, `server/src/routes/account.js` | `npm audit` sin high; un `Content-Encoding: foo` en una petición JSON responde 415 y no 500; `PUT /api/me/avatar` vacío → 400. |
| **BACK-02** (H-08, MEDIO; H-28 parcial) | Helper único `withTransaction(fn, {retries: 2})` en `server/src/db.js`: reintenta ante `ER_LOCK_DEADLOCK` / `ER_LOCK_WAIT_TIMEOUT` y, si se agotan los reintentos, responde 409 (nunca 500). Usarlo en `friends.js` y `list.js`. | `server/src/db.js`, `server/src/routes/friends.js`, `server/src/routes/list.js` | No queda `beginTransaction` fuera del helper; 20 `POST /friends/requests` cruzados en paralelo no dan ningún 500 (lo prueba QA-03). |
| **BACK-03** (H-10, H-11, H-21, H-28 parcial) | Crear `server/src/middleware/rateLimits.js` con los limitadores: auth (ya existe), cuenta (ya existe), catálogo (60/min por usuario, clave `req.user.id`), solicitudes de amistad (30/h), avatar (10/h) y público (60/min por IP). `trust proxy` configurable con `TRUST_PROXY` (por defecto 1), documentado en `.env.example`. Reservar los nombres de usuario `search`, `me`, `admin`, `api`. Unificar la regex de usuario en `validators/common.js`. | `server/src/middleware/rateLimits.js` (nuevo), `server/src/routes/{auth,account,anime,friends}.js`, `server/src/app.js`, `server/src/config.js`, `server/src/validators/{auth,users,common}.js`, `server/.env.example` | Superar cada límite → 429 con mensaje en español; registrarse como `search` → 400; los limitadores se saltan con `NODE_ENV=test`, salvo si la prueba pasa una opción explícita para activarlos. |
| **BACK-04** (H-12, H-13, H-24, H-25; contrato C-3) | Robustez del catálogo: `safeUrl` para las URLs de noticias de Jikan; fecha inválida → `null`; JSON inválido del proveedor → 502; servir lo vencido mientras se recarga en segundo plano; `index.js` termina con código 1 si MySQL no conecta al arrancar. Implementar el proveedor `fixture` (C-3). | `server/src/services/catalog/{jikan,http,index}.js`, `server/src/services/catalog/fixture.js` (nuevo), `server/src/services/cache.js`, `server/src/index.js`, `server/src/config.js` | Las pruebas existentes de `jikan`, `rapidapi` y `news` siguen en verde; `CATALOG_PROVIDER=fixture npm run dev` sirve `/api/anime/search?q=bebop` sin red; con `NODE_ENV=production` y `fixture` el servidor se niega a arrancar. |
| **BACK-05** (H-07, Fase 5) | Implementar C-1 y C-2. Generar el CSV a mano, sin dependencias. Router público montado en `/api/public` antes de `notFound`. | `server/src/routes/export.js` (nuevo), `server/src/routes/shareLinks.js` (nuevo), `server/src/routes/public.js` (nuevo), `server/src/services/csv.js` (nuevo), `server/src/validators/export.js` (nuevo), `server/src/app.js` | Las respuestas cumplen C-1 y C-2 al pie de la letra (QA-05 lo valida); un token revocado → 404; el CSV abre bien en Excel con tildes. |

> Conflicto potencial: `server/src/app.js` y `server/src/config.js` aparecen en BACK-03, BACK-04 y BACK-05, pero son del **mismo dueño**: DEV-BACK los hace en secuencia, en commits separados.

### DEV-FRONT

| ID | Descripción | Archivos | Terminado cuando |
|---|---|---|---|
| **FRONT-01** (H-05, ALTO) | Subir vite a la versión parcheada (`npm audit fix`, sin saltos de versión mayor). Fijar `server.port: 5174` y `strictPort`, porque el 5173 lo usa otro proyecto del usuario. | `client/package.json`, `client/package-lock.json`, `client/vite.config.js` | `npm audit` sin high; `npm run dev` levanta en 5174; lint y build en verde. |
| **FRONT-02** (H-14, H-15, H-18) | Hook `useDebouncedQuery({ minChars, delayMs, fetcher })` usado por `SearchBar` y `FriendsPage`. En Amigos: mostrar carga y error de solicitudes; tras aceptar, rechazar o eliminar desde cualquier sección, volver a pedir también los resultados de la búsqueda; `onRetry` en el error de búsqueda. | `client/src/hooks/useDebouncedQuery.js` (nuevo), `client/src/components/SearchBar.jsx`, `client/src/pages/FriendsPage.jsx` | Aceptar una solicitud recibida cambia ese usuario a "Comparar gustos" en los resultados sin recargar; las 3 secciones de Amigos tienen carga, error y vacío; no queda lógica de debounce duplicada. |
| **FRONT-03** (H-16, H-17, H-32) | `ErrorBoundary` global con botón "Recargar". `useApi.setData` ignora una actualización cuya clave ya no coincide y tolera `data === null`. Si `?pagina=` pasa de la última, mostrar un enlace "Ir a la primera página". | `client/src/components/ErrorBoundary.jsx` (nuevo), `client/src/main.jsx`, `client/src/hooks/useApi.js`, `client/src/pages/MyListPage.jsx`, `client/src/components/CatalogResults.jsx`, `client/src/pages/NewsPage.jsx` | Un error de render muestra el fallback y no una pantalla en blanco; editar y cambiar de pestaña rápido no corrompe los contadores; `?pagina=999` ofrece volver. |
| **FRONT-04** (H-20, H-30) | Barra de navegación a 375 px: menú compacto (botón «Menú» con `aria-expanded`, que se cierra al navegar y con Esc). Arreglos de a11y en `SearchBar` (`aria-controls`), `AnimeGrid` (etiqueta de la puntuación) y `ComparePage` (explicación visible además de `title`). | `client/src/components/NavBar.jsx`, `client/src/components/SearchBar.jsx` (después de FRONT-02), `client/src/components/AnimeGrid.jsx`, `client/src/pages/ComparePage.jsx`, `client/src/App.css` | A 375 px la barra ocupa una sola fila y el menú se maneja con teclado; captura a 375 y 1280 px adjunta en el PR. |
| **FRONT-05** (H-07, Fase 5) | UI para C-1 y C-2: en `/mi-lista`, botones «Exportar CSV / JSON» (con el filtro de la pestaña actual o de todo) y un panel «Enlaces públicos» para crear, copiar y revocar. Ruta pública `/compartida/:token` en solo lectura, con carga, error y 404 amigable. | `client/src/components/ExportMenu.jsx` (nuevo), `client/src/components/ShareLinksPanel.jsx` (nuevo), `client/src/pages/SharedListPage.jsx` (nuevo), `client/src/pages/MyListPage.jsx`, `client/src/App.jsx`, `client/src/api/client.js` (descarga de blob), `client/src/App.css` | Se descargan el CSV y el JSON con el nombre del contrato; el enlace copiado abre en una ventana privada sin sesión; tras revocar, ese enlace muestra el 404 amigable. |

### REVIEWER-QA

| ID | Descripción | Archivos | Terminado cuando |
|---|---|---|---|
| **QA-01** (H-03, H-27 parcial) | Arreglar las aserciones desactualizadas (`friends.test.js:138,190`: incluir `avatarUrl`). Quitar el import muerto de `jikan.test.js:2`. Extraer `newUser` y `agentFor` a `tests/helpers/users.js`. Requiere LEAD-01. | `server/tests/friends.test.js`, `server/tests/jikan.test.js`, `server/tests/helpers/users.js` (nuevo), `server/tests/{auth,list,account}.test.js` | `server/npm test` = **116/116 en verde** sobre `master` (con el GRANT). |
| **QA-02** | Pruebas unitarias de lo que hoy no tiene: `services/cache.js` (TTL, dedupe, servir lo vencido), `services/rateLimiter.js`, `services/catalog/http.js` (reintento 429/503, `Retry-After`, timeout, cuota agotada), `services/avatar.js` y los validadores zod (casos límite). | `server/tests/cache.test.js`, `server/tests/rateLimiter.test.js`, `server/tests/http.test.js`, `server/tests/validators.test.js` (todos nuevos) | Cada archivo tiene al menos 4 casos y pasa sin BD ni red. |
| **QA-03** | Integración de API para lo que no se prueba: rutas `/api/anime/*` con el catálogo simulado (401 sin sesión, 400 por validación, 502/503 del proveedor) y `/api/news` con el RSS simulado. Al llegar BACK-02 y BACK-03 a `master`: prueba de concurrencia (20 solicitudes cruzadas sin 500) y prueba de 429. | `server/tests/anime.routes.test.js`, `server/tests/news.routes.test.js`, `server/tests/concurrency.test.js`, `server/tests/rateLimits.test.js` (todos nuevos) | En verde sobre `master` después de cada merge de BACK. |
| **QA-04** | **E2E del flujo principal de listas** con Playwright, en el proyecto aislado `e2e/`. Necesita el OK del usuario para instalar `@playwright/test`, que no está en las dependencias aprobadas. Levanta back (con `CATALOG_PROVIDER=fixture`, C-3, y la BD de pruebas) y front. Flujo: registrarse → buscar «bebop» → agregar como Viendo → +1 dos veces → pasar a Visto con nota 9 → comprobar en `/mi-lista?estado=visto` → cerrar sesión. Vistas a 375 y 1280 px. | `e2e/package.json`, `e2e/playwright.config.js`, `e2e/tests/list-flow.spec.js`, `e2e/README.md` (todos nuevos) | `cd e2e && npx playwright test` en verde 3 veces seguidas, sin red externa (salvo el RSS, que no se comprueba). |
| **QA-05** | Gate de revisión y Fase 5: revisar cada rama de FRONT y BACK antes del merge (checklist: archivos dentro de su propiedad, lint, build, pruebas, contrato). Pruebas de integración de C-1 y C-2: formato CSV (BOM, escape, neutralización de fórmulas), JSON, aislamiento entre usuarios, enlace revocado → 404, el público no expone el email. | `server/tests/export.test.js`, `server/tests/shareLinks.test.js` (nuevos); los informes de revisión van como comentario del PR, no en el repo | Ningún merge sin el visto bueno de QA; las pruebas de exportación en verde sobre `master`. |

## 4. Orden y dependencias

```
LEAD-00 ──► (worktrees)
LEAD-01 ──► QA-01 ──► QA-02, QA-03
BACK-01 ─► BACK-02 ─► BACK-03 ─► BACK-04 ─► BACK-05
FRONT-01 ─► FRONT-02 ─► FRONT-03 ─► FRONT-04 ─► FRONT-05 (necesita BACK-05 en master o simular C-1/C-2)
BACK-04 (C-3) ──► QA-04 (además del OK del usuario a Playwright)
BACK-05 ──► QA-05 (pruebas de exportación)
```

Merges a `master` de uno en uno, cada uno con el visto bueno de QA. Ante un conflicto, el Lead rebasa la rama del autor; nunca se resuelve tocando archivos ajenos.

## 5. Backlog (fuera de esta ronda)

- **H-09:** revocar sesiones con `users.token_version` (cambia el esquema, requiere aprobación).
- **H-29:** índice `user_anime(user_id, updated_at)` (cambia el esquema, requiere aprobación).
- **H-26:** quitar `username` del JWT.
- **H-27 / H-28 restante:** código muerto y duplicación menor.
- **H-31:** dividir `App.css` por página y añadir carga diferida de rutas.
- Pruebas unitarias del frontend (Vitest + Testing Library: requiere aprobar las dependencias).
