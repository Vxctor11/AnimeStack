# PLAN — Ronda 2

Base: `master` @ `40ffe9a` (ronda 1 integrada). Siguen valiendo las reglas, la tabla de propiedad de archivos y la definición de terminado de `.agents/PLAN.md` §0.

## 0. Verificación de la ronda 1 (Lead, 2026-12-03)

Integración de `feat/backend` + `feat/qa-tests` + `feat/frontend` sobre `master`: **sin conflictos**.

| Comprobación | Resultado |
|---|---|
| Propiedad de archivos | ✅ Ninguna rama tocó archivos ajenos. Solo `.agents/reports/*.md`, que son archivos distintos por agente y se aceptan. |
| `npm audit` server / client | ✅ 0 / 0 (H-04 y H-05 cerrados) |
| `client: lint` + `build` | ✅ |
| `server: npm test` | ✅ **278 pasan**, 3 skip, 2 todo (19 archivos) |
| Pruebas en skip de H-08 (×2) y H-13, activadas solo en local | ✅ 14/14 en 3 corridas: BACK-02 y BACK-04 arreglan los bugs |
| Exportación y enlaces (`export` + `shareLinks`) | ✅ 42 pasan contra BACK-05 |
| E2E `--repeat-each=3` (375 y 1280 px) | ✅ 6/6 |
| Cambios de esquema | Ninguno |

Hallazgos de la ronda 1 que siguen abiertos (los nuevos llevan **N-**):

- **N-01** (MEDIO): una URL con `%XX` mal formado da **500** (`URIError`, `server/src/middleware/errorHandler.js`).
- **N-02** (BAJO): un campo de más en un body estricto devuelve el detalle en inglés (`"Unrecognized key"`).
- **N-03** (BAJO): `safeUrl` está duplicada en `server/src/services/catalog/http.js` y `server/src/services/news.js`.
- **N-04** (BAJO): siguen apareciendo 5173 en `server/.env.example:3` y `server/src/config.js:31`, y falta `CATALOG_PROVIDER=fixture` en `.env.example`.
- **N-05** (MEDIO, proceso): todos los agentes comparten `animestack_test`. Con corridas a la vez hubo fallos falsos y 500 de FK (lo reportó DEV-BACK).
- **N-06** (MEDIO): FRONT-05 solo se probó contra un backend simulado. Falta probarlo con el backend real (descarga, tildes en Excel, enlace en ventana privada) y en Firefox.
- **N-07** (proceso): las pruebas de H-08 y H-13 siguen en `skip` y las de exportación tienen guardas `IMPLEMENTED` que ya sobran.

## 1. Ramas

Se siguen usando las ramas de la ronda 1: **`feat/backend`, `feat/frontend` y `feat/qa-tests`** (las `agent/*` del plan anterior quedan sin uso).

**Antes de empezar, cada agente actualiza su rama:** `git merge --ff-only master`. Ya está todo integrado, así que es un fast-forward limpio.

## 2. Tareas del Lead

| ID | Descripción | Terminado cuando |
|---|---|---|
| ✅ **LEAD-03** | `README.md` (puerto 5174, proveedor `fixture`, E2E, exportación) y `CLAUDE.md` (fase 5 ✅, Playwright aprobado). | Hecho en este commit. |
| ✅ **LEAD-04** (N-05) | Bases por agente: **`animestack_back_test`** (worktree de `feat/backend`), **`animestack_qa_test`** (worktree de `feat/qa-tests`) y `animestack_test` (Lead y E2E). Los nombres acaban en `_test` porque `tests/helpers/testDb.js:9` lo exige. Solo cambió `DB_NAME_TEST` en cada `.env`. | Hecho: dos suites completas en paralelo → 278 y 278, 0 fallos falsos. |
| ✅ **LEAD-05** | El usuario aprobó (2026-12-03): (a) el cambio de esquema de BACK-09; (b) las dependencias de pruebas del front: `vitest`, `@testing-library/react`, `@testing-library/user-event`, `jsdom`. | BACK-09 desbloqueada; FRONT-09 y QA-10 añadidas. |
| **LEAD-06** | Rotación de la key de RapidAPI (sigue pendiente del usuario). | El usuario lo confirma. |

## 3. Tareas por agente

### DEV-BACK (rama `feat/backend`)

