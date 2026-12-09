# Informe REVIEWER-QA

Rama: `feat/qa-tests` · Base de pruebas: `animestack_qa_test` · Sin push ni merge a `master`.
Todo lo que sigue se verificó ejecutando o leyendo. Lo no comprobado lleva **[sin verificar]**.

---

## Ronda 1 (resumen; no tuvo informe)

| ID | Commits | Resultado |
|---|---|---|
| QA-01 | `ffc4a68` | H-03 arreglado (`avatarUrl` en `friends.test.js`), `newUser` en `tests/helpers/users.js`, import muerto quitado. 116/116. |
| QA-02 | `8fa8c0b` | 41 unitarias: caché, cola, cliente HTTP, validadores, avatar. |
| QA-03 | `feccc41`, `dc2a0d6` | `/api/anime/*`, `/api/news`, concurrencia y 41 pruebas de CRUD de listas, duplicados, aislamiento e inputs inválidos. |
| QA-04 | `9389ace` | E2E Playwright del flujo de listas (375 y 1280 px). |
| QA-05 | `c3a9359`, `90dcf46` | 42 pruebas de los contratos C-1 y C-2. |

Bugs confirmados en ejecución: **H-08**, que daba 500 por `ER_LOCK_DEADLOCK` en 15–17 de 20 solicitudes cruzadas y en 8–9 de 10 PUT simultáneos (lo arregló BACK-02), y **H-13**, donde un 200 no-JSON daba 500 (lo arregló BACK-04).
También hubo fallos falsos por compartir `animestack_test`. Es N-05, que LEAD-04 cerró.

---

## Ronda 2

### Tareas de QA

| ID | Commits | Resultado |
|---|---|---|
| QA-06 | `2b9bf4f`, `eba811d` | Activadas las pruebas de H-08 y H-13; sin guardas `IMPLEMENTED`. `anime.routes` y `news.routes` usan ahora un usuario real, necesario con BACK-09. **281 pasan, 0 skip, 0 todo** (×3). Integrado en `master` (`53b6b45`). |
| QA-10 | `531026d` | `client/tests/`: `setup.js`, `useApi` (8 casos), `useDebouncedQuery` (6), `FriendshipButton` (6), `ErrorBoundary` (3), `ExportMenu` (4). **27/27** (×3), lint limpio. |
| QA-07 | `2aa1521` | `e2e/tests/export-flow.spec.js`: CSV de la pestaña (nombre, BOM, cabecera, solo ese estado), JSON de toda la lista, enlace abierto en un contexto sin cookies (sin email), revocar, 404 amigable al recargar y con un token inventado, y sin scroll horizontal. **E2E `--repeat-each=3`: 12/12.** |
| QA-08 | `abb6dcb` (tras el merge `bfacb3d` de `feat/backend`) | `errors.test.js` (URL rota → 400, en `/api/public` → 404, campo de más en español), `session.test.js` (JWT `{sub,tv,iat,exp}`, token antiguo válido con versión 0, logout y cambio de nombre revocan, token revocado → 401 en **las 30 rutas con sesión** sin efectos en la BD, usuario borrado → 401 y borra la cookie, token público sensible a mayúsculas, collation `ascii_bin`), y `safeUrl` única en `validators.test.js`. **316/316** (×3). |

### QA-09 · Revisión de `feat/backend` @ `7e295e9` — **APROBADO**

Commits revisados: `0cb29fd` BACK-06, `b9f8293` BACK-07, `4ea3230` BACK-08, `0c69349` BACK-09, `fc357cb` (merge de `master`), `7e295e9` (informe).

**Comprobaciones ejecutadas**

| Comprobación | Resultado |
|---|---|
| Propiedad de archivos (`git diff --name-only master...`) | ✅ Solo `server/{src,sql,scripts}`, `server/.env.example` y `.agents/reports/dev-back.md` |
| `npm run db:migrate:test` ×2 sobre `animestack_qa_test` | ✅ La 1.ª aplica los 3 cambios; la 2.ª ninguno (idempotente) |
| Suite de la rama (`server: npm test`) | ✅ 281/281 ×3 |
| Mi suite + QA-08 contra la rama | ✅ 316/316 ×3 |
| `oxlint server/src server/scripts` | ✅ exit 0 |
| `npm audit --omit=dev` | ✅ 0 vulnerabilidades |
| Client (`npm test`) con la rama integrada | ✅ 27/27 |
| E2E con la rama integrada (`--repeat-each=3`) | ✅ 12/12 |
| Ninguna referencia a 5173 en `server/` (código y `.env.example`) | ✅ |

**Criterios de terminado del plan**

| Tarea | Criterio | Estado |
|---|---|---|
| BACK-06 | `GET /api/users/%E0%A4%A` → 400; campo extra → `fields` en español | ✅ (`errors.test.js`) |
| BACK-07 | 1 sola `function safeUrl`; JWT sin `username`; token antiguo válido; pruebas en verde | ✅ (`session.test.js`, `validators.test.js`) |
| BACK-08 | Sin 5173 en `server/` | ✅ |
| BACK-09 | Migración ×2 sin error; tras logout, la cookie vieja → 401 | ✅ |

**Puntos que pidió el Lead**

1. **¿Alguna ruta con sesión sin probar con un token revocado?** No. Todos los routers con sesión usan `requireAuth` a nivel de router, y `/auth/me` lo lleva en la propia ruta. La prueba recorre las 30 rutas (`GET`, `PUT`, `PATCH`, `DELETE`) con un token revocado: todas dan 401 y no se crean filas ni cambia el nombre.
2. **Logout y cambio de nombre.** Verificado: el logout cierra todas las sesiones, y un token ya revocado responde 204 sin tocar las sesiones nuevas (el `UPDATE … AND token_version = ?`). El cambio de nombre revoca las demás sesiones, también la cookie con la que se hizo la petición, y emite una nueva con `tv = 1`.
3. **Tokens sin `tv`.** Valen como versión 0, y dejan de valer tras el primer logout. Verificado.
4. **`routes/public.js:35`.** **No es un problema real**, solo el comentario. Tras migrar, la consulta ya distingue mayúsculas y `link.token !== token` sobra pero no hace daño. Además protege una base aún sin migrar. Recomiendo conservar la comparación y corregir el comentario.
5. **Idempotencia de `migrate.js`.** Verificado arriba.

**Hallazgos**

| # | Severidad | Ubicación | Hallazgo | Arreglo sugerido |
|---|---|---|---|---|
| R2-B1 | BAJO | `server/src/routes/public.js:35` | El comentario dice que la collation ignora mayúsculas; desde BACK-09 es `ascii_bin`. | «Defensa extra: la columna ya es `ascii_bin`, pero una base sin migrar no lo es». |
| R2-B2 | BAJO (estilo) | `server/src/services/news.js:13` | `const ANN_RSS_URL ='https…'`: falta un espacio tras el `=`. | Formatear. |
| R2-B3 | INFO (producto) | `server/src/routes/auth.js:75-88` | Cerrar sesión ahora cierra **todas** las sesiones del usuario. Era lo esperable con `token_version`, pero es un cambio visible para el usuario. | Confirmarlo con el usuario o reflejarlo en la UI («Se cerró la sesión en todos tus dispositivos»). |
| R2-B4 | INFO (operación) | — | Sin migrar, todas las rutas con sesión dan **500** (falta la columna). | Migrar `animestack`, `animestack_test` y `animestack_back_test` antes o justo con el merge. `animestack_qa_test` ✅ ya migrada. |

**Sin verificar:** el front ante una sesión revocada en navegador (que `SESSION_EXPIRED_EVENT` mande al login). Leí el código pero no lo ejecuté.

### QA-09 · Revisión de `feat/frontend` @ `1fc0d0e` — **APROBADO**

Commits revisados: `f974b1c` FRONT-06, `92c00e3` FRONT-07, `3c8e6fd` FRONT-08, `1fc0d0e` (informe). La rama no contiene `master` (`016adfc`): la integré en un worktree temporal y **el merge sale sin conflictos**.

**Comprobaciones ejecutadas** (sobre `feat/frontend` + `master`)

| Comprobación | Resultado |
|---|---|
| Propiedad de archivos | ✅ Solo `client/src/**`, `client/index.html`, `.agents/reports/dev-front.md` y `.agents/reports/front-07/*.jpg` |
| `client/tests` (27 de master + 5 nuevas de `App.routes.test.jsx`) | ✅ 32/32 ×3 (también 32/32 ×3 sobre `master`) |
| `npm run lint` | ✅ sin avisos |
| `npm run build` | ✅ 1 CSS (28,87 kB) + un chunk JS por página; JS principal 271 kB |
| `npm audit` (client) | ✅ 0 |
| `TODO(BACK-05)` en `client/src` | ✅ 0 |
| E2E | ⏭️ No lo corrí: lo corre el Lead al integrar (puertos y `animestack_test` son suyos ahora) |

**FRONT-07: estilos (App.css → 7 hojas)**

- **Ninguna regla perdida ni nueva.** El App.css de `master` y la concatenación de las 7 hojas en el orden de `App.jsx` (sin comentarios) tienen los mismos 299 bloques.
- **Orden.** Se movieron dos grupos: el panel de búsqueda (`.search-*`, `.spinner-small`, `.tabs{overflow-y}`) subió a `catalog.css`, y la portada y las noticias quedaron detrás. Comprobé los pares invertidos sin tener en cuenta el `@media`, porque no suma especificidad: **0 conflictos**, es decir, ningún mismo selector con la misma propiedad y valores distintos. Tampoco hay ningún par invertido que comparta clase en el último compuesto con una propiedad en común. Así que la cascada no cambia.
- **CSS compilado.** Comparé el build de `master` con el de la rama. Solo difiere cómo el minificador agrupa un `@media (width>=900px)`. Las reglas sensibles al orden mantienen el mismo orden relativo en los dos builds: `.latest-news{top:1rem}` → `top:calc(navbar)`, la transición global → `.navbar{transition…}` del `@media` → `.navbar{transition:none}` (reduced motion).
- **Lazy y estilos.** Las 7 hojas se importan en `App.jsx`, no en las páginas. Salen en un único CSS del bundle principal, así que la carga diferida no altera el orden de los estilos.
- **Visual:** no hice capturas propias **[sin verificar por QA]**. FRONT informa de 65 vistas a 375 y 1280 px, en claro y oscuro, con 0 diferencias de estilos calculados, y adjunta capturas.

**FRONT-07: Suspense y estados**

- Las 12 páginas usan `lazy` y quedan dentro de **un** `<Suspense fallback={<Loader />}>` en `<main>`: la `NavBar` se mantiene mientras carga. `Loader` tiene `role="status"` y el texto «Cargando…».
- Si falla la carga de un chunk, lo recoge el `ErrorBoundary` global de `main.jsx`, que muestra «Recargar».
- Prueba nueva, `client/tests/App.routes.test.jsx` (commit `252c71f`, mío): `/login`, `/registro`, ruta protegida → login, 404 y `/compartida/:token` → 404 amigable, con las páginas lazy reales.

**FRONT-08: sin cambio de comportamiento**

- `USERNAME_RE` (`^[a-zA-Z0-9_]{3,30}$`) y `USERNAME_PARTIAL_RE` (`^[a-zA-Z0-9_]*$`) son equivalentes a las regex que sustituyen. La definición queda en un solo sitio (`lib/validation.js`).
- `THEME_STORAGE_KEY` = `'animestack-theme'`, igual que en `index.html`, donde se mantiene con un comentario.
- `ApiError` y `AnimeCard` ya no se exportan y nadie los importa (lo confirman el build y las pruebas).

**Hallazgos**

| # | Severidad | Ubicación | Hallazgo | Arreglo sugerido |
|---|---|---|---|---|
| R2-F1 | BAJO | `client/src/App.jsx` (`<Suspense>`), `client/src/main.jsx` | Con carga diferida, un chunk que no carga (sin red, o tras un deploy con hashes nuevos) lanza un error que solo recoge el `ErrorBoundary` raíz. Toda la app, `NavBar` incluida, se sustituye por el aviso. «Recargar» lo resuelve, pero se pierde la navegación. | Un `ErrorBoundary` dentro de `<main>` alrededor del `Suspense`, que se reinicie al cambiar de ruta. No bloquea. |
| R2-F2 | INFO | `.agents/reports/front-07/*.jpg` | Unos 590 kB de imágenes binarias en el repo. | Decisión del Lead: dejarlas o adjuntarlas fuera del repo. |
| R2-F3 | INFO | `CLAUDE.md:7` | Sigue mencionando `App.css` (lo avisa FRONT; el archivo es del Lead). | Actualizar a `styles/*.css`. |
| R2-F4 | INFO | FRONT-06 | El CSV usa `,` (contrato C-1): en un Excel configurado con `;` sale en una sola columna. | Si molesta, documentarlo o abrir una tarea para un `sep=,` / formato regional (fuera de esta ronda). |

**Sin verificar:** E2E sobre la rama integrada (lo corre el Lead), Safari y capturas propias.

## Ronda 3

Plan: `.agents/PLAN-R3.md`. Rama `feat/qa-tests` (`git merge --ff-only master` desde `660796e`). Base de pruebas: `animestack_qa_test`. No corrí el E2E ni usé los puertos 3100 y 5180 (son del Lead).

### Tareas de QA

| Tarea | Estado | Commit |
|---|---|---|
| QA-11 logout por dispositivo + C-1 v2 (`sep`) | ✅ 331/331 contra `feat/backend` @ `2d24096` | `9c8ce43` |
| QA-12 `csvSeparator`, URL de `ExportMenu`, boundary de página | ✅ 55/55 contra `feat/frontend` @ `aa2fcb3` | `0807dd4` |
| QA-13 revisión de `feat/frontend` | ✅ APROBADO (abajo) | — |
| QA-13 revisión de `feat/backend` | ✅ APROBADO (abajo) | — |

**QA-12, verificado ejecutando.** Usé un worktree temporal y separado de `feat/frontend` @ `aa2fcb3` con mis `client/tests/`: `npx vitest run` dio **55/55** (32 que ya había y 23 nuevas). Sobre `master`, las nuevas fallan donde deben: `lib/csv.js` no existe, `sep` no se manda y el boundary no está (9 fallos y un archivo que no carga). Por eso **`client/tests` en `feat/qa-tests` solo queda en verde una vez integrada `feat/frontend`**.

- `tests/csv.test.js`:
  - `es-ES`, `es-AR` y `de-DE` → semicolon; `en-US`, `es-MX` y `en-GB` → comma.
  - Un locale inválido (`'no es un locale!'`, `'es_ES_'`, `''`) → comma, sin lanzar.
  - Si `Intl.NumberFormat` lanza → comma.
  - Sin argumento usa `navigator.language`.
- `tests/ExportMenu.test.jsx`:
  - Con `es-ES`, el CSV manda `sep=semicolon`, con o sin `status`.
  - Con `en-US` y `es-MX`, el CSV no manda `sep`.
  - Con `es-ES`, el JSON no manda `sep`.
- `tests/App.boundary.test.jsx`:
  - Una página que falla al dibujar y un chunk que no se puede importar (los dos con `vi.mock`) muestran el aviso dentro del único `<main>`. La `NavBar` (`nav` «Cuenta» y el logo) sigue fuera de `<main>`, y no aparece el aviso a página completa.
  - «Reintentar» llama a `location.reload()`.
  - Al pulsar «Iniciar sesión» en la `NavBar`, se limpia el error y se ve el login.
  - Pruebas unitarias de `ErrorBoundary`:
    - usa `fallback`;
    - sigue en error mientras no cambie `resetKey`;
    - se recupera cuando cambia;
    - si la ruta nueva también falla, el aviso se mantiene.

**QA-11 (commit `9c8ce43`).**

- `server/tests/session.test.js`:
  - Logout en A → 204, la cookie se borra y A da 401. La sesión B del mismo usuario sigue con 200 en `/auth/me` y `/me/list`.
  - El logout no cambia `token_version`.
  - Logout sin cookie o con una cookie basura → 204.
  - Se documenta que una copia del token sigue siendo válida tras el logout. Es una consecuencia de la decisión de §0.
  - El cambio de nombre sigue revocando las demás sesiones.
  - El token antiguo sin `tv` y el barrido de las 30 rutas ahora se revocan con un cambio de nombre desde otra sesión.
- `server/tests/export.test.js`:
  - Sin `sep` el resultado es igual que con `sep=comma`.
  - Con `sep=semicolon`:
    - la cabecera va con `;`;
    - «Steins;Gate» sale entre comillas;
    - «Hello, World» y el título de Re:Zero (con `,`, `"` y salto de línea) vuelven intactos al parsear con `;`;
    - se respetan el filtro `status` y la neutralización de fórmulas.
  - `sep` ∈ {`tab`, `Semicolon`, `COMMA`, `%3B`, `pipe`} → 400 con `fields.sep` (mensaje propio, no el de zod por defecto).
  - JSON con `sep=comma|semicolon` → 200 y el mismo documento.
  - `helpers/csv.js#parseCsv` acepta el separador.
- Añadidas tras el aviso de DEV-BACK:
  - `sep` vacío, repetido, o inválido con `format=json` → 400 con `fields.sep` = «El separador debe ser comma o semicolon».
  - Con `;`, una celda que solo tiene una coma no se entrecomilla.
- Se quitó «un token ya revocado no puede cerrar las sesiones nuevas»: con BACK-10 ya no prueba nada, como avisó DEV-BACK.
- Contra `master` fallan solo las pruebas que dependen de BACK-10/11. Contra `feat/backend` @ `2d24096`: **331/331**.
  - Ejecuté la suite en un worktree temporal y separado de la rama, con mis `server/tests` y mi `.env` (`animestack_qa_test`).
  - Antes, en `64b3bd3`, también dio 331/331.
- `server/tests` en `feat/qa-tests` solo queda en verde una vez integrada `feat/backend`.

### QA-13 · Revisión de `feat/frontend` @ `aa2fcb3` — **APROBADO**

Comandos (en el worktree temporal de la rama): `npm run lint` (oxlint), 0 avisos; `npm run build`, OK; `npx vitest run`, 55/55 con las pruebas de QA-12.

**FRONT-10 (`lib/csv.js`, `ExportMenu.jsx`).** Cumple C-1 v2:
- `formatToParts(1.5)` busca el `decimal`. Ante cualquier excepción (`RangeError` con un locale inválido) devuelve `comma`.
- `ExportMenu` solo añade `sep` cuando `format === 'csv'` y el separador es `semicolon`, así que con `comma` no se manda nada (compatible con v1).
- Comprobé en Node 24 los decimales de `es-ES`, `es-AR` y `de-DE` (`,`) y de `en-US`, `es-MX` y `en-GB` (`.`), y que los tres locales inválidos lanzan `RangeError`.

**FRONT-11 (`App.jsx`, `ErrorBoundary.jsx`).**
- El boundary está dentro de `<main>`, alrededor del `Suspense`, así que la `NavBar` queda fuera.
- `getDerivedStateFromProps` reinicia al cambiar `resetKey` durante el render, de modo que un fallo de la ruta nueva no se borra (lo cubre una prueba).
- Sin `fallback`, el boundary raíz se comporta igual que antes: las 3 pruebas de `ErrorBoundary.test.jsx` siguen en verde.
- Que la página que falló siga fallando hasta recargar es lo esperable: React guarda el rechazo del `lazy`. «Reintentar» recarga, así que está cubierto.

**Hallazgos**

| # | Severidad | Ubicación | Hallazgo | Arreglo sugerido |
|---|---|---|---|---|
| R3-F1 | BAJO | `client/src/lib/csv.js` | Se mira el idioma del navegador, pero Excel usa la configuración regional del sistema. Si no coinciden, el CSV puede abrirse en una sola columna. Lo documenta FRONT. | Aceptable para la decisión de §0. Si hiciera falta, ofrecer un selector manual (fuera de alcance). |
| R3-F2 | INFO | `client/src/App.jsx` (`resetKey={pathname}`) | Cambiar solo la query (p. ej. `?estado=`) no reinicia el boundary. Lo documenta FRONT. | Ninguno: con «Reintentar» o con otra ruta se sale. |

