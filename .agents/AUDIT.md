# AUDIT — AnimeStack

Fecha: 2026-12-03 · Autor: Tech Lead · Base auditada: rama `master` (commit `85daab0`) **+ cambios sin commitear del working tree** (ver H-01).

Todo lo que sigue se verificó leyendo el código o ejecutando comandos. Lo no confirmado lleva **[sin verificar]**.

---

## 1. Stack detectado

| Capa | Tecnología (versión en package.json) | Cómo se corre |
|---|---|---|
| Frontend | React ^19.2.8, react-router ^8.5.3, Vite ^8.3.0, oxlint ^1.81.0, CSS plano (`client/src/index.css`, `client/src/App.css`) | `cd client && npm run dev` (proxy `/api` → `http://localhost:3000`, `client/vite.config.js:8-10`) |
| Backend | Node v24.19.0, Express ^5.2.1, mysql2 ^3.24.5 (SQL a mano), zod ^4.6.7, jsonwebtoken ^9.0.3, bcryptjs ^3.0.3, cookie-parser, cors, express-rate-limit ^8.7.5, fast-xml-parser ^5.12.1, dotenv | `cd server && npm run dev` (puerto 3000) |
| BD | MySQL 8 (local). Esquema en `server/sql/schema.sql`; `npm run db:migrate` / `db:migrate:test` (`server/scripts/migrate.js`) | Base `animestack` (dev) y `animestack_test` (pruebas) |
| Pruebas | Vitest ^5.1.2 + Supertest ^7.3.2 (solo backend). **Frontend sin pruebas.** **Sin E2E.** | `cd server && npm test` |
| APIs externas | Catálogo: Jikan v4 o RapidAPI myanimelist5 (`CATALOG_PROVIDER`). Noticias: RSS de Anime News Network | Todo sale del backend, con cola, caché y reintentos |
| Sesión | JWT HS256 (7 días) en cookie httpOnly `animestack_session`, SameSite=Lax, Secure en producción | — |

Repo: una sola rama de trabajo, `master` (no existe `main`); `t3/qa-tests-review` apunta al mismo commit. Un único commit en el historial.

## 2. Resultado de ejecutar lo que existe (2026-12-03)

| Paso | Resultado |
|---|---|
| `npm install` (client y server) | ✅ "up to date" |
| `client: npm run lint` (oxlint) | ✅ 0 avisos |
| `client: npm run build` | ✅ JS 315.95 kB (98 kB gzip), CSS 27.5 kB |
| `server: npm test` | ❌ **51 fallan / 65 pasan (116)**. 4 de 9 archivos fallan (`auth`, `list`, `friends`, `account`), todos con `Access denied for user 'animestack'@'localhost' to database 'animestack_test'`. Los 5 archivos puros (`listRules`, `compatibility`, `jikan`, `rapidapi`, `news`) pasan |
| Arranque backend | ✅ `GET /api/health` → `{"ok":true}`, conecta a MySQL `animestack`; `/api/me/list` y `/api/news` sin sesión → 401 |
| Arranque frontend | ✅ Vite responde 200; el proxy `/api/health` funciona |
| `npm audit` client | ❌ 1 **high**: vite 8.3.0–8.3.2 (launch-editor y server.fs; solo afecta al servidor de desarrollo) |
| `npm audit` server | ❌ 1 **high**: body-parser 2.0.0–2.3.0, DoS con bytes de sobra tras un cuerpo comprimido (GHSA-27r3-jxmh-p828). Afecta al runtime de producción |
| Búsqueda de secretos en el código | ✅ No hay credenciales en archivos versionados. `server/.env` está ignorado (`.gitignore:2`). `server/.env.example` no tiene valores |

## 3. Alcance: qué existe

