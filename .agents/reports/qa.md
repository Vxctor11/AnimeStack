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