**Sin verificar por QA:** el comportamiento con la red cortada en un navegador real (FRONT informa 16/16 en Chrome y Firefox), un CSV con `;` de punta a punta (requiere BACK-11) y el E2E (lo corre el Lead).

### QA-13 · Revisión de `feat/backend` @ `2d24096` — **APROBADO**

Commits: `28e889d` (BACK-10), `7f406e7` (BACK-11), `64b3bd3` y `1482526` (BACK-12, solo comentarios y un espacio; `schema.sql` solo cambia un comentario, sin DDL), y los informes `c526c13` y `2d24096`. Leí el diff completo de `server/src` y `server/sql` contra `master`, y corrí la suite completa: 331/331.

**BACK-10 (`routes/auth.js`).**
- `POST /logout` ahora solo hace `clearSessionCookie` y responde 204: ya no lee el token ni hace el `UPDATE token_version`.
- `verifySession` deja de importarse en `auth.js`. Sigue en uso en `requireAuth.js`, y `pool` sigue en uso en `auth.js`: no quedan imports muertos.
- `requireAuth` no cambia de comportamiento: cambiar el nombre sigue subiendo la versión, y las pruebas lo cubren.

**BACK-11 (`validators/export.js`, `services/csv.js`, `routes/export.js`).**
- `sep: z.enum(['comma','semicolon']).default('comma')`, con mensaje en español. Un valor vacío, repetido (array) o desconocido → 400, también con json, como confirmó el Lead.
- `toCsv(header, rows, separator = ',')` comprueba si hace falta entrecomillar con el separador elegido (`text.includes(separator)`) más `"`, `` y `
`.
- La neutralización de fórmulas se mantiene. BOM, CRLF, columnas y cabeceras no cambian.

**Hallazgos**

| # | Severidad | Ubicación | Hallazgo | Arreglo sugerido |
|---|---|---|---|---|
| R3-B1 | INFO | `routes/auth.js` (logout) | Consecuencia aceptada de §0: una copia del token sigue siendo válida tras el logout, hasta que caduca (7 días) o se cambia el nombre. Queda documentado con una prueba. | Ninguno ahora. Si se quisiera «cerrar todas las sesiones», haría falta una acción propia (fuera de alcance). |

**Sin verificar por QA:** abrir en un Excel en español un CSV con `;` y el E2E sobre la integración (los corre el Lead).

### QA-14 · E2E de exportación con C-1 v2 (commit `5822e33`)

Sobre `master` @ `da391bc`. `e2e/tests/export-flow.spec.js`:
- Con el `locale: 'es-ES'` global (sin tocar el config), el CSV de la pestaña «Visto»:
  - pide `{format:'csv', status:'watched', sep:'semicolon'}`;
  - trae la cabecera con `;` y la fila `1;Cowboy Bebop;watched;26;26;9;…`.
- El JSON pide solo `{format:'json'}`.
- Nuevo `describe` con `test.use({ locale: 'en-US' })`:
  - comprueba que `navigator.language` es `en-US`;
  - el CSV no manda `sep` y sale con `,`, tanto la cabecera como la fila.
- `download()` captura la petición `/api/me/export?` con `waitForRequest` para comprobar la query.

`npx playwright test`: **6/6** (375 y 1280 px). El back usó `animestack_qa_test`, la base de mi worktree, y los puertos 3100 y 5180 quedaron libres al terminar.

## Después de la ronda 3

### QA-15 · Revisión de BACK-13 (SSL hacia MySQL) en `feat/backend` @ `f7fe806` — **APROBADO**

Base `main` @ `39f17aa` (rama `feat/qa-tests` actualizada con `git merge --ff-only main`). Commits: `77e3731` y `f53ce06` (BACK-13), y los informes `b2128cb` y `f7fe806`. Leí el diff completo de `server/src`, `server/scripts` y `.env.example`.

**Comportamiento.**
- `dbSslOptions(value)` convierte los `\n` literales en saltos reales y recorta los espacios de alrededor.
  - Si no queda nada → `{}`: el spread no añade `ssl`, así que `config.db.ssl` queda `undefined`, igual que hoy.
  - Si queda algo → `{ ssl: { ca, rejectUnauthorized: true, verifyIdentity: true } }`.
- Se usa en los dos sitios que abren conexiones: `config.db`, que alimenta el `createPool` de `db.js`, y el `createConnection` de `scripts/migrate.js`. No hay más `createPool` ni `createConnection` en `server/` (lo comprobé con grep).
- En `mysql2` 3.24.5 (`lib/base/connection.js`), `verifyIdentity` activa `Tls.checkServerIdentity` con `servername = host`. Si el host es una IP, `servername` queda `undefined` y no se comprueba el nombre. `.env.example` ya avisa de que `DB_HOST` tiene que ser un nombre que figure en el certificado.

**Pruebas** (`server/tests/dbSsl.test.js`, 11, commit de QA-15):
- `undefined`, `null`, cadena vacía, solo espacios y solo `\n` literales → `{}` y sin `ssl`.
- Un PEM con saltos reales → las tres opciones.
- Un PEM en una línea con `\n` literales → el mismo PEM normalizado, sin `\n` literales y en 4 líneas.
- Los espacios y saltos sobrantes se recortan.
- `config.js` recargado con `vi.stubEnv` y `vi.resetModules`: sin `DB_SSL_CA` no hay `ssl`; con ella, `config.db.ssl` lleva las tres opciones y el resto de `config.db` no cambia.

Resultado: la suite completa en un worktree temporal y separado de `f7fe806`, con mi `.env` (`animestack_qa_test`), dio **342/342** (las 331 que ya había + 11).

**Hallazgos**

| # | Severidad | Ubicación | Hallazgo | Arreglo sugerido |
|---|---|---|---|---|
| R4-B1 | INFO | Rama | `feat/backend` sale de `cbef1fe`, anterior a `39f17aa`. Por eso `git diff main..feat/backend` muestra como borrados `netlify.toml` y `render.yaml`. Un merge normal los conserva, porque la rama no los toca. | Integrar con merge, o rebasar antes sobre `main`. No hacer un checkout de la rama encima de `main`. |
| R4-B2 | INFO | `dbSsl.js` + mysql2 | Si `DB_HOST` es una IP, mysql2 no comprueba el nombre aunque `verifyIdentity` sea `true` (solo valida la cadena). Ya está documentado en `.env.example`. | Ninguno: Aiven da un nombre de host. |

**Sin verificar por QA:** una conexión TLS real contra Aiven, tanto el pool como `npm run db:migrate`, y que el certificado de Aiven incluya el nombre del host del servicio.

### QA-16 · Concurrencia en el límite de enlaces públicos (commit de QA-16)

En `server/tests/concurrency.test.js` hay 3 pruebas nuevas, contra `animestack_qa_test`:
- 9 enlaces activos y 8 `POST` simultáneos → ningún 500; exactamente un 201 y siete 409 con el mensaje del límite; quedan **10** activos, en la base y en `GET /api/me/share-links`. No hay ningún 400: el contrato solo da 409 al pasar el límite.
- Desde cero, 15 `POST` simultáneos → exactamente 10 creados (201), 5 con 409 y 10 activos.
- Dos usuarios con 9 cada uno y 4 + 4 `POST` intercalados en paralelo → un 201 por usuario y 10 activos cada uno: el límite es por usuario.

Resultados:
- `main` @ `a4a956a`: 6/6 en `concurrency.test.js`, tres veces seguidas. En MySQL ya pasaba antes de BACK-14, porque el bloqueo de `users` ya ponía en fila las creaciones. El caso que arregla BACK-14 solo aparece con el snapshot de TiDB.
- `feat/backend` @ `a9e77ba`: la suite completa dio **345/345** (342 + 3) y `concurrency.test.js` quedó estable en 5 corridas.
- Contra TiDB lo corre el Lead **[sin verificar por QA]**.

### QA-13 · Revisión de BACK-14 en `feat/backend` @ `a9e77ba` — **APROBADO**

Base `main` @ `a4a956a`. Commits: `891ad4b` (BACK-14) y `a9e77ba` (informe). Leí el diff completo y todas las consultas que corren dentro de `withTransaction`.

- **`shareLinks.js`:**
  - El conteo pasa de `COUNT(*)` a `SELECT id … FOR UPDATE`, y se compara `active.length >= 10`.
  - Una lectura con lock es una lectura actual: en TiDB (modo pesimista) y en MySQL ve lo confirmado por otras transacciones, no el snapshot del inicio.
  - Se mantiene el `FOR UPDATE` sobre `users`, que es el que pone en fila las creaciones, así que no aparecen deadlocks nuevos: ningún 500 en las pruebas.
- **`list.js`:**
  - La lectura final de `updateEntry` usa `findEntry(…, { lock: true })`. La firma ya aceptaba `{ lock }` (línea 35), así que no cambia nada más.
  - La fila ya está bloqueada por el `INSERT` o el `UPDATE` de la misma transacción, por lo que el lock no añade esperas.
- **Resto de lecturas dentro de transacciones:**
  - `friends.js` ya lee la pareja con `findPair(…, { lock: true })`.
  - El `SELECT … WHERE id = insertId` final de `shareLinks.js` lee la propia inserción, y una transacción siempre ve sus propias escrituras.
  - Las demás lecturas usan `pool.query`, fuera de transacción.
  - No encontré otra lectura sin lock que decida algo dentro de una transacción.

**Hallazgos**

| # | Severidad | Ubicación | Hallazgo | Arreglo sugerido |
|---|---|---|---|---|
| R4-B3 | INFO | `db.js` (`RETRYABLE`) | En TiDB, el choque entre transacciones puede llegar como «Write conflict» (error 9007) en vez de `ER_LOCK_DEADLOCK`, sobre todo en modo optimista. No se reintentaría y daría 500 **[sin verificar: depende del modo de transacción de TiDB Cloud Starter, pesimista por defecto]**. | Si aparece al correr contra TiDB, añadir ese código a `RETRYABLE`. |

**Sin verificar por QA:** la ejecución contra TiDB Cloud Starter (la hace el Lead).

### QA-17 · Pruebas de `DB_SSL_CA` con BACK-15 (commit de QA-17)

`server/tests/dbSsl.test.js` reescrito, con 28 pruebas:
- El PEM de prueba es determinista, con líneas de 64 caracteres y una última más corta; se compara contra el PEM normalizado.
- Formas de pegarlo, todas → el mismo PEM con las tres opciones:
  - saltos reales;
  - CRLF;
  - `\n` y `\r\n` literales;
  - **espacios en lugar de saltos (Render)**;
  - entre comillas dobles o simples;
  - con sobrantes alrededor;
  - con un cuerpo en una sola línea larga.
- El resultado no lleva `\n` literales ni `\r`, y el cuerpo va sin espacios.
- Bundle de 2 bloques pegado con espacios → 2 bloques normalizados, en orden.
- **Certificados reales** (`tls.rootCertificates`, sin red):
  - una CA pegada con espacios vuelve a dar el mismo `fingerprint256` y `tls.createSecureContext({ ca })` la acepta;
  - un bundle real con `\n` literales da los 2 certificados.
- Sin bloque válido → lanza «DB_SSL_CA no tiene un certificado PEM válido». Los casos: texto suelto, BEGIN sin END, bloque vacío, caracteres fuera de base64 y otro tipo de bloque.
- `config.js` recargado:
  - sin valor, no hay `ssl`;
  - con el valor pegado con espacios, el PEM queda normalizado;
  - con un valor inválido, la importación falla con el error en español.

Resultados:
- `feat/backend` @ `7bb5724`: la suite completa dio **362/362** en un worktree temporal y separado, con `animestack_qa_test`.
- `main`: fallan 16 de las 28 pruebas de `dbSsl.test.js`, que dependen de BACK-15, así que hay que integrarlas juntas.

### QA-13 · Revisión de BACK-15 en `feat/backend` @ `7bb5724` — **APROBADO**

Base `main` @ `8d0ae6c`. El commit `7bb5724` solo cambia `server/src/dbSsl.js`.

- `value.replace(/\[rn]/g, '\n').trim()`: si no queda nada → `{}`, igual que antes.
- `normalizePem` hace cuatro pasos:
  1. toma cada bloque `BEGIN/END CERTIFICATE` sin ser codiciosa;
  2. quita todo el espacio en blanco del cuerpo, lo que cubre espacios, CRLF y tabs;
  3. descarta los cuerpos que no son base64;
  4. rearma los que quedan a 64 caracteres.

  Las comillas de alrededor quedan fuera del bloque y se ignoran.
- Si había valor y no queda ningún bloque, lanza el error.
- Comprobado ejecutando:
  - `node src/index.js` y `node scripts/migrate.js --test` con `DB_SSL_CA='no es un pem'` terminan con código distinto de 0 y el mensaje en español, sin llegar a escuchar ni a conectar.

**Pregunta del Lead: un bloque corrupto dentro de un bundle con otros buenos se descarta sin aviso.**

Comprobado: con una CA real + un bloque `MIIB*corrupto*` quedaba 1 bloque y no había error. Lo mismo pasa si el último bloque se trunca (BEGIN sin END).

En mi opinión **debería fallar**, por tres razones:
- El valor se pega a mano, y un bloque roto indica casi siempre un pegado incompleto.
- Si el bloque descartado es justo la CA que firma el servidor, el arranque «funciona», pero la conexión falla después con `unable to get local issuer certificate`, que es justo el error confuso que BACK-15 quiere evitar.
- Es coherente con el criterio del propio código: «Mejor no arrancar que intentar conectar sin la CA».

No bloquea la integración (R4-B4).

**Hallazgos**

| # | Severidad | Ubicación | Hallazgo | Arreglo sugerido |
|---|---|---|---|---|
| R4-B4 | BAJO | `server/src/dbSsl.js` (`normalizePem`) | Un bloque que no es base64, o un BEGIN sin END dentro de un bundle con otros válidos, se descarta sin aviso, y puede dejar fuera la CA necesaria. | Lanzar el mismo error si el número de `-----BEGIN CERTIFICATE-----` no coincide con el de bloques válidos. Si se hace, puedo añadir 2 pruebas: bloque corrupto y último bloque truncado. |
| R4-B5 | INFO | `server/src/index.js` | El error se lanza al importar `config.js`, fuera del `try` de `checkConnection`, así que sale como excepción sin capturar: con traza y el código del `throw`, no con una línea limpia como «No se pudo conectar a MySQL». El mensaje sí aparece y el proceso termina con un código distinto de 0. | Opcional: aceptable para un error de configuración en el arranque. |

**Sin verificar por QA:** conectar con el valor que guarda Render contra TiDB Cloud (lo reprodujo el Lead), y cuál es la CA concreta que usa TiDB Cloud Starter.

### QA-18 · Pruebas de BACK-16 e intermitencia de las solicitudes cruzadas (commit de QA-18)

**Pruebas nuevas**
- `server/tests/dbSsl.test.js`, +8 (R4-B4). Todos lanzan el error en español:
  - bundle con un bloque corrupto al final, al principio o en medio (este, pegado con espacios);
  - último bloque sin END, también con `\n` literales;
  - un bloque sin END en medio;
  - un bundle real (`tls.rootCertificates`) con el segundo truncado.

  Un bundle sano de 2 sigue funcionando.
- `server/tests/startupErrors.test.js`, nuevo, 4 pruebas (R4-B5):
  - Lanza el proceso de verdad con `spawnSync`, `PORT=0` y un timeout de 20 s.
  - Casos:
    - `src/index.js` con `DB_SSL_CA` inválida;
    - `src/index.js` con un bundle que tiene un bloque roto;
    - `src/index.js` con `JWT_SECRET` corto (otro error de configuración);
    - `scripts/migrate.js --test` con `DB_SSL_CA` inválida.
  - En todos, stderr = **una línea** con el mensaje exacto, ninguna línea `at …`, stdout vacío y código **1**. El proceso termina solo, sin señal.
  - El test carga `dotenv/config` y pasa el entorno al hijo, así que no depende de su directorio.

**Prueba intermitente: «20 solicitudes cruzadas en paralelo»**

Medido en `main` con un script de diagnóstico fuera del repo, contra `animestack_qa_test`: 60 rondas de 20 peticiones simultáneas (10 parejas A⇄B) por escenario.

| Escenario | Rondas con una pareja sin fila | 409 «Inténtalo otra vez» | 5xx | Parejas con 2 filas |
|---|---|---|---|---|
| `friendships` vacía | 1/60 | 23 de 1200 (1,9 %) | 0 | 0 |
| Con 30 amistades ajenas | 1/60 | 17 de 1200 (1,4 %) | 0 | 0 |

Coincide con lo que vio DEV-BACK: ~1 de cada 60 rondas, y nunca un 500 ni un duplicado. Cuando las dos peticiones de una pareja agotan los 3 intentos (`retries = 2`, con espera de 20–90 ms), las dos reciben **409 «Hubo otra operación al mismo tiempo. Inténtalo otra vez.»**. Es el resultado que define el contrato de BACK-02 para `withTransaction`. Lo que hay que corregir es **la prueba**, no el producto.

No recomiendo subir los reintentos, por tres motivos:
- El escenario es artificial: 20 peticiones simultáneas con un pool de 10 conexiones, y la misma pareja enviándose la solicitud a la vez.
- El resultado ya es consistente: no hay filas dobles, el usuario recibe un mensaje claro y basta con repetir.
- Subir los reintentos solo baja la probabilidad, pero alarga la espera del peor caso.

**[Sin medir: no se puede cambiar `retries` sin tocar el código de la app]**

La prueba ahora comprueba:
- ningún 5xx, y estados en {200, 201, 409};
- todo 409 trae uno de los dos mensajes del contrato;
- ≤ 10 parejas con fila y ninguna con 2;
- **nº de 201 = nº de filas**: cada fila la crea exactamente un 201;
- los 409 de reintento son ≥ 2 × las parejas sin fila.

`concurrency.test.js` quedó estable en **20/20** corridas sobre `3505807`.

**Resultados**
- `feat/backend` @ `3505807`: la suite completa dio **374/374** en un worktree temporal y separado, con `animestack_qa_test`.
- `main`: fallan exactamente las 11 pruebas que dependen de BACK-16 (7 de `dbSsl` y las 4 de arranque); `concurrency` pasa.

### QA-13 · Revisión de BACK-16 en `feat/backend` @ `3505807` — **APROBADO**

Base `main` @ `c417a55`. Cambia `dbSsl.js`, `index.js`, `scripts/migrate.js` y `CLAUDE.md`.

- **`dbSsl.js` (R4-B4).** Cuenta los `-----BEGIN CERTIFICATE-----` del texto y, si no coinciden con los bloques válidos, devuelve `''`, lo que lanza el error. Cubre los tres casos:
  - un bloque corrupto en cualquier posición;
  - un bloque sin END al final;
  - un bloque sin END en medio. La regex no codiciosa se traga el BEGIN siguiente, el cuerpo deja de ser base64 y se descarta.
- **`index.js` (R4-B5).**
  - `config.js` se importa de forma dinámica con `.catch` → `console.error(err.message)` y `process.exit(1)`.
  - `app.js` y `db.js` se importan después, así que cualquier error de configuración (`JWT_SECRET`, `CATALOG_PROVIDER`, `DB_SSL_CA`…) sale en una línea; lo comprobé con `JWT_SECRET` corto.
  - Que `process.exit` corte dentro del `.catch` evita la desestructuración de `undefined`.
- **`migrate.js`:** calcula `sslOptions` con un `try` antes de conectar, y sale igual.

**Hallazgos:** ninguno nuevo. R4-B4 y R4-B5 quedan resueltos.

**Sin verificar por QA:** el arranque en Render con un valor real roto.

## Ronda 4 — títulos en inglés (contrato C-4)

Plan: `.agents/PLAN-R4.md`. Rama `feat/qa-tests` (`git merge --ff-only main` desde `d9920ca`). Base de pruebas: `animestack_qa_test`, migrada con `scripts/migrate.js --test` de `feat/backend` (2 pasadas: la segunda no agrega nada).

### QA-19 · Pruebas (commit `a1b68d3`)