| ID | Descripción | Archivos | Terminado cuando |
|---|---|---|---|
| **BACK-06** (N-01, N-02) | `URIError` / `decodeURIComponent` → **400** «La dirección no es válida» (en `/api/public/*` se mantiene 404, por contrato). `validate()` traduce `unrecognized_keys` a «Campo no permitido: \<campo\>». | `server/src/middleware/errorHandler.js`, `server/src/middleware/validate.js` | `GET /api/users/%E0%A4%A` → 400 (nunca 500); un body con un campo extra → `fields` en español. |
| **BACK-07** (N-03, H-26, H-27 servidor) | Una sola `safeUrl` (en `http.js`; `news.js` la reexporta, sin crear un ciclo). Quitar el claim `username` del JWT: los tokens viejos que lo traen deben seguir valiendo. Retirar los `export` que solo se usan en su propio archivo, salvo los que importen las pruebas (preguntar a QA). | `server/src/services/catalog/http.js`, `server/src/services/news.js`, `server/src/services/session.js`, `server/src/middleware/requireAuth.js`, módulos de H-27 | `grep -n "function safeUrl"` da 1 resultado; un login nuevo emite un JWT sin `username`; un token antiguo sigue autenticando; las pruebas en verde. |
| **BACK-08** (N-04) | `.env.example`: `CLIENT_ORIGIN=http://localhost:5174`, documentar `CATALOG_PROVIDER=fixture` y `TRUST_PROXY` (con la nota de usar `2` en Netlify → Render). El valor por defecto de `config.js` también pasa a 5174. | `server/.env.example`, `server/src/config.js` | No quedan referencias a 5173 en `server/`. |
| **BACK-09** (✅ aprobada) | Migración con `token_version` (el logout y el cambio de nombre invalidan los JWT), índice `user_anime(user_id, updated_at)` y collation `ascii_bin` en `share_links.token`, todo vía `ADDED_COLUMNS` o un paso idempotente equivalente en `migrate.js`. | `server/sql/schema.sql`, `server/scripts/migrate.js`, `server/src/services/session.js`, `server/src/middleware/requireAuth.js`, `server/src/routes/{auth,account}.js` | `npm run db:migrate` corre dos veces sin error; tras el logout, la cookie vieja → 401. |

### DEV-FRONT (rama `feat/frontend`)

| ID | Descripción | Archivos | Terminado cuando |
|---|---|---|---|
| **FRONT-06** (N-06) | Probar FRONT-05 contra el **backend real** (`CATALOG_PROVIDER=fixture`, puerto 3000) en Chrome y Firefox: descargas CSV y JSON (el CSV con tildes, en Excel o LibreOffice), crear, copiar y revocar enlaces, `/compartida/:token` en ventana privada y revocado → 404 amigable. Quitar los `TODO(BACK-05)`. Arreglar lo que falle dentro de sus archivos. | `client/src/components/{ExportMenu,ShareLinksPanel}.jsx`, `client/src/pages/SharedListPage.jsx` y lo necesario de `client/src/**` | Informe con resultado por navegador; 0 `TODO(BACK-05)`; lint y build en verde. |
| **FRONT-07** (H-31) | Carga diferida de páginas con `React.lazy` y `Suspense`, usando `Loader` como fallback. Dividir `App.css` por zonas (layout, catálogo, noticias, amigos, perfil, exportación) sin cambios visuales. | `client/src/App.jsx`, `client/src/main.jsx`, `client/src/App.css` → `client/src/styles/*.css` | El build genera más de un chunk JS; sin diferencias visuales a 375 y 1280 px (capturas antes y después en el informe); E2E en verde. |
| **FRONT-09** (H-19) | Infraestructura de pruebas del front: devDependencies `vitest`, `@testing-library/react`, `@testing-library/user-event`, `jsdom` (aprobadas); bloque `test` en `vite.config.js` (`environment: 'jsdom'`, `include: ['tests/**/*.test.{js,jsx}']`, setup en `tests/setup.js`); script `"test": "vitest run"`. **No escribe pruebas** (son de QA-10). | `client/package.json`, `client/package-lock.json`, `client/vite.config.js` | `cd client && npm test` corre (0 pruebas al principio, sin errores); `npm audit` sin high. |
| **FRONT-08** (H-27, H-28 cliente) | Una sola regex de usuario y una sola clave de tema (`client/src/lib/validation.js` y `client/src/lib/theme.js`; en `index.html` la constante del tema puede quedar duplicada si hace falta, con un comentario). Quitar los exports sin uso (`AnimeCard`, `ApiError` si nadie los importa). | `client/src/lib/*`, `client/src/pages/RegisterPage.jsx`, `client/src/components/{ProfileSettings,ThemeToggle,AnimeGrid}.jsx`, `client/src/pages/FriendsPage.jsx`, `client/src/api/client.js`, `client/index.html` | `grep` de la regex de usuario en `client/src` → 1 definición; lint y build en verde. |

### REVIEWER-QA (rama `feat/qa-tests`)