| Feature | Estado | Evidencia |
|---|---|---|
| Registro / login (email **o** usuario) / logout / me | ✅ Existe | `server/src/routes/auth.js:37,69,84,89` |
| Cambio de nombre de usuario (con contraseña) y avatar | ✅ Existe (fuera del plan original, pedido por el usuario) | `server/src/routes/account.js:36,60,78` |
| Catálogo: búsqueda, temporada, top, detalle, tráiler | ✅ Existe | `server/src/routes/anime.js:20-38`, `server/src/services/catalog/*` |
| Listas personales (4 estados, episodios, nota 1–10) | ✅ Existe | `server/src/routes/list.js:105-141`, `server/src/services/listRules.js` |
| Noticias (feed general + por anime) | ✅ Existe | `server/src/routes/news.js:13`, `server/src/routes/anime.js:37` |
| Perfiles, búsqueda de usuarios, amigos | ✅ Existe | `server/src/routes/users.js`, `server/src/routes/friends.js` |
| Comparación de gustos | ✅ Existe (con pruebas unitarias) | `server/src/services/compatibility.js`, `client/src/pages/ComparePage.jsx` |
| Dark mode | ✅ Existe (pedido explícito del usuario) | `client/src/components/ThemeToggle.jsx` |
| **Exportación CSV / JSON** | ❌ **Falta** | Sin ruta ni UI (grep `csv|export` en `server/src`, sin resultados) |
| **Enlace público revocable** | ❌ **Falta**; solo está la tabla | `server/sql/schema.sql:55` (`share_links`); el único uso es `server/tests/helpers/testDb.js:6` |
| Pruebas con BD (auth, listas, amigos, cuenta) | ⚠️ Escritas pero **no ejecutables** | H-02 |
| Pruebas frontend / E2E | ❌ Faltan | `client/package.json` no tiene script `test` |

## 4. Hallazgos

Severidad: **CRÍTICO** bloquea al equipo o expone datos · **ALTO** fallo real o riesgo explotable · **MEDIO** bug con impacto limitado o deuda que frena · **BAJO** mejora.

### CRÍTICO

| ID | Hallazgo | Ubicación | Detalle |
|---|---|---|---|
| H-01 | **~70 % del código no está commiteado** | `git status` | Las fases 2–4, avatar y cambio de nombre son cambios sin commitear: 23 modificados/renombrados y ~45 sin rastrear, entre ellos `server/src/routes/{anime,list,news,users,friends,account}.js`, `server/src/services/catalog/*` y casi todo `client/src/{components,pages,hooks,lib}`. Un `git worktree add` desde `master` arrancaría con solo la Fase 1. **Bloquea el trabajo en worktrees.** Hay que commitear la línea base antes de crear las ramas de los agentes. |

### ALTO

| ID | Hallazgo | Ubicación | Detalle |
|---|---|---|---|
| H-02 | Las pruebas con BD no se pueden ejecutar | `server/tests/helpers/testDb.js`, `server/src/config.js:41` | Al usuario MySQL `animestack` le falta `GRANT ALL ON animestack_test.*`. 51 pruebas fallan por entorno, no por código. Sin esto no hay señal de regresión para auth, listas ni amigos. |
| H-03 | Aserciones desactualizadas en las pruebas | `server/tests/friends.test.js:138`, `server/tests/friends.test.js:190` | `toEqual({ username, createdAt })` y `toEqual({ username: 'beto' })`, pero la API devuelve además `avatarUrl: null` (`server/src/routes/users.js:44`, `server/src/routes/friends.js:123`). Fallarán en cuanto exista el GRANT. |
| H-04 | Dependencia de runtime vulnerable | `server/package-lock.json` (body-parser vía express) | DoS high (GHSA-27r3-jxmh-p828). Arreglo disponible con `npm audit fix`. |
| H-05 | Dependencia de desarrollo vulnerable | `client/package-lock.json` (vite 8.3.0) | 1 high. El riesgo es solo en desarrollo; se arregla subiendo el parche de vite. |
| H-06 | Key de RapidAPI expuesta fuera del repo | (historial de conversación; **no** está en el código) | La key se compartió en texto plano durante el desarrollo. Hay que rotarla en RapidAPI. Ninguna versión del repo la contiene (verificado con grep). |
| H-07 | Falta la Fase 5 del alcance (exportación) | `server/sql/schema.sql:55` | La tabla existe sin rutas ni UI. Es la última feature del alcance cerrado. |