**Servidor**
- `englishTitles.test.js`, 26 pruebas nuevas:
  - **Esquema:** `title_english` es `varchar(255)` NULL y va justo después de `title`. Dentro de la suite hay además una migración `--test` lanzada dos veces, cuya segunda pasada no agrega columnas.
  - **Guardar:**
    - al agregar se guarda el inglés, o `''` si no lo hay (la API devuelve `null`), recortado a 255;
    - con `NULL`, el `PUT` consulta el catálogo **una vez** y los siguientes ninguna;
    - con `''` no consulta;
    - `PATCH` nunca consulta;
    - si el catálogo falla y solo faltaba el inglés → **200** sin inglés, y se vuelve a pedir después (decisión 1);
    - si también falta `episodes_total`, el error se propaga (503);
    - un `episodes_total` ya conocido no se pisa (decisión 2).
  - **Endpoints:** `titleEnglish` en `GET /me/list`, `GET /me/list/:id`, `PUT` y `PATCH`, `GET /users/:u/list`, `GET /public/share/:token`, y en `common[]` y `recommendations[]` de `GET /friends/:u/compare`. Un `''` en la base sale como `null`.
  - **Orden de compare por el título visible (decisión 5):** `common` sale Alpha / Alpha-jp / Zulu (por el original saldría Alpha-jp, Beta, Zeta), y `recommendations` desempata igual.
  - **`backfillTitles` (decisiones 3 y 4):**
    - cada `mal_id` se consulta una vez aunque lo tengan dos usuarios;
    - es idempotente (la 2.ª pasada da `pending: 0` y 0 consultas);
    - si otra fila ya tiene el dato, lo copia sin consultar;
    - conserva `updated_at`;
    - un 404 deja NULL y no corta;
    - un 503 corta en la 1.ª consulta;
    - 3 fallos seguidos cortan, y los 404 no cuentan como seguidos.
  - **Script `db:backfill-titles`:** proceso hijo con `CATALOG_PROVIDER=fixture`, sin red.
    - sin fallos → código 0, y una 2.ª corrida con 0 pendientes;
    - con un 404 → código 1, y guarda los demás.
- **Pruebas del contrato viejo, actualizadas:**
  - `export.test.js` indexa las columnas por nombre (`C.title`, `C.status`…), así que ya no depende de las posiciones. Añade 3 pruebas de C-1 v3:
    - `title_english` justo después de `title`, vacío si no hay inglés;
    - con `sep=semicolon`, un inglés con `;`, `,` y `"` vuelve intacto;
    - el JSON trae `titleEnglish`.
  - Se añadió `titleEnglish` a las claves exactas de `list.crud.test.js` y de `shareLinks.test.js`.
- `feat/backend` @ `38d3458`: **403/403**. Sobre `main` fallan solo las pruebas que dependen de BACK-17.

**Cliente**

`client/tests/titles.test.jsx`, 14 pruebas:
- `displayTitle`: inglés, o el original con `null`, `''` o sin la clave;
- `originalTitle`: solo con inglés distinto;
- `compareByTitle`;
- `OriginalTitle`: `span.original-title` con `title=`, o nada;
- `AnimeGrid`: inglés como principal y el subtítulo solo en la tarjeta con inglés distinto, justo después del título.

Sobre la integración de las dos ramas: **69/69**, `lint` sin avisos y `build` OK.

**E2E** (sobre la integración local de `38d3458` + `4a8972c`, puertos 3100 y 5180, `animestack_qa_test`): **8/8** a 375 y 1280 px.
- `export-flow.spec.js`: la cabecera C-1 v3 en es-ES (`;`) y en en-US (`,`), y la fila `1;Cowboy Bebop;Cowboy Bebop;watched;…`.
- `titles.spec.js`, nuevo, con el 5114:
  - En Explorar, la ficha y Mi lista, el principal es «The Alchemist of Steel: Brotherhood» y debajo va «Fullmetal Alchemist: Brotherhood».
  - El subtítulo tiene el **color calculado de `--text-muted`** y es distinto del título.
  - Va en una línea (`nowrap` + `ellipsis`), y no hay scroll horizontal.
  - Cowboy Bebop, con el mismo nombre en los dos idiomas, sale sin subtítulo.

Verifiqué todo en un worktree temporal y separado. Allí hice un merge local de las dos ramas, sin mover ninguna, y luego lo borré.

### QA-13 · Revisión de `feat/backend` @ `38d3458` (BACK-17) — **APROBADO**

Commits `dfee486` y `38d3458` (fixture). Leí el diff completo.
- **Esquema y migración:** la columna está en `schema.sql` y en `ADDED_COLUMNS` (`AFTER title`). Migración idempotente, comprobado.
- **`list.js`:**
  - `toEntry` convierte `''` en `null`.
  - El `PUT` refresca cuando falta el total o `title_english IS NULL`.
  - El `try/catch` solo traga el error cuando no hacía falta la ficha, y `episodes_total ?? anime.episodes` no pisa lo conocido.
  - Al refrescar también actualiza el título, la imagen y los géneros, lo cual es inofensivo.
- **`englishTitles.js`:**
  - `MAX(title_english)` por `mal_id` como dato «conocido» es correcto: `''` también cuenta como consultado.
  - El `UPDATE … WHERE title_english IS NULL` no pisa lo que ya estaba.
  - `updated_at = updated_at` se cumple.
  - El script sale con 1 si hubo fallos y siempre cierra el pool.
- **`public.js` y `compatibility.js`:** exponen `titleEnglish` y ordenan por el título visible.
- Las 5 decisiones de BACK quedan cubiertas con pruebas.

**Hallazgos**

| # | Severidad | Ubicación | Hallazgo | Arreglo sugerido |
|---|---|---|---|---|
| R4-B6 | INFO | `routes/list.js` (`PUT`) | Hasta que corra el relleno, cada fila con `NULL` gasta **una** consulta del catálogo en su primer `PUT`, por usuario y no por `mal_id`. Con rapidapi (~250 al mes) conviene correr `db:backfill-titles` en cuanto se despliegue, como ya prevé el plan. | Ninguno: orden de despliegue. |

### QA-13 · Revisión de `feat/frontend` @ `4a8972c` (FRONT-12) — **APROBADO**

Commit de código `b715588`. Leí el diff completo; lint y build pasan en la integración.
- `lib/titles.js` cumple C-4 (`displayTitle`, subtítulo solo con inglés distinto, orden por el título visible).
- Se aplica en AnimeGrid, SearchBar, AnimePage (`h1` y `p.muted`, más `alt` y tráiler), MyListPage, EntryEditor (`confirm`), ProfilePage, SharedListPage y ComparePage.
- CSS:
  - `.original-title` va en gris (`--text-muted`), en una línea y con `…`;
  - `min-width: 0` en las rejillas evita que una línea larga ensanche la columna;
  - en el E2E no hay scroll horizontal a 375 px.

**Hallazgos**

| # | Severidad | Ubicación | Hallazgo | Arreglo sugerido |
|---|---|---|---|---|
| R4-F1 | INFO | `MyListPage.jsx`, `AnimeGrid.jsx` | El subtítulo va dentro del enlace, así que el nombre accesible del enlace incluye los dos títulos («The Alchemist… Fullmetal Alchemist…»). Para un lector de pantalla es aceptable, incluso útil. | Ninguno, o `aria-hidden` en el subtítulo si molesta. |
| R4-F2 | INFO | `ComparePage.jsx` | `Array.prototype.toSorted` (ES2023) necesita Chrome 110+, Safari 16+ o Firefox 115+, y el orden repite el del servidor. Ya lo había anotado FRONT. | Ninguno. |

**Sin verificar por QA:** la base de producción (TiDB) con el relleno real, y el catálogo rapidapi real con títulos en inglés.

## Ronda 5 — idioma según el dispositivo (contrato C-5)

Todo se verificó sobre la integración local de `feat/backend` @ `f7ea399`, `feat/frontend` @ `3fb5d97` y `feat/qa-tests`, armada en un worktree temporal que ya se borró. La base es `animestack_qa_test`; el E2E corre en `animestack_test`, con los puertos 3100 y 5180.

### QA-20 · Pruebas (commits `a987e9b`, `5953783`, `bf3f7ba`, `b2e6301`, `5dd4b9b`)

| Suite | Resultado | Nuevas |
|---|---|---|
| Servidor (Vitest + Supertest) | **441/441** | 38 en `server/tests/i18n.test.js` |
| Cliente (Vitest + jsdom) | **109/109** | 29 en `client/tests/language.test.jsx` y 11 en `client/tests/english.test.jsx` |
| E2E (Playwright, 375 y 1280 px) | **16/16** | 8 en `e2e/tests/language.spec.js`; además, el describe en-US de `export-flow.spec.js` ahora busca los textos en inglés |

**Servidor:**
- **Idioma elegido:**
  - responden en español: sin cabecera, `''`, `es`, `ES`, `es-MX`, `'  es-AR'` y `es-ES,es;q=0.9,…`;
  - responden en inglés: `en`, `en-US`, `fr`, `*`, `pt-BR,es;q=0.9` (cuenta solo el primero) y valores sin sentido.
- **Cabeceras:** `Content-Language` y `Vary: Accept-Language` en las respuestas 2xx y 4xx; `Vary` conserva `Origin`.
- **Mensajes traducidos en los dos idiomas:**
  - 401, JSON mal formado, cuerpo que no es objeto (`common.invalidBody`, sin `fields`) y 413;
  - los `fields` de zod: con formato incorrecto, ausentes y del tipo equivocado;
  - un campo no permitido, con `{fields}`;
  - las reglas de la lista, con `{total}` y `{max}`;
  - la amistad, con `{username}`;
  - un error del catálogo;
  - el 404 público, con el token corto, inexistente o con `%XX` roto;
  - el 429.
- **R5-B1:** una contraseña de 1025 caracteres da «demasiado larga» en es y en, en el login y en el cambio de nombre; con 1024 caracteres pasa la validación.
- **Diccionarios:** 97 claves con los mismos `{marcadores}` en es y en. Ningún texto está vacío, repite su clave, contiene `undefined` ni es igual en los dos idiomas. Al inglés no le quedan tildes, ñ, ¿ ni ¡.
- **Escaneo de `server/src`:** toda cadena con forma de clave existe en el diccionario, y ningún `HttpError` ni `{ error: … }` lleva un texto fuera de él.

**Cliente:**
- **Detección:**
  - el valor guardado en localStorage gana; un valor no válido se ignora;
  - si no hay valor guardado, cuenta `navigator.languages[0]` y, si falta, `navigator.language`; si tampoco hay, inglés;
  - con localStorage bloqueado no falla, y la elección dura en memoria.
- **Selector:**
  - marca el botón activo con `aria-pressed` y cada idioma lleva su propio `lang=`;
  - la elección persiste al volver a montar y cambia `<html lang>`;
  - un cambio en otra pestaña (evento `storage`) se aplica en esta.
- **`Accept-Language`:** sale en `api()` (JSON y archivo, sin perder `Content-Type` ni `credentials`) y en `downloadFile`.
- **Vistas en inglés sin restos en español:** login, registro, 404, Mi lista con y sin entradas (con el panel de enlaces) y la lista compartida con su 404. El detector se probó contra la versión en español y sí marca frases.
- **Estados:** Watched, Watching, Plan to watch y Dropped (Visto, Viendo, Quiero ver y Abandonado en español) coinciden con las comillas de los mensajes de BACK-18.

**E2E:**
- **en-US:** la UI sale en inglés y `<html lang="en">`; el error real de login es «Wrong username, email or password»; Mi lista y sus pestañas salen en inglés; todas las peticiones a `/api` llevan `Accept-Language: en`.
- **es-ES:** lo mismo en español.
- **Selector:** en móvil está dentro del menú. Cambiar a Español en un dispositivo en inglés cambia la página al momento, se guarda, dura al recargar y las peticiones salen con `es`; después vuelve a inglés.
- **Diseño:** no hay scroll horizontal en inglés.

### QA-13 · Revisión de `feat/backend` @ `f7ea399` (BACK-18) — **APROBADO**

Commits `bc220f3`, `3af3841` y `f7ea399`. Leí el diff completo.
- **`language.js`:**
  - va montado antes de `express.json`, así que los errores de parseo también salen traducidos;
  - `res.vary` suma `Accept-Language` sin borrar `Origin`.
- **`HttpError`:** guarda la clave; `.message` y `.fields` quedan en español (para los logs y las pruebas anteriores), y `body(lang)` traduce.
- **zod:** los esquemas usan claves.
  - `unrecognized_keys` se cambia por `validation.unknownField`.
  - Un cuerpo que no es objeto da `common.invalidBody` (3af3841).
  - Desde f7ea399, `.max(1024)` tiene clave propia.
  - En zod v4, el `{ error }` de `z.string()` vale para todos sus fallos, así que ningún mensaje de zod sale en inglés.
- **Límites de peticiones:** `message` es una función por petición, así que el 429 sale en el idioma de cada una.
- **Catálogo:** `http.js` compara con `es[...]` para las constantes que usan otras pruebas.
- Las 403 pruebas anteriores pasan sin cambios: los textos en español son idénticos.

**Hallazgos**

| # | Severidad | Ubicación | Hallazgo | Arreglo sugerido |
|---|---|---|---|---|
| R5-B1 | BAJA (ya existía) | `validators/auth.js` | `.max(1024)` sin clave, tapado por el `{ error }` general: una contraseña larga respondía «La contraseña es obligatoria». **Corregido en `f7ea399`** y cubierto con pruebas de 1024 y 1025 caracteres en es y en. | — |
| R5-B2 | INFO | `i18n/index.js` (`translate`) | Si un `msg()` no trae un marcador que la clave pide, el texto sale con «undefined». Hoy todas las llamadas pasan los suyos (revisé las 7), y el front en ese caso deja `{x}`. | Opcional: dejar `{x}` como el front, o fallar en desarrollo. |
| R5-B3 | INFO | `language.js` | Solo cuenta el primer idioma de la cabecera (`pt-BR,es;q=0.9` → en). Es lo que pide C-5 y coincide con el front (`navigator.languages[0]`). | Ninguno. |

### QA-13 · Revisión de `feat/frontend` @ `3fb5d97` (FRONT-13 `37f2770` y FRONT-14 `cbcb103`) — **APROBADO**

Leí el diff completo.
- **`i18n/language.js`:** sigue el orden de C-5; tolera un localStorage bloqueado y no guarda nada hasta que se toca el selector.
- **`LanguageProvider`:**
  - envuelve también al `ErrorBoundary`, que lee el idioma por `contextType`;
  - pone `<html lang>` y el `<title>`;
  - escucha el evento `storage` de otras pestañas.
- **`api/client.js`:** pone `Accept-Language` en todas las peticiones y descargas, y sus tres mensajes propios (conexión, servidor y descarga) usan el diccionario.
- **`lib/format.js` y `lib/news.js`:** Intl por idioma y con caché; todas las llamadas a `format*` pasan `lang` (lo revisé con grep).
- **Textos:** no queda ningún texto en español fuera de `es.js`. Lo revisé con grep de tildes y de palabras en JSX y atributos, y con las vistas renderizadas.
- 290 claves con paridad es/en.

**Hallazgos**

| # | Severidad | Ubicación | Hallazgo | Arreglo sugerido |
|---|---|---|---|---|
| R5-F1 | INFO | `lib/status.js`, rutas | Las URL siguen en español (`/mi-lista?estado=visto`, `/compartida/…`, `/registro`) también con la UI en inglés. No rompe nada y mantiene los enlaces ya compartidos. | Ninguno en esta ronda. |
| R5-F2 | INFO | aceptado por el Lead | Un mensaje del servidor que ya está en pantalla no se retraduce al cambiar de idioma; la notas en es salen con coma («8,50»); el separador del CSV sigue la región del navegador y no el selector. | Ninguno. |

**Sin verificar por QA:** producción (Netlify, Render y TiDB) con navegadores reales en los dos idiomas; un lector de pantalla real con el selector.

## Ronda 6 — estado de emisión con colores (contrato C-6)

Todo se verificó sobre la integración local de `feat/backend` @ `408a8fc`, `feat/frontend` @ `39a4ed0` y `feat/qa-tests`, armada en un worktree temporal que ya se borró. La base es `animestack_qa_test`; el E2E corre en `animestack_test`, con los puertos 3100 y 5180.

### QA-21 · Pruebas (commits `89b5c4e`, `6370e40`, `1e4db0c`)

| Suite | Resultado | Nuevas |
|---|---|---|
| Servidor | **494/494** | 53 en `server/tests/airingStatus.test.js` |
| Cliente | **133/133** | 22 en `client/tests/airingBadge.test.jsx` y 1 en `english.test.jsx` (la de R6-Q1) |
| E2E (375 y 1280 px) | **20/20** | 4 en `e2e/tests/airing.spec.js`; los 16 anteriores pasan sin tocarlos, con el 5114 ya en «upcoming» |

**Servidor:**
- **Jikan y RapidAPI:** cada uno de sus tres estados se traduce bien en el resumen y en el detalle. Dan `null`:
  - los valores con mayúsculas o espacios distintos, o vacíos;
  - el formato del otro proveedor;
  - estados nuevos, como `Hiatus`;
  - nombres heredados de `Object` (`toString`, `constructor`, `__proto__`);
  - valores que no son texto, `null`, `undefined` y la clave ausente.
- `airing` (booleano) y el `status` de texto siguen igual.
- **Listas:** la temporada de Jikan y la búsqueda de RapidAPI llevan `airingStatus` en cada ítem, y lo mismo la ficha.
- **Fixture:**
  - trae uno de cada estado: 1 `finished`, 21 `airing`, 5114 `upcoming`;
  - `airing`, `status` y `airingStatus` no se contradicen;
  - al 5114 solo le cambió el estado: el `mal_id`, los títulos, el año, los episodios y la nota siguen igual.
- **API:** `/api/anime/season`, `/top`, `/search` y `/:malId` devuelven `airingStatus`. Las entradas de Mi lista no lo llevan, porque no se guarda en la base.

**Cliente:**
- **`AiringBadge`:** con los tres estados, en es y en, pinta el texto y las clases `airing-badge` y `airing-<estado>`. Con `null`, `undefined`, `''`, un valor desconocido o un nombre heredado no pinta nada.
- **Diccionarios:** los tres textos existen en los dos y son distintos entre sí; `detail.status` ya no existe.
- **`AnimeGrid`:** una etiqueta por tarjeta con estado y ninguna sin él, incluida una respuesta sin la clave. Va después del título, y el estado forma parte del nombre accesible del enlace, así que no depende solo del color.

**E2E:**
- **Explorar (es-ES y en-US):** cada tarjeta lleva el texto y la clase de su estado. La etiqueta queda dentro de la tarjeta, no tapa la portada ni el título y no hay scroll horizontal a 375 px.
- **Contraste**, medido con los colores calculados por el navegador:

  | Estado | Tema claro | Tema oscuro |
  |---|---|---|
  | airing | 6,49 : 1 | 9,57 : 1 |
  | finished | 7,56 : 1 | 8,71 : 1 |
  | upcoming | 6,37 : 1 | 9,32 : 1 |

  Todas cumplen AA (≥ 4,5 : 1), y cada estado tiene un fondo distinto.
- **Ficha de los tres animes:** la etiqueta va debajo del `h1` y «Datos» ya no muestra «Estado» ni el texto en inglés del proveedor.
- **Mi lista:** no lleva etiqueta.

### R6-Q1 · `english.test.jsx` dependía de `server/node_modules` — **corregido** (en `6370e40`)

La prueba importaba `server/src/i18n/*.js`, que importa `validators/common.js` y con él zod. Sin `npm ci` en `server/`, la suite del cliente no cargaba. Lo reproduje en un worktree sin `server/node_modules`, donde fallaba con «Failed to resolve import "zod"».
- Ahora lee los dos textos del diccionario del servidor como texto (`readFileSync`). Usa `path` y no `new URL(…, import.meta.url)`, porque Vite convierte eso en una importación `?url`.
- Una prueba nueva comprueba que ningún archivo de `client/tests` importe de `server/`.
- En el mismo worktree sin `server/node_modules` la suite pasa (12/12, tres veces seguidas).
- También alargué a 5 s la espera de los `findBy` de esa suite, porque las páginas cargan con `lazy()`: una corrida en una máquina cargada falló por el segundo que dan por defecto.