| ID | Descripción | Archivos | Terminado cuando |
|---|---|---|---|
| **QA-06** (N-07) | Activar las 3 pruebas de H-08 y H-13 y quitar las guardas `IMPLEMENTED`, `skipIf`, `runIf` y `todo` de `export.test.js` y `shareLinks.test.js`. | `server/tests/{concurrency,http,export,shareLinks}.test.js` | `npm test`: **0 skipped, 0 todo**, todo en verde, 3 corridas seguidas. |
| **QA-07** | E2E nº 2, exportación: desde `/mi-lista`, descargar el CSV (comprobar nombre de archivo, BOM y cabecera) y el JSON; crear un enlace, abrirlo en un **contexto sin sesión**, revocarlo y comprobar el 404 amigable. A 375 y 1280 px. | `e2e/tests/export-flow.spec.js` (nuevo) | `npx playwright test --repeat-each=3` en verde (los 2 specs). |
| **QA-08** | Pruebas de BACK-06, BACK-07 y BACK-08 cuando lleguen a `master`: URL mal formada → 400, campo extra → mensaje en español, JWT sin `username`, token viejo con `username` todavía válido, `safeUrl` única (rechaza `javascript:` y `data:`). | `server/tests/errors.test.js` (nuevo), `server/tests/session.test.js` (nuevo), `server/tests/validators.test.js` | En verde sobre `master` después de cada merge de BACK. |
| **QA-09** | Gate de revisión de la ronda 2: revisar cada rama antes del merge con la checklist de QA-05. Además, ejecutar el E2E completo en cada merge del front. | Informe en `.agents/reports/qa.md` (la ronda 1 no tuvo informe de QA) | Ningún merge sin el visto bueno de QA; el informe lista cada revisión con su veredicto. |

### Añadida tras LEAD-05

| ID | Dueño | Descripción | Archivos | Terminado cuando |
|---|---|---|---|---|
| **QA-10** | REVIEWER-QA | Primeras pruebas del front, después de FRONT-09: `useApi` (clave obsoleta, `setData` con `null`), `useDebouncedQuery` (mínimo de letras, debounce, abort), `FriendshipButton` (transiciones de estado), `ErrorBoundary` (fallback) y `ExportMenu` (arma bien la URL de C-1). Con `fetch` simulado, sin red. | `client/tests/**` (**nueva carpeta, de QA**) y `client/tests/setup.js` | `cd client && npm test` en verde, con 5 archivos o más y al menos 15 casos. |

> Propiedad: `client/tests/**` pasa a ser de **REVIEWER-QA**. `client/src/**`, `client/package.json` y `client/vite.config.js` siguen siendo de DEV-FRONT.

## 4. Orden

```
(todos) git merge --ff-only master
LEAD-04 ─► (bases separadas; hasta entonces: no correr suites en paralelo)
QA-06 ─► (inmediato)
BACK-06 ─► BACK-07 ─► BACK-08 ─► [BACK-09 si LEAD-05a lo aprueba]
FRONT-09 ─► FRONT-06 ─► FRONT-07 ─► FRONT-08   (FRONT-09 primero: desbloquea QA-10)
FRONT-09 en master ─► QA-10
BACK-06/07/08 en master ─► QA-08
FRONT-06 en master ─► QA-07
```

Con LEAD-04 hecho, BACK y QA pueden correr la suite completa a la vez, **cada uno desde su worktree** (su `.env` apunta a su base). El E2E usa `animestack_test`: lo corre QA o el Lead, nunca dos a la vez.
Después de BACK-09, cada uno migra su base: `npm run db:migrate:test`.

## 5. Cierre de la ronda 2 (Lead, 2026-12-03)

Integrada en `master`: feat/backend (`207cf35`, BACK-06 a 09), feat/qa-tests (`016adfc`, QA-07 a 10), feat/frontend (`f076248`, FRONT-06 a 08; FRONT-09 ya estaba) y feat/qa-tests (`ca8b6c5`, QA-09 de feat/frontend + `App.routes.test.jsx`). Cada rama de código pasó QA-09 con veredicto APROBADO.

Verificación en `master`: server 316/316, client 32/32, lint y build OK (JS principal 271 kB), E2E 4/4 (2 flujos × 375 y 1280 px). Bases `animestack`, `animestack_test`, `animestack_back_test` y `animestack_qa_test` migradas (`token_version`, `ix_user_updated`, `share_links.token` ascii_bin).

Abiertos para una ronda 3 (ninguno bloquea):

| ID | Sev. | Qué |
|---|---|---|
| R2-B1 | BAJO | Comentario desactualizado en `server/src/routes/public.js:35`. |
| R2-B2 | BAJO | Falta un espacio en un mensaje de `server/src/services/news.js:13`. |
| R2-B3 | DECISIÓN | El logout sube `token_version` y cierra la sesión en todos los dispositivos. Falta que el usuario confirme si lo quiere así o si la UI debe avisarlo. |
| R2-F1 | BAJO | Si falla la carga de un chunk lazy, el ErrorBoundary raíz reemplaza toda la app, NavBar incluida. Hace falta un boundary dentro de `<main>` que se reinicie al cambiar de ruta. |
| R2-F2 | INFO | ~590 kB de capturas en `.agents/reports/front-07/`. |
| R2-F4 | DECISIÓN | El CSV usa coma (C-1). En un Excel configurado con `;` se abre en una sola columna. |
| LEAD-06 | CERRADO | El usuario decidió (2026-12-03) dejar las credenciales como están: la key de RapidAPI no se puede rotar. |

Borrado de `client/src/App.css` (FRONT-07): el usuario confirmó que lo autorizó (2026-12-03).

Siguiente: `.agents/PLAN-R3.md` (ronda 3: logout solo del dispositivo actual, CSV con separador según la región, R2-B1/B2, R2-F1).
