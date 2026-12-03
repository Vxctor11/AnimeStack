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

### QA-09 · `feat/frontend`

Pendiente: FRONT-06 a FRONT-08 aún no han pedido revisión.