### QA-13 · Revisión de `feat/backend` @ `408a8fc` (BACK-19) — **APROBADO**

Leí el diff completo.
- `airingStatusFrom` usa `Object.hasOwn` sobre la tabla de cada proveedor, así que los nombres heredados de `Object` no se cuelan.
- La tabla de Jikan y la de RapidAPI son las de C-6.
- `toAnimeDetail` hereda el campo de `toAnimeSummary` en los dos proveedores.
- En el fixture solo cambió el estado del 5114.
- No hay esquema nuevo ni dependencias nuevas.

**Hallazgos**

| # | Severidad | Ubicación | Hallazgo | Arreglo sugerido |
|---|---|---|---|---|
| R6-B1 | INFO | `services/catalog/fixture.js` | El 5114 queda «Próximamente» con año 2009, 64 episodios y nota 9,1: no es coherente, pero es a propósito, para tener los tres estados sin tocar `mal_id` ni títulos, como permite C-6. | Ninguno. |
| R6-B2 | INFO | caché del catálogo | Las respuestas en la caché en memoria de antes del despliegue no traen `airingStatus`, pero el reinicio de Render la vacía y el front tolera la clave ausente (probado). | Ninguno. |

### QA-13 · Revisión de `feat/frontend` @ `39a4ed0` (FRONT-15) — **APROBADO**

Leí el diff completo (`dd5aa4d`, `d819148` y `39a4ed0`).
- **`AiringBadge`:** tiene una tabla de tres estados con `Object.hasOwn`, saca el texto del diccionario y combina texto y color.
- **Dónde va:**
  - en las tarjetas de `AnimeGrid`, que cubre Explorar (Temporada y Top) y la página de búsqueda, a través de `CatalogResults`;
  - en la ficha, debajo del `h1`;
  - no va en Mi lista ni en los perfiles.
- **Quitado:** `formatAiring` y `detail.status`, sin usos que queden (lo revisé con grep).
- **CSS:**
  - colores fijos por estado y variantes para `:root[data-theme='dark']`;
  - `index.html` siempre pone `data-theme`, también cuando el tema sale de la preferencia del sistema;
  - `display: block` y `width: fit-content`: la etiqueta ocupa su propia línea, sin tapar nada.

**Hallazgos**

| # | Severidad | Ubicación | Hallazgo | Arreglo sugerido |
|---|---|---|---|---|
| R6-F1 | INFO | `components/SearchBar.jsx` | Las sugerencias del buscador de la barra no llevan etiqueta; la página de resultados sí. C-6 habla de las «tarjetas» de búsqueda, así que es correcto. | Ninguno. |
| R6-F2 | NIT | `pages/AnimePage.jsx:8` | `import { formatDuration,formatEpisodes, …` no tiene espacio después de la coma. Lint pasa. | Corregirlo en el próximo cambio del archivo. |

**Sin verificar por QA:** producción con el catálogo rapidapi real (el Lead comprobó 50 de 50 ítems con `status`); un lector de pantalla real.

## Ronda 7 — quitar la exportación CSV/JSON (contrato C-1 v4, enmendado en `47d15e2`)

Todo se verificó sobre la integración local de `feat/backend` @ `787ffca`, `feat/frontend` @ `626d83b` y `feat/qa-tests`, armada en un worktree temporal que ya se borró. La base es `animestack_qa_test`; el E2E corre en `animestack_test`, con los puertos 3100 y 5180.

### QA-22 · Pruebas (commit `162eeea`)

| Suite | Resultado | Cambios |
|---|---|---|
| Servidor | **474/474** | Fuera `export.test.js` (no tenía pruebas de enlaces que mover) y `helpers/csv.js` (solo lo usaba ese archivo). Fuera la fila de `/api/me/export` en `session.test.js`. Nuevo `exportRemoved.test.js`, con 15 pruebas. `i18n.test.js` ya no exige una cifra fija de claves. |
| Cliente | **114/114** | Fuera `ExportMenu.test.jsx` y `csv.test.js`. En `language.test.jsx`, la prueba de descargas pasa a ser una de GET y otra de que `client.js` ya no exporta `downloadFile`. `english.test.jsx` comprueba que Mi lista no tiene la región ni los botones de exportar. |
| E2E (375 y 1280 px) | **18/18** | `export-flow.spec.js` queda solo con el enlace público. Comprueba que Mi lista no tiene «Exportar mi lista» ni sus botones, y que `/api/me/export` da 404 con sesión y 401 sin ella. Se fue el bloque en-US del CSV, por eso ahora son 18 y no 20. |

**`exportRemoved.test.js`:**
- **Sin sesión:** 401 «Necesitas iniciar sesión» / «You need to log in», idéntico a `/api/me/no-existe`. Comprueba las 5 variantes de la ruta (con y sin query, con `/` final) y que no hay `Content-Disposition`.
- **Con sesión:** 404 «Ruta no encontrada» / «Route not found», en JSON. Con POST, PUT, PATCH y DELETE también 404 con sesión y 401 sin ella.
- **Sin restos:** no existen `routes/export.js` ni `services/csv.js`; nada en `server/src` menciona `exportRouter`, `exportQuery`, `/me/export`, `services/csv` ni `toCsv`; no quedan claves `validation.export.*`.
- **El enlace público sigue:** crear, abrir sin sesión, revocar y 404 en inglés.
- **Detecta lo que debe:** sobre main, con la exportación todavía en su sitio, fallan 8 de 15. Son las 5 de 404 con sesión y las 3 de restos de código.

**Hallazgo previo a la integración (resuelto por el Lead):** sin sesión, cualquier ruta desconocida bajo `/api/me` da 401, porque `accountRouter` aplica `requireAuth` a todo `/api/me`. Con el plan original, «404 también sin sesión», `/api/me/export` habría dado 401. El Lead enmendó C-1 v4: 404 con sesión y 401 sin ella.

### QA-13 · Revisión de `feat/backend` @ `787ffca` (BACK-20) — **APROBADO**

Leí el diff completo.
- **Borrado:** se quitaron el import y el montaje de `exportRouter` en `app.js`, y se borraron `routes/export.js`, `services/csv.js` y `validators/export.js`.
- **`validators/shareLinks.js`:** conserva `shareLinkBody`, `SHARE_TOKEN_RE` y `SHARE_ID_RE` sin cambios, y `public.js` y `shareLinks.js` lo importan desde ahí.
- **Diccionarios:** se quitó `validation.export.*` de los dos; quedan 95 claves con paridad.
- **`listEntries`:** lo sigue usando `public.js`.
- No hay cambios de esquema ni de otras respuestas.

Sin hallazgos de código.

### QA-13 · Revisión de `feat/frontend` @ `626d83b` (FRONT-16, código en `981eb53`) — **APROBADO**

Leí el diff completo.
- **Borrado:** `ExportMenu.jsx`, `lib/csv.js` y `downloadFile`. Lo que queda en `client.js` (`request`, `ApiError`, `message`) lo sigue usando `api()`.
- **Diccionarios:** se quitaron las claves `export.*` y `error.download`; quedan 284 por idioma, con paridad.
- **CSS:** `export.css` pasó a `share.css`, sin `.export-menu`; las reglas del panel de compartir no cambian.
- **Mi lista:** `.list-tools` solo tiene el panel de compartir; no hay scroll horizontal a 375 ni a 1280 px (E2E).
- `git grep` no encuentra restos de `ExportMenu`, `downloadFile`, `lib/csv`, `export.*`, `error.download` ni `.export-menu` en `client/src`.

**Hallazgos**

| # | Severidad | Ubicación | Hallazgo | Arreglo sugerido |
|---|---|---|---|---|
| R7-D1 | INFO (docs, del Lead) | `README.md:104`, `CLAUDE.md:3` y `:45` | Siguen describiendo la exportación: el README dice «descarga en CSV o JSON» y CLAUDE.md, «exportación (CSV, JSON, enlace público)». | Actualizarlos al cerrar la ronda. Las menciones históricas de las rondas pueden quedarse. |

**Sin verificar por QA:** producción tras el despliegue.

## Ronda 8 — puntuar con 5 estrellas con medias (contrato C-7)

Todo se verificó sobre la integración local de `feat/frontend` @ `3de25a7` (código en `29b8f08`) y `feat/qa-tests`, armada en un worktree temporal que ya se borró. FRONT-17 no toca el servidor. La base es `animestack_qa_test`; el E2E corre con los puertos 3100 y 5180.

### QA-23 · Pruebas

| Suite | Resultado | Cambios |
|---|---|---|
| Servidor | **474/474** | Ninguno (se corrió igual, como control). |
| Cliente | **149/149** | Nuevo `starRating.test.jsx`, con 35 pruebas. Sobre main, con el `<select>`, fallan 34 de 35: solo pasa «con Quiero ver no hay control». |
| E2E (375 y 1280 px) | **26/26** | Nuevo `rating.spec.js` (4 pruebas × 2 proyectos). En `list-flow.spec.js`, el paso «Visto con nota 9» ahora hace clic en la mitad «4,5 estrellas» en lugar de `selectOption('9')`. Los demás specs ponen la nota por API y no cambian. |

**`starRating.test.jsx`** renderiza `EntryEditor` con estado, como en las páginas, y simula el fetch.
- **Estructura:** un `fieldset` «Puntuación» / «Rating» con 10 radios del mismo grupo, con valores 1–10 y nombres de «0,5 estrellas» a «5 estrellas» («0.5 stars»… «5 stars»; 1 estrella en singular). No queda `<select>` y `SCORES` ya no existe en `lib/status.js`. Con «Quiero ver» no hay control; con Viendo y Abandonado, sí.
- **Mapeo:** cada score de 1 a 10 marca su radio y muestra «x / 5» con Intl («3,5 / 5» y «3.5 / 5»; 1 → «0.5 / 5»). Con null no hay ningún radio marcado, sale «Sin puntuar» / «Not rated» y no hay «Quitar nota».
- **Mitades:** en las estrellas 1, 4 y 5, la mitad izquierda manda 2n−1 y la derecha 2n (PATCH a `/api/me/list/1`). Tocar el valor actual no manda nada y no lo borra. Pasar el ratón no guarda.
- **«Quitar nota» / «Clear rating»:** manda `{ score: null }`, deja «Sin puntuar» y el botón desaparece.
- **Teclado:** la flecha derecha pasa de 7 a 8 y la izquierda vuelve a 7, cada una con su PATCH. Sin nota, el grupo se alcanza con Tab.
- **Mientras guarda** (nota 2 del Lead): el fieldset y «Quitar nota» quedan deshabilitados y ya se ve el valor nuevo (9 → «4,5 / 5»). Si el servidor da 400, vuelve a 7 y se ve el error del servidor. Si «Quitar nota» falla por red, la nota sigue.

**`rating.spec.js`**, en Mi lista (`/mi-lista?estado=visto`) y en la ficha (`/anime/1`):
- **Flujo:** al principio se ve «Sin puntuar». Clic en «3,5 estrellas»: el PATCH lleva `{ score: 7 }` y GET `/api/me/list/1` devuelve 7. Tras recargar sigue marcada y se ve «3,5 / 5». Volver a tocarla no la borra. «Quitar nota» deja null, también tras recargar.
- **Teclado en la ficha:** con las flechas, 7 → 8 → 7, confirmado contra la API.
- **Inglés:** «Rating», «3.5 stars», «Clear rating» y «Not rated».
- **Tamaño (nota 1 del Lead):** a 375 y a 1280 px no hay scroll horizontal. Cada estrella mide ≥ 39,5 px de ancho (40 en la práctica). Cada mitad mide ≥ 19,5 × 24 px y queda dentro de la pantalla.

### QA-13 · Revisión de `feat/frontend` @ `3de25a7` (FRONT-17, código en `29b8f08`) — **APROBADO**

Leí el diff completo.
- **`StarRating.jsx`:** 10 radios nativos ocultos con `opacity`, cada uno con su `label` como mitad izquierda o derecha. Se ve en pantalla `pending ?? value` y se vuelve a `value` cuando `onRate` termina. Como `EntryEditor.run` no lanza, si falla queda el valor anterior. El hover solo cuenta con ratón (`pointerType === 'mouse'`) y no se aplica mientras está deshabilitado. El foco vuelve al radio marcado al terminar de guardar.
- **`EntryEditor`:** `changeScore(score)` manda el entero o null tal cual. Se borró `SCORES`.
- **Diccionarios:** `entry.oneStar`, `entry.stars` y `entry.clearScore` están en es y en. `entry.score` pasa a «Rating» en inglés (nota 3 del Lead).
- **`formatStars`** usa Intl con un decimal como máximo.
- **CSS:**
  - el foco visible es un contorno de 3 px en la mitad enfocada;
  - el color no es la única señal: una estrella vacía es solo contorno, una llena va rellena y el texto dice «x / 5»;
  - con el fieldset deshabilitado, las etiquetas no responden.
- El resto de la app (★ 7/10, nota de MAL, API) no cambia.

**Hallazgos**

| # | Severidad | Ubicación | Hallazgo | Arreglo sugerido |
|---|---|---|---|---|
| R8-Q1 | INFO | `StarRating.jsx`, radios nativos | Cada pulsación de flecha guarda (un PATCH por media estrella). Por el comportamiento nativo de los radios, la flecha derecha en «5 estrellas» salta a «0,5 estrellas» y guarda 1. **[sin verificar en el navegador]** | Aceptarlo, porque es el patrón de un grupo de radios, o documentarlo. No bloquea. |
| R8-Q2 | INFO (aceptado por el Lead) | `catalog.css`, Mi lista a 320 px | Según FRONT, a 320 px las estrellas bajan a 36 px y las mitades a 18. **[sin verificar: el E2E no corre a 320]** | Ninguno: el mínimo es 375, donde miden 40 (verificado). |

**Sin verificar por QA:** no medí el contraste de las estrellas (`#b45309` en claro, `#fbbf24` en oscuro); el E2E de contraste de la ronda 6 no las cubre. Tampoco verifiqué producción tras el despliegue.

## Ronda 9 — estilo «Bento + Póster» y esqueletos de carga (contrato C-8)

Todo se verificó sobre la integración local de `feat/frontend` @ `11effe6` (código en `8763848` FRONT-18 y `1a11969` FRONT-19) y `feat/qa-tests`, armada en un worktree temporal que ya se borró. La base es `animestack_qa_test`; el E2E corre con los puertos 3100 y 5180. En `server/` no hay cambios.

### QA-24 · Pruebas

| Suite | Resultado | Cambios |
|---|---|---|
| Servidor | **474/474** | Ninguno (control). |
| Cliente | **180/180** | Nuevo `skeletons.test.jsx`, con 31 pruebas. Sobre main fallan las 31. |
| E2E (375 y 1280 px) | **40 ✅ · 4 fixme · 0 ❌** | Nuevo `visual.spec.js`: 9 pruebas × 2 proyectos, 2 de ellas `fixme` (R9-Q1 y R9-Q2). Los 26 E2E de antes pasan sin tocar nombres accesibles ni roles. |

**`skeletons.test.jsx`**, sobre catálogo (búsqueda), ficha, Mi lista, perfil, lista del perfil y lista compartida:
- **Al cargar:** un `role="status"` con «Cargando…» / «Loading…» dentro de un `.visually-hidden`, el dibujo `aria-hidden` y ningún `.spinner`, en es y en.
- **Al terminar:** el esqueleto desaparece al llegar los datos, con un error (se ve el `alert`) y con la lista vacía (se ve el estado vacío).
- **«Ver todas» / «See all»:** sin flecha en los diccionarios y en el enlace de la columna de noticias (a `/noticias`).
- **El arnés funciona:** con una copia temporal que aceptaba el spinner de main pasaban las 16 de datos/error/vacío.

**`visual.spec.js`**
- **Scroll horizontal:** ninguno en la ficha (con y sin entrada), Explorar, búsqueda, Mi lista y login, en claro y en oscuro.
- **Contraste AA calculado en el navegador:**
  - **Qué mide:** todo texto visible con su fondo efectivo, componiendo las capas semitransparentes: 4,5:1, o 3:1 si es grande. Cubre los botones con acento (se exige encontrar al menos uno), las etiquetas de emisión y las estrellas (3:1, contorno y relleno).
  - **Fondos con degradado:** se mide contra cada color y se anota el peor caso para revisarlo a mano.
  - **Texto decorativo** (`aria-hidden`): se informa aparte, sin fallar.
- **Póster:** se inyecta una portada amarilla del mismo origen, porque el catálogo `fixture` no trae imágenes.
  - En oscuro hay una capa `.anime-backdrop` desenfocada y con `aria-hidden`, y el lector solo encuentra una imagen de la portada. En claro no se ve.
  - Además, una auditoría en píxeles: los textos se vuelven transparentes, se hace una captura y cada texto se mide contra el fondo real de su franja central (percentil 1).
- **Fuentes:**
  - Se cargan Bricolage Grotesque (títulos) y Onest (cuerpo), con 2 `preload` `woff2` del mismo origen y `crossorigin`.
  - **Ninguna** petición sale del origen; las fuentes son `/fonts/*.woff2` y el HTML no menciona Google Fonts ni otros CDN.
  - `/fonts/LICENSE-OFL.txt` se publica.
- **Esqueletos en el navegador:**
  - el brillo se anima sin `reduced-motion` y no hay animaciones con `reduced-motion: reduce`;
  - CLS < 0,1 al pasar del esqueleto al contenido en la ficha, la búsqueda y Mi lista.
- **`prefers-reduced-transparency: reduce`** (emulado con CDP), en oscuro: los bloques de la ficha y de Mi lista quedan opacos y sin `backdrop-filter`. Sin la preferencia sí hay cristal.

### QA-13 · Revisión de `feat/frontend` @ `11effe6` (FRONT-18 + FRONT-19) — **CAMBIOS PEDIDOS** (2 bloqueantes de AA)

Leí el diff fuera del CSS y de las fuentes, y el CSS de los bloques, los esqueletos, la barra y las preferencias.
- **Tokens, fuentes y barra:** los tokens siguen C-8. Las fuentes son autoalojadas (4 `woff2`: latin y latin-ext) con OFL. La barra mantiene los nombres accesibles.
- **Ficha en bloques:** portada, título con etiqueta, «MyAnimeList», «Mi lista» destacado y, debajo, sinopsis, datos, tráiler y noticias. `.anime-backdrop` es un `<img alt="">` dentro de un `aria-hidden` y solo se muestra en oscuro.
- **Barra de progreso:** `aria-hidden`; solo sale con Viendo o Abandonado y con total conocido.
- **`Skeletons.jsx`:** cinco esqueletos que reutilizan las clases del contenido real. Reemplazan exactamente los seis `Loader` de C-8. El spinner se queda donde dice C-8 y en los controles de lista de la ficha.
- **Avatar:** pasa de `hsl(… 52%)` a `30%`.
- **Sin dependencias nuevas** y sin cambios de API.

**Hallazgos**

| # | Severidad | Ubicación | Hallazgo | Arreglo sugerido |
|---|---|---|---|---|
| R9-Q1 | **BLOQUEA (AA)** | `.cover-placeholder` en claro (ficha sin portada) | «Sin imagen» = `#6c6a72` sobre `#e4e2dc` = **4,11:1**. Viene del nuevo `--text-muted`. Se le pasó a FRONT con FRONT-18 y sigue igual en `11effe6`. En las tarjetas del catálogo el mismo texto va dentro de un enlace `aria-hidden` (solo decorativo); en la ficha no. | Oscurecer ese texto o aclarar el fondo del placeholder. Prueba dedicada en `test.fixme('R9-Q1')`. |
| R9-Q2 | **BLOQUEA (AA)** | `.btn-link.star-rating-clear` en el bloque «Mi lista» de la ficha, en oscuro | `#ff4d5e` sobre el cristal con tinte. Sin póster pasa por poco: 4,66:1 a 375 px y 4,63:1 a 1280 (píxeles). Con un póster claro detrás, a 1280, el fondo real es `#3d292b` → **4,18:1**. El cálculo por estilos (peor color del degradado, `#3e232f`) da 4,35. | En oscuro, dentro de `.list-controls`, usar un texto de acento más claro (p. ej. `#ff8a95`, como en el bloque invertido del tema claro) o un fondo más opaco. Prueba dedicada en `test.fixme('R9-Q2')`. |
| R9-Q3 | INFO (aceptado por el Lead) | `.user-avatar` | La inicial es decorativa (`aria-hidden`) y el nombre va al lado con AA. Con FRONT-18 algunos nombres daban 3,55:1; con FRONT-19 (30 % de luminosidad) el audit ya no encuentra ninguno por debajo. | Ninguno. |
| R9-Q4 | INFO | `ListControls.jsx` | La carga de los controles de lista de la ficha sigue con spinner. C-8 no lo lista entre las excepciones, aunque el esqueleto de la ficha ya dibuja ese bloque mientras carga la ficha. | Aceptar como excepción o usar el bloque del esqueleto. No bloquea. |
| R9-Q5 | INFO (texto) | Bloque «MyAnimeList» de la ficha | La etiqueta del bloque es `detail.onMal` = «en MyAnimeList» / «on MyAnimeList», que era el final de una frase y suelto se lee raro. | Si el Lead lo permite (C-8 congela los textos), una clave nueva «MyAnimeList». |