### MEDIO

| ID | Hallazgo | Ubicación | Detalle |
|---|---|---|---|
| H-08 | Bloqueo mutuo posible → 500 | `server/src/routes/friends.js:69-82`, `server/src/routes/list.js:49-86` | `SELECT … FOR UPDATE` sobre una fila inexistente toma un *gap lock*. Dos operaciones cruzadas pueden dar `ER_LOCK_DEADLOCK` y solo se captura `ER_DUP_ENTRY`. **[sin verificar en ejecución]** |
| H-09 | El JWT no se puede revocar | `server/src/services/session.js:4-21`, `server/src/routes/auth.js:84` | El logout solo borra la cookie: un token robado vale 7 días. El cambio de nombre (`server/src/routes/account.js:55`) tampoco invalida los tokens anteriores. Arreglarlo exige cambiar el esquema (p. ej. `users.token_version`), así que necesita aprobación. |
| H-10 | Rutas costosas sin límite de peticiones | `server/src/routes/anime.js:18-38`, `server/src/routes/friends.js:62`, `server/src/routes/account.js:60` | Con búsquedas `q` distintas se salta la caché y se agota la cuota de RapidAPI (~250 al mes). También permite spam de solicitudes de amistad y subidas repetidas de avatar (300 KB). |
| H-11 | `trust proxy` = 1 con dos saltos previstos | `server/src/app.js:17` | Con Netlify → Render, `req.ip` podría ser el del proxy: el limitador de login sería global para todos. **[sin verificar: depende del deploy]** |
| H-12 | URLs de Jikan sin sanear; fechas inválidas lanzan error | `server/src/services/catalog/jikan.js:56-57` | Las URLs de noticias de Jikan no pasan por `safeUrl` (el RSS de ANN sí, `server/src/services/news.js:64`) y se pintan en `client/src/components/NewsList.jsx:12`. `toISOString()` sobre una fecha inválida da `RangeError` y acaba en 500. |
| H-13 | Respuesta no-JSON del proveedor → 500 en vez de 502 | `server/src/services/catalog/http.js:40` | `res.json()` sin try. |
| H-14 | Estados incompletos en Amigos | `client/src/pages/FriendsPage.jsx:114-122,168` | `requests.loading` nunca se muestra (incumple la regla de carga, error y vacío). |
| H-15 | Estado desincronizado en Amigos | `client/src/pages/FriendsPage.jsx:51-54,134` | Al aceptar desde "Solicitudes recibidas", los resultados del buscador siguen mostrando "Aceptar" con un `requestId` que ya no existe → error al pulsar. |
| H-16 | Sin Error Boundary | `client/src/main.jsx`, `client/src/App.jsx` | Un error de render deja la pantalla en blanco. |
| H-17 | `useApi.setData` puede tocar datos de otra ruta | `client/src/hooks/useApi.js:24-28`, `client/src/pages/MyListPage.jsx:22-29` | Si una edición termina después de cambiar de pestaña, el estado se actualiza contra la pestaña equivocada. Si `d` es `null`, `d.counts` lanza. |
| H-18 | Lógica de búsqueda con debounce duplicada y divergente | `client/src/components/SearchBar.jsx:39-62`, `client/src/pages/FriendsPage.jsx:32-47` | Una usa 3 caracteres / 500 ms y la otra 2 caracteres / 350 ms. |
| H-19 | Sin pruebas de frontend ni E2E | `client/package.json` | Solo hay oxlint. |
| H-20 | Barra de navegación a 375 px | `client/src/components/NavBar.jsx:59-74`, `client/src/App.css:67-72` | 4 enlaces, tema, avatar con @usuario y botón de salir, solo con `flex-wrap`: probablemente 2–3 líneas. **[sin verificar visualmente]** |