**Zonas sobre degradado o imagen, revisadas a mano** (pedido del Lead):
- Solo apareció «Quitar nota» en oscuro: peor color del degradado `#3e232f` → 4,35. La medida en píxeles real es la de R9-Q2.
- La columna de noticias ya no tiene degradado; `.news-badge` ahora pasa.

**Sin verificar por QA:**
- el lector de pantalla real, Safari y Firefox;
- portadas reales de MAL; el póster de prueba es un amarillo plano, un caso exigente pero no el único;
- la falta de soporte de `backdrop-filter`; solo emulé `reduced-transparency`;
- producción.

### QA-13 · Veredicto final de `feat/frontend` @ `408f809` (correcciones en `7827b86`) — **APROBADO**

Integración nueva sobre `408f809`; el worktree temporal ya se borró.
- **Pruebas:**
  - en `visual.spec.js` se quitaron los dos `test.fixme`: las pruebas de R9-Q1 y R9-Q2 quedan como regresión;
  - `KNOWN_BUGS` queda vacío, así que la auditoría general vuelve a exigir esos dos casos.
- **Diff de las correcciones** (leído):
  - `.cover-placeholder` usa `color-mix` de `--border` con `--surface-solid`;
  - en oscuro, `.list-controls` tiene base opaca `--surface-solid` (`#1b1928`) bajo el tinte, y `--accent-text` / `--primary-text` = `#ff8a95`;
  - `detail.onMal` pasa a «Nota en MyAnimeList» / «MyAnimeList score»; ninguna prueba dependía del texto anterior.

| Suite | Resultado |
|---|---|
| Servidor | **474/474** |
| Cliente | **180/180** |
| E2E (375 y 1280 px) | **44/44**: 0 fixme, 0 fallos y ninguna anotación (sin bugs conocidos, sin zonas «a revisar» y sin texto decorativo bajo AA) |

| # | Estado |
|---|---|
| R9-Q1 | ✅ Corregido: «Sin imagen» pasa la auditoría por estilos y su prueba de regresión. |
| R9-Q2 | ✅ Corregido: «Quitar nota» pasa en píxeles reales con el póster claro a 375 y a 1280. |
| R9-Q3 | INFO aceptado por el Lead (inicial del avatar, decorativa). |
| R9-Q4 | INFO aceptado por el Lead: el spinner se queda en los controles de lista de la ficha. |
| R9-Q5 | ✅ Corregido (texto). |

**Sin verificar por QA** (sigue valiendo): el lector de pantalla real, Safari y Firefox, portadas reales de MAL, la falta de soporte de `backdrop-filter` y producción.

### Ronda 9 · FRONT-20 (retoques con portadas reales, R9-L1 y R9-L2) — QA-13 de `feat/frontend` @ `4733c72` (código en `4c89a91`) — **CAMBIOS PEDIDOS** (2 MEDIA; AA sin fallos)

Integración local sobre `main` @ `4b74d24`; el worktree temporal ya se borró.

| Suite | Resultado |
|---|---|
| Servidor | **474/474** |
| Cliente | **180/180** |
| E2E (375 y 1280 px) | **52 ✅ · 4 fixme (R9-L3, R9-L4) · 0 ❌**. Las pruebas de pósteres se repitieron 3 veces: 24/24. |

**Cambios en `visual.spec.js`**
- **Pósteres:** mido con cuatro de un solo color o dos: amarillo, casi blanco, magenta saturado y mitad magenta / mitad naranja. Para cada uno, en oscuro:
  - auditoría en píxeles de la página entera;
  - **auditoría tramo a tramo al hacer scroll**, porque el resplandor ahora es `fixed`. Mide solo lo que está en pantalla y descarta lo que queda debajo de la barra sticky;
  - a 375 px, **el menú compacto abierto** sobre el resplandor.
- **Barra en oscuro:** la píldora entra en las auditorías en píxeles.
- **Método** (dos arreglos):
  - antes de leer los colores se desactivan las transiciones; si no, tras una medida anterior se leían a medio volver y daban falsos fallos;
  - el alfa de los fondos ahora se lee también en la sintaxis con barra (`color(srgb … / 0.78)`), que es como sale un `color-mix` con transparencia. Antes se tomaba como opaco.
- **«Datos»:** `airing.spec.js` no se tocó. `dl.facts` sigue existiendo, ahora dentro de `.anime-mal`, así que sus comprobaciones (el estado no se repite en los datos) siguen teniendo sentido. Ningún spec buscaba el `h2` «Datos».

**Contraste con portadas extremas:** 0 textos por debajo de AA en la ficha, al hacer scroll, en el menú móvil abierto y en la barra, con los cuatro pósteres, a 375 y 1280. R9-Q2 sigue en verde.

**Revisión del diff**
- **R9-L1:** el resplandor es `fixed`, a todo el ancho, con máscara radial (sin cortes duros en el CSS), `blur(70px) saturate(1.9)` y opacidad 0,8. Sigue con `aria-hidden` y solo en oscuro. En oscuro, los bloques de la ficha tienen base al 78 %.
- **R9-L2:**
  - `dl.facts` está dentro de `.anime-mal` con `aria-label` «Datos» / «Details»;
  - ya no está la línea «TV · N eps»;
  - el esqueleto de la ficha suma dos filas al bloque MAL, así que no hay salto (CLS < 0,1).
- **Barra:** `.navbar` con `z-index: 40`, y la píldora en oscuro con base casi opaca.

**Hallazgos**

| # | Severidad | Ubicación | Hallazgo | Arreglo sugerido |
|---|---|---|---|---|
| R9-L3 | MEDIA (C-8, preferencia de accesibilidad) | `catalog.css`, `:root[data-theme='dark'] .anime-detail > :is(.anime-detail-main, .anime-mal, section)` | Con `prefers-reduced-transparency: reduce`, los bloques de la ficha quedan con `color-mix(… 78%, transparent)`. C-8 pide superficies opacas. A la vista casi no se nota, porque el resplandor se oculta en ese modo, pero no cumple. | Dentro del `@media (prefers-reduced-transparency: reduce)`, poner `background: var(--surface-solid)`. Prueba dedicada en `test.fixme('R9-L3')`. |
| R9-L4 | MEDIA (regresión visual de C-8 y de la corrección de R9-Q2) | La misma regla: `section` también toma `.list-controls` | En oscuro, el bloque «Mi lista» de la ficha pierde el **tinte del acento** (`background-image: none`) y la **base opaca** de R9-Q2, porque el `background` abreviado de la regla nueva gana en especificidad. El contraste sigue en AA gracias a `#ff8a95`, pero el bloque destacado se ve como los demás. | Usar `section:not(.list-controls)`, como ya hacía main, o declarar solo `background-color`. Prueba dedicada en `test.fixme('R9-L4')`: verificada, pasa sobre main y falla sobre `4733c72`. |
| R9-L5 | INFO | `dl.facts` con `aria-label` | Un `aria-label` en un `<dl>` no siempre se anuncia, porque los lectores no lo tratan igual. Al quitar el `h2`, «Datos» deja de ser un título navegable. | Aceptarlo, o un título visible pequeño dentro del bloque. **[sin verificar con lector de pantalla]** |

**Sin verificar por QA:**
- si el resplandor «se ve más» con portadas reales (R9-L1 es una decisión visual del Lead: yo medí contraste, no estética);
- el lector de pantalla, Safari y Firefox, y producción.

### QA-13 · Veredicto final de FRONT-20, `feat/frontend` @ `852be04` (correcciones en `a3a1baa`) — **APROBADO**

Integración nueva sobre `852be04`; el worktree temporal ya se borró.
- **Pruebas:** en `visual.spec.js` se quitaron los `test.fixme` de R9-L3, R9-L4 y R9-L5, y la excepción de R9-L3 en la prueba de transparencia reducida. Las tres quedan como pruebas de regresión.
- **Diff leído:**
  - el selector pasa a `section:not(.list-controls)`;
  - `@media (prefers-reduced-transparency: reduce)` da `var(--surface-solid)` a los bloques de la ficha en oscuro;
  - el bloque MAL tiene un `h2` «Datos» / «Details» antes de `dl.facts`, que ya no lleva `aria-label`.

| Suite | Resultado |
|---|---|
| Servidor | **474/474** |
| Cliente | **180/180** |
| E2E (375 y 1280 px) | **58/58**: 0 fixme, 0 fallos y ninguna anotación |

| # | Estado |
|---|---|
| R9-L3 | ✅ Corregido. Con `prefers-reduced-transparency: reduce` emulado por CDP (FRONT no pudo activarlo en su navegador), los bloques de la ficha y de Mi lista quedan opacos y sin `backdrop-filter`. |
| R9-L4 | ✅ Corregido: en oscuro, «Mi lista» tiene de nuevo el degradado del acento y la base opaca. |
| R9-L5 | ✅ Corregido: el encabezado «Datos» / «Details» se ve, va antes de los datos y la lista no lleva `aria-label`, en es y en. |
| Contraste | Con los cuatro pósteres extremos, página entera, scroll, barra y menú móvil abierto: 0 textos por debajo de AA, a 375 y 1280. |

**Sin verificar por QA:** el resplandor con portadas reales (lo revisa el Lead en producción), el lector de pantalla, Safari y Firefox.

---

## Ronda 10 · QA-25: recuperar la contraseña por correo (C-9)

**Integración:** `feat/frontend` @ `96f337f` (código `43a9023`) + `feat/backend` @ `c7fb344` + mis pruebas, en un worktree temporal que ya se borró. La base `animestack_qa_test` quedó migrada con `password_resets`, y `password_resets` va en `TABLES` de `testDb.js`, antes de `users`.

| Suite | Resultado |
|---|---|
| Servidor | **531/531** (474 + 57 nuevas). Las 52 de recuperar la contraseña, 3 veces seguidas en verde. |
| Cliente | **207/207** (180 + 27 nuevas); lint (oxlint) sin avisos; build OK |
| E2E (375 y 1280 px) | **66/66** (58 + 8 nuevas), sin saltadas ni flaky; `password-reset.spec` con `--repeat-each=3`: 24/24 |

### Qué se verificó ejecutando

- **forgot-password:**
  - 204 vacío, con las mismas cabeceras, exista o no la cuenta; si no existe, no hay correo, ni fila, ni línea en el log;
  - el email se normaliza;
  - 400 con `fields.email`; 400 si sobran campos;
  - con un transporte que tarda 800 ms la respuesta no lo espera: mediana < 300 ms en los dos casos y diferencia < 100 ms.
- **Token:**
  - en la base solo queda `sha256(token)`;
  - caduca a los 30 min (1800 s, en UTC);
  - cada petición da un token nuevo, que invalida los anteriores;
  - 3 forgot a la vez dejan un solo token vivo.
- **reset-password:**
  - 204 sin cookie de sesión;
  - `token_version` + 1: la sesión vieja da 401 en `/auth/me` y en `/me/list`;
  - un solo uso;
  - caducado, usado, desconocido o mal formado dan el mismo 400 en es y en, **sin `fields`**;
  - contraseña floja: 400 **solo con `fields.password`**, y el token sigue vivo;
  - 8 caracteres y 72 bytes se aceptan;
  - concurrencia: 5 resets con el mismo token dan un solo 204 y ningún 500, y solo entra la contraseña de esa petición. Con 2 tokens distintos a la vez, solo uno da 204.
- **Correo:**
  - es (por defecto y es-MX) y en: asunto, saludo, para qué es, caducidad en 30 min, «ignóralo» si no lo pidió, el enlace en el texto y en el HTML, y `lang`;
  - Resend con fetch simulado: Bearer, `from`, `to` en lista y timeout; su error no lleva el correo ni la clave.
- **Logs:**
  - si falla el envío, el error lleva `o***@example.com` sin el token ni el hash;
  - el transporte `log` escribe una línea `[mail:log] reset-link <email> <url>`.
- **Límites:**
  - 3 por email, sin distinguir mayúsculas y también sin cuenta; luego 429 `limit.reset` en es y en;
  - 10 por IP;
  - reset-password tiene 10 por IP en un cupo aparte.
- **Arranque:**
  - producción sin `RESEND_API_KEY` (sin la variable, vacía o con solo espacios): una línea, código 1 y sin traza;
  - con clave arranca;
  - fuera de producción sin clave usa el transporte `log`.
- **Cliente:**
  - el enlace del login (es/en);
  - `/recuperar`: el aviso neutro en `role="status"`, carga sin doble envío, email inválido sin petición, 429 y red;
  - `/restablecer`:
    - lee el token del fragmento y lo borra con `replaceState`, sin entrada nueva en el historial y sin el token en ninguna URL de petición;
    - éxito con el foco en el h1 y «Iniciar sesión»;
    - contraseña corta o que no coincide, sin petición;
    - 400 con `fields`: el error va al campo; 400 sin `fields`: «Enlace no válido» con «Pedir otro enlace»;
    - 429, red o 500: alerta y reintento con el mismo token;
    - sin token o con el token vacío;
    - con sesión abierta, no pierde el token.
- **E2E**, contra el back real con el transporte `log`, cuyo enlace se lee de `e2e/.logs/back.log` con `support/back-with-log.js`:
  - login → olvidé → enlace (43 caracteres base64url, en `PUBLIC_APP_URL`) → `/restablecer` sin el token en la URL ni en ninguna petición → contraseña nueva → «Iniciar sesión»;
  - la vieja falla, la nueva entra y la sesión de otro navegador cae al login;
  - el mismo enlace por segunda vez da «Enlace no válido»;
  - con la sesión abierta en ese mismo navegador termina en el login;
  - un correo sin cuenta da el mismo aviso y no deja enlace en el log;
  - en inglés.

**Suposición de FRONT sobre reset-password: coincide con BACK-21.**
- Un token inválido da `HttpError(400, 'auth.resetInvalid')` sin `fields`; el cuerpo es exactamente `{ error }`.
- Una contraseña floja pasa por `validate()` y da `400 { error, fields: { password } }`.
- Queda fijado con pruebas en los dos lados.
- Caso borde aceptable: un token inválido con una contraseña floja da primero el error de contraseña, y el de enlace sale al corregirla.

### QA-13

- **BACK-21 (`c7fb344`): APROBADO.** INFO:
  - el registro sigue permitiendo saber si un correo tiene cuenta («ese email ya está en uso»); ya pasaba antes y queda fuera de C-9;
  - un fallo de la base en `runInBackground` anota `err.message`, que en un error de MySQL podría llevar el hash del token, nunca el token.
- **FRONT-21 (`96f337f`): APROBADO.** INFO:
  - los 72 bytes no se comprueban en el navegador (igual que en el registro): el 400 del servidor se pinta en el campo y está probado;
  - el texto de «Enlace no válido» es el del diccionario del front y no el del servidor (idéntico, con punto final).

**Ajustes de mis pruebas, no de la app:**
- el stub de `ResizeObserver` en jsdom;
- en el E2E, el campo de email por `input[type=email]`, porque `/recuperar` carga en diferido y el login sigue en pantalla un instante;
- `beforeAll` con llaves;
- timeouts de las pruebas que lanzan el proceso.

**Sin verificar por QA:** un correo real por Resend (lo prueba el Lead), lector de pantalla, Safari, producción.

---

## Ronda 11 · QA-26: ver sin cuenta (C-10)

**Integración:** `feat/frontend` @ `4131425` + `feat/backend` @ `6e04a67` (exactos, sin BACK-23) + mis pruebas, en un worktree temporal que ya se borró.

| Suite | Resultado |
|---|---|
| Servidor | **561/561** (30 nuevas; las de visitante, 3 veces seguidas en verde) |
| Cliente | **256/256** (49 nuevas); lint (oxlint) termina con código 0; build OK |
| E2E (375 y 1280 px) | 74 pasan, **1 regresión real (R11-Q1)** marcada `fixme` (2 saltadas); `visitor.spec` + `password-reset.spec` con `--repeat-each=3`: 48 pasan, 6 saltadas (el fixme) y 0 fallos |

### Hallazgo

- **R11-Q1 (FRONT-22, regresión de C-9). CAMBIOS PEDIDOS.**
  - **Cómo se reproduce:** con la sesión abierta en un navegador, se abre ahí mismo el enlace del correo y se restablece la contraseña. El servidor sube `token_version` y la sesión de ese navegador queda revocada. Luego se pulsa «Iniciar sesión».
  - **Qué pasa:** `PublicOnlyRoute` todavía ve al usuario viejo del `AuthContext` y lleva a `/`. Como `/` ya es abierta y no da 401, la página se queda ahí con la barra de usuario («@…», «Mi lista», «Cerrar sesión») de una sesión que ya no vale.
  - **Antes de la ronda 11** `/` era privada: su 401 llevaba al login y la prueba pasaba 24/24. Ahora falló en 4 de 6 corridas (a 375 px siempre).
  - **Arreglo sugerido:** que `ResetPasswordPage` limpie la sesión del front al terminar con 204, por ejemplo con `checkSession()` o poniendo `user = null`, para que «Iniciar sesión» muestre el formulario.
  - **Prueba:** `password-reset.spec.js` › «restablecer con la sesión abierta…» queda `test.fixme` con R11-Q1.

### Qué se verificó ejecutando

- **Servidor:**
  - las 5 rutas abiertas responden 200 sin cookie, con el mismo cuerpo que con sesión y sin datos del usuario; los parámetros se siguen validando con 400;
  - search, `/me/*`, users, friends y `/auth/me` dan 401 traducido; `/search` sin sesión da 401 (no 400) y no llama al proveedor;
  - cookie basura, firmada con otra clave, alg none, caducada, revocada o de un usuario borrado: 200 en las abiertas, sin Set-Cookie y sin cambios en la base; 401 en las privadas;
  - límites:
    - usuario: 60 por minuto;
    - lo que gastan los usuarios no cuenta para el visitante;
    - visitante: 60 por hora por IP, la 61.ª da 429 `limit.catalog` en es y en;
    - un solo cupo para el catálogo y las noticias;
    - con la IP agotada, un usuario con sesión sigue entrando, también en search;
    - una cookie basura cuenta como visitante;
    - search sin sesión da 401 y no 429.
- **Cliente:**
  - `/`, la ficha y `/noticias` se abren sin cuenta y sin peticiones a `/api/me/*`; `/mi-lista`, `/amigos` y `/u/…` van al login;
  - barra del visitante en es y en;
  - buscador: sin sugerencias para el visitante y Enter lleva al login con `from` = la búsqueda;
  - tarjeta de la ficha: h2, «Crear cuenta» e «Iniciar sesión» con `from`, sin estrellas ni el h2 «Mi lista»;
  - con sesión, `ListControls`; un 401 en `/me/*` deja la ficha como visitante;
  - `from`:
    - vuelve a la ficha, a la búsqueda y a Noticias;
    - lleva a `/` con `//evil.com`, `//evil.com/x`, `https://…`, `http://localhost.evil.com/`, `javascript:`, `evil.com`, `/\evil.com`, una cadena vacía, un número, un objeto y las pantallas de cuenta;
    - lo mismo en el registro;
    - login ↔ registro conserva `from`;
    - el aviso sale solo con `from`, en es y en;
  - regresión de FRONT: `PublicOnlyRoute` con sesión va a `from` (solo interno);
  - cerrar sesión: en una ficha se queda como visitante; en Mi lista va al login;
  - `robots.txt` bloquea `/api/` y `/anime/`;
  - claves en es y en.
- **E2E:**
  - visitante: Explorar → ficha → tarjeta → «Crear cuenta» → registro con aviso → vuelve a la misma ficha y puntúa 4★ (se guarda 8). Hasta registrarse, 0 peticiones a `/api/me/*` y a `/api/anime/search`, y 0 respuestas 401 salvo `GET /api/auth/me` (decisión del Lead);
  - `/buscar` → login → búsqueda;
  - buscador de la barra sin sugerencias → login → búsqueda;
  - cerrar sesión en una ficha y en Mi lista;
  - cookie revocada en Noticias y en una ficha: se ve como visitante;
  - sin scroll horizontal en Explorar ni en la ficha del visitante.

### QA-13

- **BACK-22 (`6e04a67`): APROBADO.** INFO: un `/api/anime/*` desconocido de un visitante gasta cupo antes de dar 404, lo que es inofensivo. `/api/news` con sesión sigue sin límite por usuario, como antes.
- **FRONT-22 (`4131425`): CAMBIOS PEDIDOS por R11-Q1.** El resto está bien:
  - `safeFrom` es estricto;
  - la tarjeta no hace peticiones;
  - el buscador del visitante no gasta la cuota;
  - el logout respeta las páginas abiertas.
  - INFO: la barra del visitante lleva Explorar y Noticias dentro del `<nav aria-label="Cuenta">`; quizá «Principal» sería más exacto, pero no bloquea.

**Ajustes de mis pruebas, no de la app:**
- el usuario del caso 5 de los límites heredaba el cupo `user:1` porque `TRUNCATE` reinicia los id;
- esperar al login, que carga en diferido;
- `robots.txt` con `?raw`;
- las pruebas viejas que esperaban 401 en las rutas que ahora son abiertas: `anime.routes`, `news.routes`, `news`, `airingStatus` y `session`.

**Sin verificar por QA:** lector de pantalla, Safari, producción.

### QA-13 · Veredicto final de FRONT-22 con R11-Q1 corregido (`fix/r11-q1` @ `04bcc66` + `feat/backend` @ `6e04a67`) — **APROBADO**

- **Diff leído:** `ResetPasswordPage` llama a `checkSession()` tras el 204, en un solo archivo.
- **Pruebas:** quité el `fixme` de `password-reset.spec` › «restablecer con la sesión abierta…» y añadí 2 pruebas del cliente:
  - la misma cuenta: la sesión se revoca y «Iniciar sesión» muestra el formulario de `/login`, sin barra de usuario, y `/auth/me` se vuelve a pedir;
  - otra cuenta: la sesión sigue y la barra de usuario se mantiene.

| Suite | Resultado |
|---|---|
| Servidor | **561/561** |
| Cliente | **258/258**; lint termina con código 0; build OK |
| E2E completo (375 y 1280 px) | **76/76**, sin saltadas ni flaky |
| `password-reset.spec` + `visitor.spec`, `--repeat-each=3` | **54/54** (R11-Q1: 3/3 a 375 y 3/3 a 1280) |

**R11-Q1 ✅.** BACK-22 sigue APROBADO. Las notas INFO de arriba no cambian.

## Ronda 12 · QA-27: catálogo AniList y búsqueda abierta (C-11)

**Base:** `feat/qa-tests` con `main` @ `ef219c7` ya fusionado (merge rápido, sin conflictos).

**Integración temporal:** `feat/backend` @ `b98330c` (BACK-23) fusionado con `feat/frontend` @ `34a4f68` (FRONT-23 + merge de R11-Q1). Sin conflictos; se le copiaron mis pruebas y se corrieron en ese árbol, que ya se borró. En el E2E el proveedor sigue siendo `fixture`.

### Pruebas nuevas y adaptadas (solo carpetas de pruebas)

- **`server/tests/anilist.test.js`** (nuevo, 77 pruebas, `fetch` simulado, nada sale a la red):
  - **Petición:**
    - POST a `graphql.anilist.co` con JSON y sin clave;
    - el texto del usuario va solo en `variables`, también uno malicioso con comillas, llaves, `$` y otra `query`;
    - la consulta es idéntica para dos búsquedas distintas;
    - `isAdult: false` y `type: ANIME` en las 4 consultas;
    - `perPage: 24`, `pageInfo` y los órdenes `SEARCH_MATCH`, `POPULARITY_DESC` y `SCORE_DESC`;
    - la ficha usa `Media(idMal: $id)`;
    - `currentSeason` en UTC, en los límites de cada estación.
  - **Listas:**
    - descarta los resultados con `idMal` null, ausente, de texto o decimal, y los repetidos;
    - `lastPage: null`; `Page` null da una página vacía;
    - las tarjetas no llevan campos del detalle.
  - **Normalización:**
    - la ficha completa de Cowboy Bebop;
    - los 7 formatos, incluido `TV_SHORT`→TV, y uno desconocido da null;
    - nota 0–100 → 0–10 con un decimal; 0, null o negativa dan null;
    - los 5 estados → `airingStatus`/`airing`/`status`, y uno desconocido da null;
    - título en romaji; el inglés vacío da null;
    - año desde `seasonYear` → `startDate.year` → null;
    - 0 episodios o minutos dan null; `javascript:` en la imagen da null;
    - `rank` solo del RATED `allTime`; tráiler solo si viene de YouTube; temporada en minúsculas.
  - **Sinopsis (`plainText`):**
    - `<br>` se convierte en salto de línea y las demás etiquetas se quitan (también `<script>`);
    - entidades con nombre y numéricas;
    - **una sola pasada**: `&amp;lt;` queda `&lt;`;
    - las entidades desconocidas se dejan tal cual;
    - como mucho una línea en blanco seguida;
    - si queda vacía, null.
  - **Errores:**
    - `Media` null o sin `idMal` da 404;
    - HTTP 404 con «Not Found.», que es lo que devuelve AniList, da 404 sin reintentar;
    - `errors` «Not Found» en un 200 da 404;
    - otros `errors`, sin `data`, una respuesta que no es JSON, un fallo de red o un 500 dan 502, sin filtrar el mensaje de AniList;
    - un error no queda en la caché.
  - **Límites:**
    - un 429 con `Retry-After: 7` espera 7 s; un `Retry-After` muy grande se acota a 10 s;
    - un 429 sin `Retry-After` reintenta tras 1, 2 y 4 s y luego da 502;
    - la cola deja ≥ 2 s entre consultas y como mucho 30 por minuto (32 consultas medidas).
  - **Caché:**
    - la misma búsqueda, sin importar mayúsculas ni espacios, se pide una sola vez;
    - otra página se pide aparte;
    - los resultados duran 30 min;
    - dos fichas iguales pedidas a la vez generan una sola consulta;
    - `createCatalog({ provider: 'anilist' })` no tiene `animeNews`, así que las noticias salen del RSS.
- **Búsqueda abierta (servidor):**
  - `visitor.test.js`: la búsqueda pasa de PRIVATE a OPEN; sin sesión da 200, llama a `search` y nunca a `detail`; `q` vacía sigue dando 400.
  - `visitorLimits.test.js`:
    - el caso 2 gasta el cupo de visitante también con búsquedas;
    - el caso 7 ahora espera 429, también para una búsqueda inválida porque el límite va antes que la validación, y no se llama al proveedor.
  - `anime.routes`, `airingStatus` y `session`: sin el 401 de la búsqueda.
- **Cliente:**
  - `visitor.test.jsx`:
    - `/buscar` sin cuenta se queda y muestra resultados, sin aviso de login y sin `/api/me/*`;
    - un 429 en la búsqueda muestra el error, no el login;
    - la barra da sugerencias al visitante y Enter lleva a `/buscar?q=…`;
    - elegir una sugerencia abre la ficha.
  - **`anilistDetail.test.jsx`** (nuevo):
    - los textos de C-11 en es/en, sin «MyAnimeList» en los diccionarios ni en la página;
    - una ficha sin nota, `scoredBy`, episodios ni puesto muestra «Sin puntuación todavía» y «Desconocido», sin fila de puesto y sin «null», `undefined` ni NaN;
    - las tarjetas con datos nulos en Explorar y en la búsqueda del visitante se ven bien.
  - **`synopsisWrap.test.js`** (nuevo, entorno node): la regla `.synopsis` tiene `overflow-wrap: anywhere` y `white-space: pre-line`.
- **E2E (`visitor.spec.js`):**
  - «/buscar → login» y «barra → login» se reemplazaron por «el visitante busca y ve resultados»: sugerencias, Enter, resultados y la ficha con la tarjeta, sin `/api/me/*` ni 401;
  - se añadió «entra directo a `/buscar?q=`»;
  - **una ficha al estilo AniList** (respuesta interceptada: sin nota, episodios ni puesto, con una sinopsis que trae una URL de 400 caracteres) se ve **sin scroll horizontal a 375 y 1280 px** y no muestra «MyAnimeList».

### Resultados (árbol temporal `b98330c` + `34a4f68`)

| Suite | Resultado |
|---|---|
| Servidor | **639/639**, 33 archivos |
| Cliente | **271/271**, 16 archivos; lint termina con código 0 en servidor, cliente y e2e; build OK |
| E2E completo (375 y 1280 px), proveedor `fixture` | **78/78** en la 2.ª corrida; sin saltadas ni flaky |
| `visitor.spec`, `--repeat-each=3` | **36/36** |

En la 1.ª corrida del E2E falló 1 de 78: `visual.spec` › «dark: …contraste AA» a 375 px, por el h1 «Buscar» medido a `#363637`, que parece el texto a mitad del fundido de entrada. Ese caso a 375 px pasó **6/6** con `--repeat-each=6`. Lo anoto como intermitente de la prueba, no de la app.

En la 1.ª corrida del cliente fallaron 5 pruebas por tiempo en el arranque en frío (la primera transformación de Vite en el árbol nuevo). La 2.ª corrida pasó entera sin tocar nada.

### Comprobación manual contra AniList real (4 consultas, ~6 s por la cola de 2 s)

- `detail(1)` → Cowboy Bebop: TV, 26 episodios, nota 8.6, finalizado, `season` spring, 24 min, puesto 54, tráiler de YouTube y `scoredBy` null. La sinopsis llega sin etiquetas ni entidades.
- `search('frieren')` → 4 resultados con `idMal`. Uno es «Sousou no Frieren 3rd Season», en `upcoming`, con nota y episodios null: el caso nulo existe de verdad.
- `seasonNow(1)` → FALL 2026: 24 resultados y `hasNextPage: true`.
- `detail(99999999)` → 404 `catalog.notFound`.

### QA-13

- **BACK-23 (`b98330c`): APROBADO.** Cumple la tabla de C-11. Notas INFO, que no bloquean:
  - La cola hacia AniList no tiene tope. Con la búsqueda abierta a cualquiera, muchas búsquedas distintas a la vez esperan en fila, ~2 s cada una; el temporizador de 10 s solo empieza con el `fetch`. La caché y el cupo de 60/hora por IP lo atenúan. [sin verificar con carga real]
  - Un HTTP 400 de AniList, que solo ocurriría con una consulta mal escrita en el código, se traduce a `catalog.badSearch` («La búsqueda no es válida») también en la ficha y en el top.
  - Las sugerencias del visitante gastan el mismo cupo de 60/hora que Explorar, la ficha y Noticias. Es lo que pide C-11, pero conviene vigilar que no haga falta subirlo.
- **FRONT-23 (`34a4f68`): APROBADO.** `/buscar` es pública, la barra da sugerencias al visitante y Enter va a `/buscar?q=`. La ficha se ve bien sin nota, `scoredBy` ni episodios, y las sinopsis largas se parten sin scroll a 375 px. Los textos no nombran MyAnimeList en la interfaz; solo quedan comentarios en el CSS y en `format.js`.

**Sin verificar por QA:** el cambio de `CATALOG_PROVIDER` en Render y en el `.env` local (lo hace el Lead), producción, lector de pantalla y Safari.

## QA-28 · `visitor.spec.js:53` intermitente (fallo de la prueba, no de la app)