### BAJO

| ID | Hallazgo | Ubicación |
|---|---|---|
| H-21 | Un usuario llamado `search` no se puede ver: la ruta `/search` gana a `/:username` | `server/src/routes/users.js:19,41`, `server/src/validators/auth.js` |
| H-22 | Errores 4xx de body-parser que no son JSON ni de tamaño (p. ej. `encoding.unsupported`) → 500 | `server/src/middleware/errorHandler.js:9-21` |
| H-23 | Un avatar con cuerpo vacío responde 415 en vez de 400 | `server/src/routes/account.js:64-65` |
| H-24 | El servidor arranca aunque MySQL no responda | `server/src/index.js:5-11` |
| H-25 | Una caché vencida y un proveedor caído hacen que cada petición reintente antes de servir lo vencido | `server/src/services/cache.js:27` |
| H-26 | Claim `username` del JWT sin uso y que queda desactualizado al cambiar el nombre | `server/src/services/session.js:5` |
| H-27 | Código muerto | `cache.clear` (`server/src/services/cache.js:39`); import sin uso de `parseDurationMinutes` (`server/tests/jikan.test.js:2`); exports usados solo en su propio archivo: `toEntry` (`server/src/routes/list.js:14`), `AnimeCard` (`client/src/components/AnimeGrid.jsx:4`), `ApiError` (`client/src/api/client.js:4`) |
| H-28 | Duplicación | Rate limiter (`server/src/routes/auth.js:17`, `server/src/routes/account.js:18`); helper de transacción (`server/src/routes/friends.js:16` frente al patrón manual de `server/src/routes/list.js:46-86`); regex de usuario (`server/src/validators/auth.js`, `server/src/validators/users.js:3`, `client/src/pages/RegisterPage.jsx:9`, `client/src/components/ProfileSettings.jsx:9`); `qs` (`server/src/services/catalog/jikan.js:89`, `server/src/services/catalog/rapidapi.js:88`); `newUser` repetido en 4 archivos de prueba |
| H-29 | Índices | `user_anime` no tiene `(user_id, updated_at)` para el ORDER BY (`server/src/routes/list.js:100`); la búsqueda `LIKE '%q%'` de usuarios recorre toda la tabla |
| H-30 | a11y | `aria-controls` hacia un nodo que no siempre existe (`client/src/components/SearchBar.jsx:134`); `aria-label` en un `span` sin rol (`client/src/components/AnimeGrid.jsx:15`); explicaciones solo en `title` (`client/src/pages/ComparePage.jsx:104`) |
| H-31 | `client/src/App.css` monolítico (2052 líneas); sin carga diferida de rutas | `client/src/App.css` |
| H-32 | `?pagina=` por encima de la última muestra un vacío sin forma de volver | `client/src/components/CatalogResults.jsx:14`, `client/src/pages/NewsPage.jsx:24` |

### Verificado como correcto (para no reabrirlo)

- **Inyección SQL:** todo lo interpolado es constante o está validado. `${column}` sale de un ternario fijo (`server/src/routes/auth.js:74`); el `LIKE` se escapa y además se restringe con regex (`server/src/routes/users.js:21`, `server/src/validators/users.js:15`); en `migrate.js` el nombre de la base se valida con regex (`server/scripts/migrate.js:15`).
- **IDOR:** las rutas `/me/*` usan solo `req.user.id`. Las acciones de amistad comprueban que el usuario sea parte del par.
- **Avatar:** el tipo se detecta por los primeros bytes (`server/src/services/avatar.js:7`) y se sirve con `nosniff` y `CSP default-src 'none'` (`server/src/routes/users.js:61-66`).
- **Frontend:** no hay `dangerouslySetInnerHTML`, `eval` ni secretos; la sesión no se guarda en `localStorage`.
- **Migración:** `migrate.js` es idempotente (`IF NOT EXISTS` + comprobación en `information_schema`).