**Síntoma:** «peticiones a /api/me/* siendo visitante» con `GET /api/me/list/1` ×2, en `movil-375` y `escritorio-1280`.

**Traza (diagnóstico temporal, borrado después; mismos tamaños, `main` sin cambios):** los `/api/me/list/1` salen **después** de `RESP 201 /api/auth/register` y de la navegación a `/anime/1`, ya con sesión:

```
1249 ms  RESP 201 /api/auth/register
1249 ms  NAV  /anime/1
1271 ms  REQ  GET /api/me/list/1      (con sesión: correcto)
1277 ms  RESP 200 /api/me/list/1
```

Causa: la comprobación de la línea 102 se evaluaba justo al cambiar la URL, y las peticiones de la ficha ya autenticada llegan unos 20 ms después. Según la carrera, salía o no. No es un error de la app.

**Arreglo (solo `e2e/tests/visitor.spec.js`):** `watchApi` guarda `seen.visitor` = copia de `me` y `unauthorized` al recibir la respuesta `201` de `POST /api/auth/register`. Es el punto causal: lo que el visitante pidió va antes, y el navegador no puede pedir nada de la cuenta nueva antes de recibir esa respuesta. La prueba comprueba `seen.visitor` con la misma exigencia (cero `/api/me/*` y cero 401 fuera de `/api/auth/me`).

**Otras pruebas de `visitor.spec.js`:** revisadas. Ninguna compara después de iniciar o cerrar sesión: «busca y ve resultados», «entra directo a /buscar», la ficha AniList y «cerrar sesión» son visitante todo el tiempo (sus comprobaciones son estrictas sin carrera), y «Noticias y cookie revocada» filtra `/api/me/*` a propósito. No se tocaron.

**Resultados:**
- `npx playwright test tests/visitor.spec.js --repeat-each=3`: **36/36** (375 y 1280 px).
- `npx playwright test`: **78/78**.

**Sin verificar:** la traza `show-trace`; la marca de tiempo se midió con `page.on` en un spec temporal.

## Ronda 13 · QA-29: avisos de amistad por correo y preferencias (contratos C-12 y aclaraciones)

**Base:** `feat/qa-tests` con `main` @ `5f9534e` (BACK-24 + FRONT-24) fusionado, y `db:migrate:test` aplicado a `animestack_qa_test` (`users.lang` y `users.email_notifications`).

### Servidor

- **`server/tests/friendMail.test.js`** (nuevo, 23 pruebas), con `setMailer` falso, `whenIdle()` y `resetFriendMailThrottle()`:
  - Solicitud pendiente → 201 y un correo a quien la recibe, con su dirección, `kind: 'friend-request'` y el enlace `/amigos`.
  - Idioma del destinatario, no del remitente (en → inglés; es → español aunque el remitente hable inglés).
  - Avisos apagados → no sale nada y la solicitud se crea igual.
  - Solicitud que falla (409) → no sale correo.
  - Antispam: enviar, cancelar y reenviar dentro de 24 h → un correo. Con `vi.useFakeTimers({ toFake: ['Date'] })`: a 1 s del límite no avisa; a 1 s después sí.
  - El tope es por pareja: otro remitente sí avisa.
  - Un intento a destinatario con avisos apagados no consume el tope.
  - Aceptar → 200 y correo a quien envió, con enlace `/u/{quien aceptó}`, en su idioma. Con los avisos de quien envió apagados, no sale nada.
  - Aceptar dos veces a la vez (`Promise.all`) → una 200, una 404 y un solo correo. Secuencial: la segunda da 404 y no manda nada.
  - Cruce: sale solo «aceptó», a quien envió la primera; ningún correo de solicitud.
  - Fallo del transporte → 201 igual; el log muestra `b***@example.com` y no el correo completo.
  - Fallo al aceptar → 200 igual.
  - Transporte `log`: `[mail:log] friend-request|friend-accepted <to> <link>`; `reset-link` y el correo sin enlace no cambian.
  - Plantilla: un nombre con `<script>` sale escapado (llamada directa a `buildFriendEmail`); el registro devuelve 400 para ese nombre.
  - Claves `mail.friendRequest.*`, `mail.friendAccepted.*` y `mail.footer.*` en es y en, con las mismas claves y textos distintos.
- **`server/tests/preferences.test.js`** (nuevo, 14 pruebas):
  - Register guarda el idioma del dispositivo; sin cabecera, `es`.
  - Login desde un dispositivo en inglés pisa el idioma (aclaración 8).
  - `/auth/me` trae `lang` y `emailNotifications`.
  - `PATCH /api/me/account/preferences`: 401 sin sesión; cambia el idioma y los avisos, y persiste; cambio de los dos a la vez.
  - Validación: `{}` y campo de más → 400 con `fields._` y sin guardar nada; `lang: 'fr'` → `fields.lang`; `emailNotifications` no booleano (`'si'`, `1`, `null`) → `fields.emailNotifications`.
  - No toca a otro usuario.
  - Con los límites activos: 10 peticiones → 200 y la 11.ª → 429 con `limit.attempts`.

**Resultado:** `server: npm test` **676/676** (35 archivos; 639 de la base + 37 nuevas).

### Cliente

- **`client/tests/preferences.test.jsx`** (nuevo, 11 pruebas), con `AuthProvider` real y `fetch` simulado. Sin jest-dom: aserciones planas.
  - Interruptor: «Editar perfil» abre el panel; `h3` «Avisos por correo»; `#email-notifications` con la etiqueta; marcado según la cuenta.
  - Al apagarlo: `PATCH { emailNotifications: false }`, «Guardado».
  - Mientras guarda: «Guardando…» y `aria-busy="true"`; un segundo clic no manda nada.
  - Si falla: `alert` «No se pudo guardar el cambio. Inténtalo de nuevo.» y la casilla vuelve a su valor.
  - En inglés, etiqueta y estados en inglés.
  - Selector (en `NavBar`): visitante → 0 peticiones a `/api/me/*`; con sesión → `PATCH { lang: 'en' }` sin error; si falla, el idioma se queda y no hay alerta; `aria-pressed` y pulsar el activo no manda nada.

**Resultados:** `client: npx vitest run` **285/285** (18 archivos; 274 de la base + 11 nuevas). `npm run lint` sin avisos y `npm run build` correcto.

### E2E

- **`e2e/tests/friend-mail.spec.js`** (nuevo, 4 pruebas, con dos o tres usuarios en contextos distintos):
  1. Solicitud desde `/amigos` (UI) → línea `[mail:log] friend-request <beto> <base>/amigos` → aceptar (UI) → `friend-accepted <ana> <base>/u/beto`, y no sale ninguna `friend-request` en la aceptación.
  2. Beto apaga los avisos en su perfil; tras recargar sigue apagado. Ana le envía una solicitud y luego otra a Carla. Cuando aparece la línea de Carla, no hay ninguna línea para Beto. La señal es la solicitud a Carla, que sí avisa.
  3. Con sesión, el idioma se cambia con `PATCH` y `/api/auth/me` devuelve `lang: 'en'`.
  4. Visitante: cambiar de idioma no pide nada de `/api/me/*`.
- `visitor.spec.js` (QA-28) sigue en verde.

**Resultados:** `npx playwright test` **86/86** (78 de la base + 8 nuevas; 2 pruebas × 2 tamaños para la 1.ª y la 2.ª, y 2 × 2 para las de idioma). `friend-mail.spec.js` y `visitor.spec.js` con `--repeat-each=3`: **60/60**.

### Incidencias de las pruebas (no de la app)

- Dos pruebas de amistad de la primera versión fallaban porque «Solicitud enviada» aparece dos veces (en los resultados y en «Solicitudes enviadas»); ahora se toma la primera.
- En la primera versión del cliente, `beforeAll(() => app.set(...))` devolvía la app como limpieza de Vitest (ya documentado en `passwordLimits.test.js`); se corrigió con llaves.
- El selector de idioma de la barra se pinta en dos menús, así que las pruebas toman el primero. Tras pulsar «English» la interfaz cambia a inglés: la referencia del botón se guarda antes del clic.

### Hallazgos para el Lead

- **Ningún error de la app** en esta ronda: todos los casos del contrato C-12 y las aclaraciones se cumplen.
- **`<script>` en el nombre de usuario:** el registro no admite `<` ni `>` (la regex de usuario es `[a-zA-Z0-9_]`), así que la prueba de escape solo puede ser unitaria (llamada directa a `buildFriendEmail`). Es correcto, pero el escape de la plantilla no se prueba de punta a punta.
- **Prueba negativa del E2E:** «no sale correo para Beto» depende de una señal en segundo plano (la solicitud a Carla). Es determinista en la práctica (3/3 repeticiones), pero no es una garantía formal. El caso exacto está cubierto en el servidor con `whenIdle()`.

**Sin verificar por QA:** Resend con clave real (el transporte `log` es el de las pruebas), y Safari.

## Ronda 14 · QA-30 parte 1: pruebas unitarias de la función de Cloudflare (C-13)

**Base:** `feat/qa-tests` con `main` @ `4dcd031` (lo de R14 y BACK-25) fusionado. Archivo nuevo: `client/tests/apiProxy.test.js` (entorno `node`, `fetch` simulado, sin dependencias nuevas).

Cubre `client/functions/api/[[path]].js` (`proxyRequest`, `buildTarget`, `buildUpstreamHeaders`, `onRequest`):
- **Destino:** solo `API_ORIGIN` con el mismo pathname y query; una ruta en `API_ORIGIN` se ignora; sin `env`, el origen de Render.
- **Sin proxy abierto:** `/api`, `/no-api/x`, `/apiario/x`, `//otro-host/api/x` y `/api/../x` → 404 sin llamar a `fetch`; nunca cambia de host.
- **Método y cuerpo:** POST JSON llega igual (`ArrayBuffer`, `content-type`); PUT, PATCH y DELETE llevan cuerpo; GET y HEAD sin cuerpo; `redirect: 'manual'` y un 302 se devuelve con su `Location`, sin seguirlo.
- **Cabeceras de la petición:** se copian `cookie`, `content-type` y `accept-language`; se quitan `host`, `connection`, `keep-alive`, `transfer-encoding`, `upgrade`, `te`, `trailer`, `content-length`, `forwarded` y `proxy-*`; el `X-Forwarded-For` del navegador se reemplaza por `CF-Connecting-IP`; sin ella no queda ninguno; `x-forwarded-proto: https`.
- **Respuesta:** status y cuerpo intactos; dos `Set-Cookie` llegan separadas (`getSetCookie()`); `no-store` si el back no manda `Cache-Control`, y se respeta si lo manda.
- **Errores:** `fetch` que lanza, o `API_ORIGIN` que no es URL → 502 `{ error }` solo con esa clave, en es (sin cabecera, `es-MX`) o en (`en-US`), `Content-Language` correcto, y sin trazas ni detalles del fallo en el cuerpo.

**Comprobación de la propia suite:** con la función alterada (sin el reemplazo de `X-Forwarded-For` y con `redirect: 'follow'`) fallan 2 pruebas, así que sí detectan esos cambios. La función se restauró sin diferencias.

**Resultados:**
- `client: npx vitest run`: **319/319** (19 archivos; 285 de la base + 34 nuevas).
- `npm run lint`: sin avisos (exit 0).

**Hallazgos:** ninguno en la función. Todo lo que pide C-13 se cumple.

**Sin verificar aquí:** el comportamiento real de Pages (`Request`/`Response` de Workers); se cubre con el smoke E2E de la parte 2, contra la URL `*.pages.dev`.

## Ronda 14 · QA-30 parte 2: smoke contra la copia de Cloudflare (Worker)

**Base:** `feat/qa-tests` con `main` fusionado (Worker en `wrangler.jsonc` y `client/worker/index.js`). **URL:** `https://animestack.victorortiz928.workers.dev` (producción: TiDB detrás de Render).

**Archivos:** `e2e/smoke/smoke.spec.js` (nuevo), `e2e/playwright.smoke.config.js` (nuevo; falla al arrancar si no hay `BASE_URL`), script `npm run smoke` en `e2e/package.json` y una sección en `e2e/README.md`. No entra en `npx playwright test` (la suite normal sigue sin salir a internet).

**Qué comprueba** (solo lectura, sin cuentas), a 375 y 1280 px:
- Portada: «Animes del momento» con tarjetas.
- Ficha `/anime/52991` por enlace directo y recarga en la misma ruta (título «Frieren», tarjeta «Crea una cuenta…»).
- `/buscar?q=frieren` con resultados.
- `/noticias`.
- `/amigos` y `/mi-lista` → `/login`.
- Ruta inventada: texto «Esta página no existe», y el documento no es un 404.
- `robots.txt`: 200, con `Disallow: /api/` y `Disallow: /anime/`.
- Fuentes: ninguna desde otro origen, y al menos una cargada.
- Sin scroll horizontal en las páginas comprobadas.
- Consola: sin errores ni excepciones, salvo el 401 de `GET /api/auth/me` para visitantes.

**Comprobación del filtro de la consola:** sin filtrar, la portada, la ficha, la búsqueda, noticias, `/amigos` y la ruta inventada dan 8 entradas de error, todas `401` de `/api/auth/me`. Además hay 2 avisos (`warning`), no errores: uno de Chrome sobre `powerPreference` y otro del iframe de YouTube del tráiler («No available adapters»). El filtro solo excusa el 401 de esa URL, así que no tapa otros errores.

**Resultados:** `BASE_URL=https://animestack.victorortiz928.workers.dev npm run smoke`: **16/16** (8 pruebas × 2 tamaños), en 26 s. Render estaba despierto (la primera petición respondió en ~0,2 s).

**Hallazgos:** ninguno. La copia de Cloudflare cumple lo que pide el smoke. El Worker sirve `/robots.txt`, `/anime/52991` y la ruta inventada, y `/api/health` responde 200 vía proxy.

**Observaciones (no bloquean):**
- La ruta inventada devuelve un estado HTTP distinto de 404 (SPA, 200). Es lo esperado con `not_found_handling: single-page-application`, pero significa que buscadores podrían indexarla. Si importa, Cloudflare puede servir un 404 real para rutas que no son de la app.
- El smoke no prueba sesión ni escritura (decisión del Lead: el Lead ya lo hizo con `curl`).

**Sin verificar aquí:** Safari, y la cookie de sesión desde el navegador en el dominio `*.workers.dev` (lo probó el Lead con `curl`).

## Ronda 14 · QA-31: IP del visitante firmada por el proxy (contrato C-14)

**Base:** `feat/qa-tests` con `main` fusionado (BACK-26, `ea5c447`). **Archivos:** `server/tests/clientIp.test.js` (nuevo, 16 pruebas) y `client/tests/apiProxy.test.js` (+5 pruebas de C-14).

**Servidor** (cupo: `POST /api/auth/login`, `authLimiter`, 20 cada 15 min por IP, con `enableRateLimits` activo):
- Secreto correcto + IPv4 o IPv6 válida: el cupo cuenta por esa IP; la 21.ª da 429 con el mensaje en español. Dos IPs firmadas distintas no comparten cupo. Con espacios alrededor, se recorta y se acepta.
- Secreto incorrecto, vacío o ausente: se cuenta por `req.ip`, y cambiar la IP falsa no escapa del cupo.
- IP inválida (`no-es-ip`, `999.1.1.1`, `1.2.3`, vacía, 200 caracteres, con puerto, con zona IPv6) con secreto correcto: cuenta por `req.ip`.
- `PROXY_SECRET` vacío en la config: las cabeceras se ignoran aunque el navegador mande el secreto vacío.
- Express: en `req.headers` no llega ninguna de las dos cabeceras, con secreto correcto o incorrecto. `req.clientIp` es la firmada o `req.ip`.
- `secretMatches`: solo coincide el mismo texto; longitudes distintas no lanzan; `undefined`, `null`, arrays y números → `false` sin lanzar; sin secreto esperado nunca coincide.

**Worker** (`client/tests/apiProxy.test.js`, `buildUpstreamHeaders(headers, env)`):
- Las cabeceras `x-animestack-*` del navegador se descartan aunque no haya `PROXY_SECRET`.
- Con `PROXY_SECRET` y `CF-Connecting-IP`: salen la IP del Worker y su secreto, y no el valor que mandó el navegador.
- Sin secreto, o sin `CF-Connecting-IP`: no sale ninguna de las dos, ni la que mandó el navegador.
- Extremo a extremo (`proxyRequest` con `fetch` simulado): el backend recibe la IP firmada y el secreto del Worker.

**Comprobación de la propia suite:** con `secretMatches` aflojado (acepta cualquier secreto), fallan 7 de las 16 pruebas del servidor. El archivo se restauró sin diferencias.

**Resultados:**
- `server: npm test`: **692/692**, 36 archivos (676 de la base + 16 nuevas).
- `client: npx vitest run`: **324/324**, 19 archivos (319 de la base + 5 nuevas).
- `npm run lint` (cliente): sin avisos.

**Hallazgos:** ninguno en la función ni en el middleware. Todo lo que pide C-14 se cumple.

**Sin verificar aquí:** que `req.ip` detrás de Render coincida con la IP del socket que espera el middleware en producción (lo comprobó el Lead con la huella `pk` y la cuenta `r` por el Worker).

## Ronda 15 · QA-32: recomendaciones «Te puede gustar» (contrato C-15)

**Base:** `feat/qa-tests` con `main` fusionado (BACK-27 y FRONT-26, y luego `c7b48fa`: lote 404 de AniList partido en mitades). **Archivos nuevos:** `server/tests/recommendations.service.test.js` (29), `server/tests/anilist.recommendations.test.js` (24), `server/tests/recommendations.routes.test.js` (14), `client/tests/recommendations.test.jsx` (9), `e2e/tests/recommendations.spec.js` (6 × 2 viewports).

**Servidor: servicio** (funciones puras y caché del resultado):
- Semillas: score ≥7 ordenadas por nota y recencia, hasta 10, completadas hasta 3 con vistos/viendo sin nota (peso 0,6). Géneros favoritos con los 5 de mayor peso.
- Exclusiones: todo id de la lista (también «Dropped»). Votos capados a 100. Bonus de género. Desempates en orden. Máximo 12 ítems, `because` ≤2, `needsList` sin semillas. Resultado determinista.
- Caché de 6 h por usuario y huella de la lista: un cambio de lista recalcula, otro usuario no reutiliza. Sin semillas no hay llamada al proveedor. Un error no se cachea.

**Servidor: AniList** (con `fetch` simulado):
- Lotes de 10 (12 semillas → 2 peticiones). Alias `m0…mN`; los ids van solo en `variables`; el texto de la consulta es fijo para cada tamaño de lote.
- Descartes: adultos, sin `idMal`, votos ≤0. Normalización (score 85 → 8,5).
- **Id desconocido (404 de AniList, cambio del Lead):** lote `[1, 999, 21]` con 999 inexistente → 1 y 21 con recomendaciones, 999 con `[]`, sin lanzar. Una segunda llamada con 999 no hace `fetch`.
- Otro error GraphQL, respuesta sin `data`, red caída y 502 → 502 con `catalog.unavailable` sin el texto de AniList. Ningún fallo se cachea.
- Caché por semilla de 24 h compartida, incluido `[]`; `clearCache` la vacía.

**Servidor: rutas** (`/api/me/recommendations`, proveedor `fixture`):
- 401 sin sesión. Con lista de 1, 21 y 5114: la primera es 9253 con `because` [1, 21]; no aparecen 1, 21, 5114 ni el adulto 99001.
- `needsList` con lista vacía y con solo «plan» y «dropped».
- Dos GET → una sola llamada al proveedor. Tras un `PUT` la primera pasa a 11061 (recalculado). Por usuario.
- Un 502 del proveedor se devuelve y el siguiente GET ya funciona. Sin `catalog.recommendations` → 501 con mensaje en es y en en.

**Cliente** (`Recommendations` y `ExplorePage`, idioma fijado en `es`):
- Carga: `role=status` con el esqueleto. Éxito: tarjetas, «Porque te gustó Cowboy Bebop» y «Porque te gustaron Cowboy Bebop y Spirited Away»; una sola petición.
- Error: `role=alert` con el mensaje y «Reintentar», que vuelve a pedir y pinta los datos.
- `needsList` y vacío: mensaje con enlace a `/mi-lista`. 501: no pinta nada y no muestra error.
- Portada con sesión: aparece y pide `/api/me/recommendations`. Visitante: no aparece y no hay ninguna petición a `/api/me/*`.

**E2E** (`fixture`, `e2e/tests/recommendations.spec.js`):
- Usuario que puntúa 1 (9), 21 (8) y 5114 (10) por la API: la portada muestra «Te puede gustar», la tarjeta 9253 y «Porque te gustó…» con Cowboy Bebop; no aparece ninguno de sus animes.
- Visitante: sin «Te puede gustar». Usuario sin lista: «Puntúa algunos animes…» y enlace a `/mi-lista` que navega.
- QA-28 (visitante) sigue en verde en la suite completa.

**Resultados:**
- `server: npm test`: **759/759**, 39 archivos.
- `client: npx vitest run`: **333/333**, 20 archivos. `npm run lint`: sin avisos (quitada una constante sin usar de mi archivo).
- `e2e: npx playwright test`: **92/92**.

**Hallazgos:** ninguno en la función ni en el proveedor. El 404 de AniList se cubre con el nuevo caso de lote partido (el comportamiento anterior, alias `null` tolerado, ya no existe y su prueba se sustituyó).

**Sin verificar aquí:** la comprobación de mutación (aflojar la lógica y ver que fallan pruebas) no se hizo para QA-32. El 404 real de AniList solo se verificó con el `fetch` simulado; lo comprobó el Lead contra la API real.

## Ronda 16 · QA-33: filtro por géneros (contrato C-16)

**Base:** `feat/qa-tests` con `main` fusionado (`0f511cb`: BACK-28 y FRONT-27). **Archivos:** `server/tests/search.genres.routes.test.js` (nuevo, 28), `server/tests/anilist.genres.test.js` (nuevo, 10), `server/tests/anilist.test.js` (una prueba actualizada), `client/tests/genreFilter.test.jsx` (nuevo, 25), `e2e/tests/genre-filter.spec.js` (nuevo, 3 × 2 viewports).

**Prueba rota actualizada** (`anilist.test.js`, «el texto del usuario va solo en variables…»): ahora espera `variables` = `{ page, q, genres: null, sort: ['SEARCH_MATCH'] }`. Sigue verificando lo mismo: el texto del usuario (con comillas, llaves y `$`) no aparece en la consulta. Además comprueba `genre_in: $genres` y `sort: $sort`, y que `SEARCH_MATCH` no está escrito en el texto.

**Servidor: validación** (`GET /api/anime/search`, con la ruta real):
- Sin `q` ni `genres` (también `genres=` vacío o solo espacios) → 400, motivo `validation.search.required` en `fields.q`.
- Género desconocido, `Hentai`, más de 3, repetidos (también `action,ACTION`), vacío en la lista (`Action,`) o parámetro repetido → 400, motivo `validation.search.genres` en `fields.genres`. No llega a llamar al proveedor.
- Mayúsculas normalizadas al nombre exacto (`action,SCI-FI,slice of life` → `Action`, `Sci-Fi`, `Slice of Life`). Los 18 géneros de la lista son válidos.
- Solo géneros, sin texto → 200 y `search('', 1, ['Action'])`. Solo texto → `search(q, page)` sin tercer argumento, como antes.

**Servidor: AniList** (`fetch` simulado y reloj que avanza):
- Solo géneros: `q` null, `genres` ordenados, `sort: ['POPULARITY_DESC']`. Con texto: `SEARCH_MATCH`. Texto y géneros: los dos. Array vacío = `genres` null.
- La consulta es la misma con y sin géneros, con `$genres: [String]` y `$sort: [MediaSort]`. Un nombre como «Slice of Life» nunca aparece literal en la consulta.
- Caché: `Drama,Action` y `Action,Drama` comparten entrada (una sola petición). Otro conjunto, otra página u otro texto sí piden. `Bebop` y `bebop` comparten.

**Servidor: fixture y proveedores** (ruta real):
- Lógica Y: `Action` → 1, 21, 5114; `Action,Adventure` → 21, 5114; `Action,Drama` → 5114; `Mecha` → vacío. `q` + género filtra los dos.
- Misma forma de respuesta (`items` y `pagination`).
- `jikan` con géneros → **501** `search.genresUnavailable` por HTTP (con `es` y `en`); `jikan` sin géneros sigue funcionando. `rapidapi` con géneros → 501 y ninguna petición a la red.

**Servidor: cupo de visitante:** sin sesión, 60 búsquedas por géneros dan 200 y la 61.ª da 429 `limit.catalog`. La búsqueda por texto de la misma IP también da 429, es decir, comparten el cupo.

**Cliente** (`genreFilter.test.jsx`, idioma `es`):
- `lib/genres`: 18 géneros sin Hentai, máximo 3; `parseGenres` (mayúsculas, repetidos, desconocidos, máximo 3); `searchPath` (cada parámetro solo si tiene valor, comas literales).
- Panel: el icono es un `button` con nombre y `aria-expanded`; al abrirlo aparecen los 18 chips con `aria-pressed` y `aria-controls` apuntando al panel. Con 3 elegidos los demás quedan deshabilitados y sale «Máximo 3 géneros».
- Contador visible y texto oculto («Géneros elegidos: N») enlazado con `aria-describedby`.
- Escape cierra el panel y el foco vuelve al icono; Escape desde el campo de texto también lo cierra. Clic fuera cierra y devuelve el foco. Limpiar vacía la selección sin cerrar.
- Ver resultados navega a `?generos=Action,Drama` y cierra el panel; al aplicar, el foco vuelve al icono. Solo géneros → `?generos=Mecha`; texto + géneros → `?q=bebop&generos=Action`. Sin texto ni géneros → «Escribe el nombre de un anime», sin navegar.
- `SearchPage`: pide `/anime/search?genres=Action,Drama&page=1` (sin `q`) y `q` + `genres` cuando hay los dos. Subtítulos «Animes de Action + Drama» y «Resultados para «bebop» en Action». Chips activos en su lista, × con enlace a la URL sin ese género (conserva el texto). URL con `Foo,action,Action,Hentai` → solo `Action` (saneado). Más de 3 → los 3 primeros. 501 → `role="alert"` con el aviso y sin «Reintentar». Sin `q` ni géneros → no llama al catálogo.

**E2E** (`fixture`, 375 y 1280 px):
- Visitante: abre el icono, elige Action sin texto y pulsa Ver resultados → URL `?generos=Action` y 3 animes (1, 21, 5114). Añade Drama → `Action,Drama` y 1 anime (5114). Quitar el chip Drama con su × → vuelve a 3.
- Action + Adventure → 2 animes (sin el 1).
- Con el panel abierto no hay scroll horizontal; a 375 px el panel cabe dentro de la pantalla.

**Resultados:**
- `server: npm test`: **797/797**, 41 archivos (759 de la base + 28 + 10).
- `client: npx vitest run`: **358/358**, 21 archivos (333 + 25). `npm run lint`: sin avisos. `npm run build`: correcto.
- `e2e: npx playwright test`: **98/98** (92 + 6).

**Hallazgos:** ninguno en producción. Todo lo que pide C-16 se cumple en las pruebas.

**Sin verificar aquí:** la consulta contra AniList real (`genre_in` con `$genres` y `sort` con `$sort`), que solo se probó con `fetch` simulado. No se hizo la comprobación de mutación. No se probó en Safari.

## Ronda 16 · QA-34: fila de chips de género (FRONT-28, §5 de PLAN-R16)

**Base:** `feat/qa-tests` con `main` fusionado (`f03b131`: FRONT-28). **Archivos:** `client/tests/genreFilter.test.jsx` (reescrito, 26 pruebas) y `e2e/tests/genre-filter.spec.js` (reescrito, 2 pruebas × 2 viewports). El servidor no cambió (C-16 igual).

**Qué fallaba antes:** 15 pruebas del panel viejo (icono, panel, contador, Limpiar, Ver resultados, chips activos con ×). Se quitaron; las de `lib/genres`, subtítulos y 501 siguen igual.

**Cliente** (`GenreChips` dentro de `SearchBar`, idioma `es`; la URL es la única fuente del estado):
- «Todos» `aria-pressed=true` al inicio. El grupo «Géneros» tiene 19 botones: «Todos» y los 18 en orden.
- Un toque navega a `/buscar?generos=X`; con `q` en la URL la conserva (`?q=bebop&generos=Action`).
- Otro género se agrega con lógica Y (`Action,Drama`); tocarlo de nuevo lo quita.
- Quitar el último: con `q` → `/buscar?q=…`; sin `q` → `/buscar` sin parámetros.
- Con 3 elegidos, los demás quedan `disabled` y sale el status «Máximo 3 géneros»; quitar uno lo libera.
- «Todos» limpia la selección y conserva `q`.
- `aria-pressed` del chip elegido: `true` (y `false` en los demás).
- En inglés, «All» y el grupo «Genres».
- `SearchBar` con la fila: buscar texto conserva los géneros de la URL; con géneros y sin texto, «Buscar» también busca; sin texto ni géneros sale «Escribe el nombre de un anime». No queda icono de filtro ni «Ver resultados».
- `SearchPage`: subtítulos, la fila refleja la URL, géneros inventados y repetidos se sanean (la fila marca solo Action), máximo 3, 501 con `role="alert"` y sin «Reintentar», y sin `q` ni géneros no llama al catálogo.

**E2E** (`fixture`, 375 y 1280 px):
- Visitante en `/buscar`: toca Action → 3 animes (1, 21, 5114); agrega Drama → 1 (5114); toca Drama otra vez → vuelve a 3; «Todos» → `/buscar` sin animes.
- Sin scroll horizontal de la página en ambos viewports. A 375 px la fila desborda (`scrollWidth > clientWidth`) y se puede desplazar (`scrollLeft` > 0 tras moverla).

**Resultados:**
- `server: npm test`: **797/797**, 41 archivos (sin cambios en el servidor).
- `client: npx vitest run`: **359/359**, 21 archivos. `npm run lint`: sin avisos (quitados dos imports sin usar). `npm run build`: correcto.
- `e2e: npx playwright test`: **96/96** (98 de QA-33 menos las 6 del panel viejo, más las 4 de la fila).

**Hallazgos:** ninguno en producción.

**Sin verificar aquí:** las flechas ‹ › de la fila (solo a partir de 720 px, `aria-hidden`) no tienen prueba propia; el E2E no mide el degradado. No se hizo la comprobación de mutación ni se probó en Safari.

## Ronda 17 · QA-35: «Dónde verlo» en la ficha (contrato C-17)

**Base:** `feat/qa-tests` con `main` fusionado (`04fc8cb`: BACK-29 y FRONT-29). **Archivos:** `server/tests/streaming.test.js` (nuevo, 24), `server/tests/streaming.routes.test.js` (nuevo, 5), `server/tests/anilist.test.js` (una prueba actualizada), `client/tests/whereToWatch.test.jsx` (nuevo, 22), `e2e/tests/where-to-watch.spec.js` (nuevo, 3 × 2 viewports), `e2e/tests/language.spec.js` (una prueba corregida, ver abajo).

**Prueba rota actualizada** (`anilist.test.js`, «detalle completo de Cowboy Bebop»): añade `streaming: []`, porque la respuesta sin `externalLinks` da lista vacía.

**Servidor: filtro de `externalLinks` de AniList** (`streamingFromExternalLinks`, con `streamingLinks`):
- Solo `STREAMING` y sin `isDisabled`. Descarta `http:`, `javascript:` y lo que no es URL.
- Sin repetidos sin distinguir mayúsculas: `Netflix`, `netflix`, `NETFLIX` → se queda el primero con su URL y color.
- Máximo 10, en el orden de AniList; un repetido no cuenta contra el máximo.
- Color: `#F47521`, `#e50914` y `#AbCdEf` se conservan; `red`, `#FFF`, `#GGGGGG`, `F47521`, `#F47521FF`, `null` → `null`.
- Sitio recortado a 60 caracteres y sin espacios sobrantes; vacío o solo espacios se descarta.
- La URL pasa por `safeUrl`: `https://n.com` → `https://n.com/`.
- Entrada que no es lista → `[]`.
- La consulta de la ficha pide `externalLinks { site url type isDisabled color }`.

**Servidor: Jikan y RapidAPI:**
- Jikan con `streaming: [{ name, url }]` → mapeado con `color: null`. Sin `streaming` o vacío → `[]`. Un `http:` o sin `url` se descarta; repetidos se quedan con el primero.
- RapidAPI → `streaming: []`.

**Servidor: ficha por HTTP con el fixture real** (`GET /api/anime/:malId`):
- 1 (Cowboy Bebop) → Crunchyroll (`#F47521`) y Netflix (`#E50914`), ambos `https`. El `http:` y el desactivado del fixture no salen.
- 21 (One Piece) → una plataforma (Crunchyroll).
- 5114 (Fullmetal Alchemist: Brotherhood) → `[]`.
- Los demás campos de la ficha siguen igual.

**Cliente** (`WhereToWatch`, idioma `es`, y la ficha `/anime/1` con la ruta real):
- Título «Dónde verlo» y texto «Lo puedes ver en:» antes de las píldoras.
- Cada píldora es un enlace `https` con `target="_blank"` y `rel` que incluye `noopener` y `noreferrer`.
- Nombre accesible «Ver en Netflix (se abre en otra pestaña)»; en inglés, «Watch on … (opens in a new tab)».
- El ↗ va con `aria-hidden`. La nota «La disponibilidad puede variar según tu país.» sale debajo solo cuando hay plataformas.
- Punto de color con el color válido (`rgb(244, 117, 33)` para `#F47521`); sin color o con uno inválido (`red`, `#FFF`, `#GGGGGG`, `F47521`, `javascript:…`) no lleva estilo y queda gris. El color nunca va al texto.
- Lista vacía, `undefined` y `null` → «No conocemos plataformas para este anime.» y sin la nota ni enlaces. En inglés, «We don't know where to stream this one yet.».
- Un `http:` no se pinta; si solo llega `http:`, es como estar vacío. Un elemento sin `site` o sin `url` se descarta sin romper.
- Ficha completa `/anime/1` como visitante: se ve el bloque, y no se pide nada a `/api/me/*`.

**E2E** (`fixture`, 375 y 1280 px):
- Visitante en `/anime/1`: «Dónde verlo», Crunchyroll y Netflix con `href` `https`, `target="_blank"` y `rel` con `noopener` y `noreferrer`; la nota visible.
- `/anime/5114`: «No conocemos plataformas para este anime.», sin nota y sin enlaces «Ver en …».
- Sin scroll horizontal en la ficha de 375 px.
- Contraste AA de `visual.spec.js` (claro y oscuro, en `/anime/1` y el resto de páginas): **38/38** en verde. La auditoría recorre todos los elementos con texto del `body`, y el nombre de cada plataforma va en un `span` dentro de la píldora, así que queda cubierto.

**Corrección de una prueba (no es bug de la app):** `language.spec.js`, «UI y mensajes del servidor en inglés», fallaba de forma intermitente en `/mi-lista` («My list» no aparecía). Causa: el test hacía `goto('/mi-lista')` justo después de pulsar «Log in», sin esperar la respuesta del login; a veces la navegación ganaba a la petición, no había cookie y la página caía en `/login`. Ahora espera la respuesta `200` de `/api/auth/login`. Con `--repeat-each=4`: 32/32.

**Resultados:**
- `server: npm test`: **826/826**, 43 archivos (797 + 29 nuevas).
- `client: npx vitest run`: **381/381**, 22 archivos (359 + 22). `npm run lint`: sin avisos. `npm run build`: correcto.
- `e2e: npx playwright test`: **102/102** (96 + 6 de «Dónde verlo»).

**Hallazgos:** ninguno en producción. Todo lo que pide C-17 se cumple en las pruebas.

**Sin verificar aquí:** `externalLinks` contra AniList real (solo con `fetch` simulado); la respuesta real de `/full` de Jikan (solo con el formato que espera el código). No se hizo la comprobación de mutación ni se probó en Safari.

## QA · E2E de la revisión: «Dónde verlo» en inglés, «Te puede gustar» a 375 px y logout

**Base:** `feat/qa-tests` con `origin/main` fusionado (`c81d5be`: BACK-30 `PUBLIC_APP_URL` exige https en producción). **Archivos:** `e2e/tests/where-to-watch.spec.js` (+2 pruebas), `e2e/tests/recommendations.spec.js` (+1 prueba), `e2e/tests/session.spec.js` (nuevo, 1 prueba). Sin cambios en servidor ni cliente.

**1. «Dónde verlo» en inglés** (`where-to-watch.spec.js`, `localStorage['animestack_lang']='en'` antes de cargar, con `addInitScript`):
- Título «Where to watch», texto «You can watch it on:» y nota «Availability may vary by country.», con las claves de `en`.
- Las píldoras se llaman «Watch on Crunchyroll (opens in a new tab)» y «Watch on Netflix (opens in a new tab)», con `target="_blank"` y `rel` que incluye `noopener` y `noreferrer`.
- **Muchas plataformas a 375 px:** el fixture solo tiene dos plataformas para la ficha 1, así que la respuesta real de `/api/anime/1` se sustituye con `page.route` por diez plataformas (`route.fetch()` y luego `fulfill`). Comprueba: diez píldoras visibles, repartidas en varias líneas (no todas a la misma altura), `document.documentElement.scrollWidth <= 375` y sin scroll horizontal. El caso es solo de móvil; en escritorio se omite a propósito.

**2. «Te puede gustar» a 375 px** (`recommendations.spec.js`): el viewport se fija a 375×812 dentro del test, para que corra igual en los dos proyectos. Con sesión y las semillas 1, 21 y 5114:
- La sección y la fila `.reco-row` se ven; el título «Te puede gustar» y el primer «Porque te gustó…» son visibles.
- La primera tarjeta mide al menos 44 px de alto y 80 de ancho, y queda entera dentro de la pantalla (`x >= 0` y `x + width <= 375`).
- Sin scroll horizontal de la página, y al pulsar la tarjeta navega a `/anime/<id>`.

**3. Logout y cookie** (`session.spec.js`, nuevo):
- Tras el registro, la cookie `animestack_session` tiene `httpOnly: true`, `sameSite: 'Lax'` y `path: '/'`, y `/api/auth/me` responde 200.
- «Cerrar sesión» en `/mi-lista` responde `204` en `/api/auth/logout` y lleva a `/login`.
- Después, la cookie ya no está en el contexto, `/api/auth/me` responde 401, y recargar la portada muestra el estado de visitante (enlaces «Iniciar sesión» y «Crear cuenta», sin «Cerrar sesión» y sin `recommendations`). A 375 px se abre el menú antes de buscar esos enlaces.

**Resultados:**
- `e2e: npx playwright test`: **109 pasan y 1 se omite** (110 en total: 102 anteriores + 8 nuevas). La omitida es la variante de escritorio de «muchas plataformas», que solo corre a 375 px.
- No se corrieron `server` ni `client` en esta tarea (la petición era la suite E2E).

**Hallazgos:** ninguno nuevo en producción.
- Conocido, no nuevo: el logout solo borra la cookie (decisión R3, BACK-10). Un JWT copiado sigue valiendo hasta caducar; es el riesgo H-09 de `.agents/AUDIT.md`. El E2E no lo prueba porque es la decisión aprobada.

**Sin verificar aquí:** no se hizo la comprobación de mutación; la prueba de «muchas plataformas» usa una respuesta simulada con `route`, no datos reales de AniList.

## Ronda 18 · QA: E2E del catálogo con filtros (C-18)

**Base:** `feat/qa-tests` con `main` local fusionado (`059f357`: catálogo como pestaña principal con filtros). **Archivos:** `e2e/tests/catalog-browse.spec.js` (nuevo, 12 pruebas × 2 viewports), `e2e/tests/recommendations.spec.js` (una aserción), `server/tests/browse.test.js` (+4 pruebas).

**E2E existentes:** la suite completa falló en 2 casos de «visitante no ve «Te puede gustar» en la portada». Esperaban el título «Animes del momento», pero la portada abre ahora en Catálogo. Se cambió la aserción a «Catálogo de anime». Es el único E2E que asumía la pestaña «Del momento»; el resto sigue en verde. Sin cambios en producción.

**E2E nuevo** (`catalog-browse.spec.js`, `fixture`, 375 y 1280 px; los desplegables se buscan por nombre accesible, son `combobox`):
- La portada abre en Catálogo: pestaña marcada con `aria-current`, grupo «Filtros del catálogo», Orden en popularidad y Tipo vacío.
- Cada filtro cambia la URL y los resultados: Tipo Película → solo `/anime/9001`; quitarlo vuelve a la lista completa; Próximamente → `5114` y `9005`; año actual → `9003`; Orden Mejor puntuados → `5114` primero.
- Combinación: `tipo=tv` + `estado=upcoming` → `5114` y `9005`, sin `9001`.
- Género desde la portada (`Comedy`) filtra en `/` sin ir a `/buscar` → `9003` y `9004`. Desde «De temporada» salta a Catálogo con ese género.
- «Limpiar filtros»: solo aparece con algún filtro activo y vuelve a `/`.
- Atrás y adelante del navegador recorren los filtros.
- «De temporada» muestra `1`, `21` y `5114`, sin barra de filtros; la pestaña Catálogo vuelve.
- Visitante sin sesión: el catálogo funciona y no hay ninguna petición a `/api/me/*`.
- 375 px: Orden y Tipo en la misma fila, Estado debajo, todo dentro de la pantalla y sin scroll horizontal.
- En inglés: «Anime catalog», «Catalog», «This season», «All-time top», «Sort», «Type», «Status», «Year», «Clear filters».
- Sin resultados (`tipo=ova&estado=upcoming`): «No hay animes con esos filtros.» y su botón de limpiar.

**Servidor** (`browse.test.js`, 45 casos que ya había; añadidos 4 que faltaban): `recent` con `status=airing` (RELEASING y fecha mínima, sin `statusNot`); la clave de caché distingue formato y estado; `page=1001` → 400 con el campo `page`; visitante con el cupo de catálogo: 60 peticiones pasan y la 61.ª da 429 `limit.catalog`.

**Resultados:**
- `e2e: npx playwright test`: **133 pasan y 1 se omite** (134 en total). La omitida es la variante de escritorio de «muchas plataformas», que solo corre a 375 px.
- `server: npm test`: **899/899**, 47 archivos.
- `client: npx vitest run`: **426/426**, 25 archivos. `npm run lint`: sin avisos.

**Hallazgos:**
- Ninguno en producción. Los filtros, la URL, las combinaciones y el orden se comportan como pide C-18.
- Infraestructura de pruebas (no es de la app): en Windows, las corridas de Playwright a veces dejan vivos los servidores de `webServer` (el back `src/index.js` y el vite de `e2e/vite.e2e.config.js`). La siguiente corrida falla con «port 3100 is already used». Se limpian con `Stop-Process` sobre el puerto 3100 y el 5180. Sugiero añadir `reuseExistingServer: false` con un paso de limpieza o revisar el cierre del proceso hijo.

**Sin verificar aquí:** el 501 del catálogo con filtros en un proveedor real (jikan o rapidapi) no se prueba en E2E porque el proveedor `fixture` siempre lo implementa; está cubierto en servidor. No se hizo la comprobación de mutación ni se probó en Safari.

## Ronda 18 · QA: E2E del catálogo sin desplegables (solo géneros)

**Base:** `feat/qa-tests` con `origin/main` fusionado (`06e4cf5`). El front con el catálogo sin desplegables (`BrowseFilters` retirado, orden fijo por popularidad) **todavía no está en `main` local**, así que este spec **no se ha ejecutado**. Hay que correrlo cuando el front esté integrado y se haga `git merge main` aquí, sin solapar con las corridas del Lead (puertos 3100/5180).

**Archivo:** `e2e/tests/catalog-browse.spec.js` (reescrito). Se quitaron las pruebas de desplegables (Orden, Tipo, Estado, Año, «Limpiar filtros» con la barra, etc.).

**Pruebas nuevas o adaptadas:**
- La portada abre en Catálogo por popularidad: subtítulo «Todos los animes, de los más populares a los menos.», pestaña marcada, sin `combobox` de filtros; `9001` primero.
- `/?orden=score&tipo=movie&estado=upcoming&anio=2001` devuelve exactamente lo mismo que `/` (parámetros ignorados).
- Chip «Comedy» en la portada filtra en `/?generos=Comedy` sin ir a `/buscar` → `9003` y `9004`.
- Chip «Comedy» desde «De temporada» salta a Catálogo con ese género.
- Sin resultados con `/?generos=Mecha`: «No hay animes con esos filtros.» y «Limpiar filtros» que quita `generos` y vuelve a `/`.
- Atrás y adelante recorren `generos`.
- «De temporada» muestra `1`, `21`, `5114`, sin `9001`; la pestaña Catálogo vuelve a `/`.
- Visitante sin sesión: filtra por género sin peticiones a `/api/me/*`.
- 375 px: sin desplegables, la fila de géneros se desliza y no hay scroll horizontal.
- Inglés: «Anime catalog», «Every anime, most popular first.», «Catalog», «This season», sin «Clear filters» sin filtros activos.

**Resultados:** pendientes de ejecutar. Sin cambios en producción ni en `server/tests/browse.test.js` (el back no cambió el manejo de `browse` según el pedido).

**Pendiente:** cuando el front esté en `main`, correr `npx playwright test e2e/tests/catalog-browse.spec.js` y luego la suite completa, y anotar aquí los resultados.

**Resultados (tras `git merge main` con el front sin desplegables, merge `9e1a12c`):**
- `e2e/tests/catalog-browse.spec.js`: **20/20** (10 pruebas × 375 y 1280 px). En la primera corrida fallaron 2 pruebas × 2 viewports por errores del spec, no de la app: (1) el primer resultado por popularidad es `/anime/5114` (scoredBy 2 000 000), no `9001`; (2) el grupo de géneros en inglés se llama «Genres». Corregidas en el spec.
- `e2e: npx playwright test` (completa): **129 pasan y 1 se omite** (130 en total). La omitida es «muchas plataformas a 375 px» en escritorio, que solo corre a 375 px.

**Hallazgos:** ninguno nuevo en producción.

## Ronda 19 · QA: E2E de la pestaña «Para ti» (escrito, sin ejecutar)

**Base:** `feat/qa-tests` con `origin/main` (`8265e7c`). El front de «Para ti» (`/?vista=para-ti`) **no está todavía en `main` local**, así que este spec **no se ha ejecutado**; se correrá cuando el Lead avise.

**Archivo:** `e2e/tests/recommendations.spec.js` (reescrito). Pruebas: con sesión y semillas (pestaña entre Catálogo y De temporada, sin fila en la portada, cuadrícula de 1–12 tarjetas, `Porque te gustó…` en cada una, sin los animes de la lista); sin semillas → needsList con enlace a Mi lista; visitante sin pestaña y `?vista=para-ti` = Catálogo sin `/api/me/*`; 375 px sin scroll horizontal; inglés «For you».

**Pendiente de confirmar al ejecutar:** los selectores asumen que la pestaña es un enlace con nombre «Para ti», el h1 es «Para ti» y las tarjetas conservan `.reco-because` dentro de `.anime-grid`.

**Resultados (tras `git merge main` con «Para ti» y la fila de pestañas desplazable, merge `ee9eb35`):**
- `e2e: npx playwright test` (completa): **133 pasan y 1 se omite** (134 en total). La omitida es «muchas plataformas a 375 px» en escritorio, como antes.
- Los casos de «Para ti» (`recommendations.spec.js`) pasan contra el front real: pestaña, cuadrícula con «Porque te gustó…», needsList, visitante con `?vista=para-ti` sin `/api/me/*`, 375 px sin scroll horizontal e inglés «For you».
- Nuevo caso (375 px, con sesión): en `/?vista=top` la pestaña activa «Top de siempre» queda dentro de la fila visible (`nav.tabs`). Pasa.

**Hallazgos:** ninguno en producción.
