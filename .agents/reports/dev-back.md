# Informe DEV-BACK — Ronda 1

Fecha: 2026-12-03 · Rama: `feat/backend` (desde `master`, `5c637c5`) · Sin push ni merge.

## Completadas

| ID | Commit | Qué se hizo | Endpoints |
|---|---|---|---|
| BACK-01 | `fe100d4` | body-parser 2.3.0 → 2.4.0 (`npm audit`: 0). Errores 4xx de body-parser con su código; avatar vacío → 400. | Cualquiera con cuerpo; `PUT /api/me/avatar` |
| BACK-02 | `df2e9d2` | `withTransaction` en `db.js` (2 reintentos ante bloqueo mutuo; luego 409). | `POST /api/friends/requests`, `PUT/PATCH /api/me/list/:malId` |
| BACK-03 | `ae99476` | `middleware/rateLimits.js`, `TRUST_PROXY`, nombres reservados, una sola regex de usuario. | auth, cuenta, avatar, catálogo, solicitudes |
| BACK-04 | `ded8196` | Catálogo robusto (URL, fecha, JSON inválido, caché vencida), arranque estricto, proveedor `fixture`. | `/api/anime/*`, `/api/news` |
| BACK-05 | `7b9597e` | Contratos C-1 y C-2. | `/api/me/export`, `/api/me/share-links`, `/api/public/share/:token` |

Sin cambios de schema ni dependencias nuevas.

## Verificación

- `npm test` sobre `7b9597e`: **114/116**. Los 2 fallos son H-03 (`friends.test.js:138,190`), de QA-01.
- Lint: el backend no tiene script; `oxlint server/src` (binario del client del repo principal) sin avisos.
- Cada tarea se comprobó contra un servidor real usando `animestack_test`.
- Concurrencia: 20 solicitudes cruzadas sin ningún 500 en las corridas sin interferencia.
- **Sin verificar:** abrir el CSV en Excel (sí se comprobó BOM, CRLF, escape y neutralización de fórmulas). No se llamó a Jikan ni a RapidAPI reales.
- BACK-01 a BACK-05 no traen pruebas nuevas: `server/tests/**` es de QA.

## ⚠️ `animestack_test` compartida

Todos los agentes usan la misma base y cada prueba la vacía. Con dos corridas a la vez aparecen fallos falsos (vi entre 3 y 14, distintos cada vez) y 500 de clave foránea.

**QA:** mis corridas y verificaciones también escribieron y vaciaron esa base (aprox. 12:15–12:35 hora local del 2026-12-03). Si viste fallos raros en ese rato, repite la corrida.

Propuesta (Lead): una base por agente (p. ej. `animestack_back_test`, con su GRANT y `DB_NAME_TEST` en cada `.env`) o turnarse.

## Decisiones donde el plan no lo decía todo

Revisar antes del merge:

1. **Caché vencida (BACK-04).** «Servir lo vencido mientras se recarga» de forma literal rompe `jikan.test.js` (exige el valor nuevo justo al vencer). La caché espera la recarga hasta 500 ms (`staleWaitMs`); si tarda más, o la anterior falló, entrega lo vencido y sigue en segundo plano.
2. **`safeUrl` duplicada.** Está en `services/catalog/http.js` y en `services/news.js`. Importarla desde `news.js` crea un ciclo, y `news.js` no estaba en los archivos de la tarea. Unificar: que `news.js` la reexporte desde `http.js`.
3. **`TRUST_PROXY`** solo se aplica con `NODE_ENV=production`, como antes. Con Netlify → Render hay que poner `2` **[sin verificar en el deploy]**.
4. **`DELETE /api/me/share-links/:id`** con un id no numérico responde 404 (el contrato no define 400).
5. **Fecha del nombre de archivo** exportado: en UTC.
6. **Token público:** la columna `share_links.token` ignora mayúsculas por su collation; el código exige coincidencia exacta. Pasarla a `ascii_bin` cambiaría el schema.
7. **`fixture`** no tiene imágenes ni tráiler (para no salir a la red) y devuelve `[]` en noticias por anime. `/api/news` general sigue usando el RSS de ANN.

## Pendientes (fuera de mis tareas)

- Una URL con `%XX` roto (p. ej. `/api/users/%E0%A4%A`) da **500**; ya pasaba antes. En `/api/public` quedó en 404 por contrato. Arreglo: tratar `URIError` en `errorHandler.js`.
- Un campo de más en un body estricto devuelve el detalle en inglés (`fields._: "Unrecognized key"`); ya pasaba con los esquemas anteriores.
- `server/.env.example` aún no menciona `CATALOG_PROVIDER=fixture` (LEAD-03).

## Bloqueos

Ninguno.

## Notas para el equipo

- **Rama:** el plan menciona `agent/back`, pero trabajé en `feat/backend` como se me indicó. `agent/back` sigue en `cad8caf` sin cambios. El merge es de `feat/backend`.
- **`.env`:** con el OK del usuario copié `server/.env` a este worktree sin leerlo (git lo ignora).
- **QA-03 (429):** con `NODE_ENV=test` los límites no actúan; se activan con `app.set('enableRateLimits', true)`.
- **QA-02 (caché):** `createCache({ staleWaitMs })` permite probar la espera.
- **FRONT-05:** C-1 y C-2 están como en el plan. Errores: `{ error, fields? }`; con 10 enlaces activos, `POST` da 409.

## Cómo probar

Desde `server/`, en Git Bash:

```bash
npm install
CATALOG_PROVIDER=fixture npm run dev

# en otra terminal
B=http://localhost:3000
J="Content-Type: application/json"
curl -c c.txt -H "$J" -d '{"username":"probador","email":"probador@example.com","password":"clave-1234"}' $B/api/auth/register
curl -b c.txt -X PUT -H "$J" -d '{"status":"watched","score":9}' $B/api/me/list/1

# C-1
curl -i -b c.txt "$B/api/me/export?format=csv"
curl -i -b c.txt "$B/api/me/export?format=json&status=watched"

# C-2
curl -b c.txt -H "$J" -d '{"status":null}' $B/api/me/share-links      # 201, copiar link.token y link.id
curl -i $B/api/public/share/TOKEN                                     # 200 sin sesión
curl -i -b c.txt -X DELETE $B/api/me/share-links/ID                   # 204
curl -i $B/api/public/share/TOKEN                                     # 404

# BACK-01
curl -i -H "$J" -H "Content-Encoding: foo" -d '{}' $B/api/auth/login  # 415
curl -i -b c.txt -X PUT $B/api/me/avatar                              # 400
```

Esto escribe en la base de `DB_NAME` (desarrollo). Para no tocarla, arrancar con `DB_NAME=animestack_test`. El puerto 3000 puede estar ocupado por otro servidor ya abierto: usar `PORT=3001`.

---

# Ronda 2

Fecha: 2026-12-03 · Rama: `feat/backend` · Base de pruebas: `animestack_back_test` · Sin push ni merge a `master`.

## ⚠️ Antes de integrar en `master`: hay que migrar

BACK-09 cambia el schema. Con el código nuevo y una base sin migrar, **todas las rutas con sesión dan 500** (falta `users.token_version`).

| Base | Quién | Comando (desde `server/`) |
|---|---|---|
| `animestack` (desarrollo) | Usuario / Lead | `npm run db:migrate` |
| `animestack_test` (E2E) | Lead | `npm run db:migrate:test` |
| `animestack_qa_test` | QA | `npm run db:migrate:test` |
| `animestack_back_test` | DEV-BACK | ✅ hecha |

Solo migré la mía: **no** corrí `db:migrate` sobre la base de desarrollo. La migración solo agrega y altera; no borra filas.

## Completadas

| ID | Commit | Qué se hizo |
|---|---|---|
| BACK-06 (N-01, N-02) | `0cb29fd` | `%XX` roto → 400 «La dirección no es válida» (`/api/public/share` sigue en 404). Campo de más → `fields._: "Campo no permitido: x"`. |
| BACK-07 (N-03, H-26, H-27) | `b9f8293` | `safeUrl` única en `http.js` (`news.js` la reexporta). JWT sin `username`. Retirados 9 `export` sin uso y `cache.clear`. |
| BACK-08 (N-04) | `4ea3230` | Puerto 5174 en `.env.example` y en el valor por defecto; `fixture` y `TRUST_PROXY` documentados. |
| BACK-09 | `0c69349` | `users.token_version`, índice `user_anime(user_id, updated_at)`, `share_links.token` en `ascii_bin`. |

Además, `fc357cb` integra `master` (QA-06 y FRONT-09) en la rama, a pedido del Lead.

## Verificación

- `npm test` con `master` integrado y BACK-09: **281/281**, 0 skip, 0 todo, 3 corridas seguidas.
- `oxlint server/src server/scripts`: sin avisos.
- `db:migrate:test` dos veces: la primera hace los 3 cambios, la segunda ninguno.
- Instalación nueva (`schema.sql` en tablas temporales) igual a la base migrada, sin contar las claves foráneas.
- En un servidor real: logout y cambio de nombre → la cookie anterior da 401; el enlace público con otra capitalización da 404.
- **Sin verificar:** E2E (usa `animestack_test`, que es de Lead/QA) y el front con otra sesión revocada.

## Cambios de comportamiento

1. **Cerrar sesión cierra todas las sesiones** del usuario (todos los dispositivos). Cambiar el nombre cierra las demás y renueva la actual.
2. `requireAuth` hace una consulta a la base en cada petición con sesión.
3. Un token anterior a BACK-09 (sin `tv`) vale como versión 0: sigue entrando hasta el primer logout o cambio de nombre.
4. Un logout con un token ya revocado responde 204 y no toca las sesiones vigentes.
5. Un usuario inexistente recibe 401 y se le borra la cookie. Con un token revocado no se borra, para no pisar una cookie recién emitida.
6. El front ya manda al login ante un 401 (`SESSION_EXPIRED_EVENT`, leído en el código; no probado).

## Pendientes y notas

- `routes/public.js` aún compara el token a mano y su comentario dice que la collation ignora mayúsculas. Ya no es cierto tras migrar; no estaba en los archivos de BACK-09. Se puede quitar en una ronda siguiente.
- El `server/.env` de este worktree conserva `CLIENT_ORIGIN=http://localhost:5173` (no toco `.env`). Revisar también el de desarrollo: solo importa si el front llama sin el proxy de Vite.
- **QA-08:** para probar un token antiguo hace falta un usuario real y firmar `{ sub, username }` sin `tv`.

## Bloqueos

Ninguno.

## Cómo probar

```bash
npm run db:migrate && npm run db:migrate     # dos veces, sin error
curl -i -b c.txt localhost:3000/api/users/%E0%A4%A                                            # 400
curl -b c.txt -H "Content-Type: application/json" -d '{"status":null,"x":1}' localhost:3000/api/me/share-links   # "Campo no permitido: x"
cp c.txt viejo.txt
curl -b c.txt -c c.txt -X POST localhost:3000/api/auth/logout                                  # 204
curl -i -b viejo.txt localhost:3000/api/auth/me                                                # 401
```

---

# Ronda 3

Fecha: 2026-12-03 · Rama: `feat/backend` (desde `master`, `660796e`) · Base de pruebas: `animestack_back_test` · Sin push ni merge a `master`. Sin cambios de schema ni dependencias.

## Completadas

| ID | Commit | Qué se hizo | Archivos | Endpoint |
|---|---|---|---|---|
| BACK-10 (R2-B3) | `28e889d` | El logout solo borra la cookie (204); ya no sube `token_version`. El cambio de nombre sigue cerrando las demás sesiones. | `routes/auth.js` | `POST /api/auth/logout` |
| BACK-11 (R2-F4, C-1 v2) | `7f406e7` | `sep=comma\|semicolon` (por defecto `comma`), también en el escapado RFC 4180. | `validators/export.js`, `services/csv.js`, `routes/export.js` | `GET /api/me/export` |
| BACK-12 (R2-B1) | `64b3bd3` | Comentario del token público corregido. | `routes/public.js` | — |
| BACK-12 (R2-B2) | `1482526` | Espacio que faltaba en `news.js`; comentarios de `token_version` al día (solo comentarios, sin DDL). | `services/news.js`, `middleware/requireAuth.js`, `sql/schema.sql` | — |

## Bloqueos

Ninguno. El plan apuntaba a `routes/news.js`, pero el espacio estaba en `services/news.js`; el Lead autorizó ese archivo y los dos comentarios.

## Verificación

- `npm test` sobre `1482526`: **312/316**. Los 4 fallos son los esperados, todos en `tests/session.test.js`, porque usan el logout para revocar (QA-11).
- `oxlint src scripts`: sin avisos.
- `db:migrate:test` con el comentario nuevo de `schema.sql`: sin errores.
- Servidor real, BACK-10: logout en A → 204 y borra la cookie; B sigue en 200 en `/api/auth/me`; cambiar el nombre en B → la sesión nueva 200, la anterior y la de C 401.
- Servidor real, BACK-11: CSV con coma y con punto y coma; BOM, nombre de archivo y cabeceras iguales; `sep` no válido → 400. El escapado se comprobó llamando a `toCsv`.
- **Sin verificar:** abrir el CSV en un Excel con `;` y los E2E.

## Decisiones y consecuencias

1. **Un token copiado sigue valiendo** tras el logout, hasta que expire (7 días) o el usuario cambie su nombre. Es consecuencia de cerrar solo el dispositivo actual; no hay forma de cerrar todas las sesiones desde la app salvo cambiando el nombre.
2. **`sep` no válido con `format=json`** → 400 (apliqué «cualquier otro valor»); un `sep` válido se ignora. Vacío o repetido también son 400.
3. Con `semicolon`, una celda con coma ya no va entre comillas.
4. Del apartado «Cómo probar» de la ronda 2, la última línea (`401` con la cookie anterior tras el logout) ahora da **200**.

## Pendientes (fuera de mis archivos)

- `tests/session.test.js`, «un token ya revocado no puede cerrar las sesiones nuevas»: sigue en verde, pero ya no prueba nada (QA-11).

## Cómo probar

```bash
curl -c a.txt -H "Content-Type: application/json" -d '{"login":"probador","password":"clave-1234"}' localhost:3000/api/auth/login
curl -c b.txt -H "Content-Type: application/json" -d '{"login":"probador","password":"clave-1234"}' localhost:3000/api/auth/login
curl -i -b a.txt -c a.txt -X POST localhost:3000/api/auth/logout    # 204
curl -i -b b.txt localhost:3000/api/auth/me                         # 200
curl -i -b b.txt "localhost:3000/api/me/export?format=csv&sep=semicolon"
curl -i -b b.txt "localhost:3000/api/me/export?format=csv&sep=tab"  # 400
```

---

# BACK-13: SSL para MySQL (deploy en Render + Aiven)

Fecha: 2026-12-03 · Rama: `feat/backend` (desde `main`, `cbef1fe`) · Commit `77e3731` · Sin push. El usuario aprobó el cambio de configuración.

**Hecho:** variable opcional `DB_SSL_CA` (PEM de la CA, con saltos reales o `\n` escritos). Con valor, `ssl: { ca, rejectUnauthorized: true, verifyIdentity: true }`; vacía o ausente, sin SSL como antes. La lógica está en `src/dbSsl.js` (nuevo), que usan `src/config.js` (y por tanto el pool de `db.js`, sin cambios) y `scripts/migrate.js`. Documentada en `.env.example`. Sin cambios de schema ni dependencias.

**`verifyIdentity: true`** (commit `f53ce06`, aprobado por el Lead): sin él, `mysql2` valida la cadena del certificado pero no el nombre del host.

Resultado contra el MySQL local (certificado autogenerado, `CN=MySQL_Server_8.0.46_Auto_Generated_Server_Certificate`, sin SAN), siempre con su CA:

| Caso | Resultado |
|---|---|
| `localhost`, sin `verifyIdentity` (control) | conecta con TLS 1.3 |
| `localhost`, con `verifyIdentity` | **falla**: el nombre no coincide con el certificado |
| host igual al CN del certificado | conecta con TLS 1.3 |
| pool de `db.js` y `migrate.js` con `localhost` | fallan igual |

La opción tiene efecto: `mysql2` no la ignora.

**Verificado además**
- `npm test`: **331/331** en `animestack_back_test`. `oxlint src scripts`: sin avisos.
- `DB_SSL_CA` vacía: conexión sin cifrar; `db:migrate` (con `DB_NAME=animestack_back_test`) y el arranque se comportan igual (comprobado en `77e3731`).
- Con una CA ajena la conexión falla.
- **Sin verificar:** contra Aiven. No corrí `db:migrate` sobre la base de desarrollo.

**Para revisar**
- Con SSL, `DB_HOST` tiene que ser un nombre que figure en el certificado (anotado en `.env.example`). Con el MySQL local y su certificado autogenerado, `DB_SSL_CA` no sirve: hay que dejarla vacía.
- Con una IP en `DB_HOST`, `mysql2` 3.24.5 compara el certificado contra `localhost`, no contra la IP. No afecta a Aiven, que da un nombre de host.

**Cómo probar**

```bash
npm test
DB_SSL_CA="$(cat ca.pem)" npm run db:migrate    # ca.pem y los datos de conexión: del servicio de Aiven
```

---

# BACK-14: compatibilidad con TiDB

`891ad4b`: lectura con lock en `list.js` (500 en PUT simultáneos) y al contar enlaces en `shareLinks.js` (con snapshot al inicio se llegaba a 17 activos de 10); `npm test` 342/342 en MySQL, ambos fallos reproducidos con `START TRANSACTION WITH CONSISTENT SNAPSHOT` y corregidos, TiDB sin probar; coste solo en MySQL: con 10 usuarios distintos creando enlaces a la vez, un 5–9 % recibe 409 por gap locks (con 2 o 3, ninguno).

---

# BACK-22: ver sin cuenta (ronda 11, C-10)

Rama `feat/backend` desde `main` @ `8abf26c`, sin push. Sin dependencias nuevas ni cambios de esquema.

**Hecho**
- `middleware/optionalAuth.js` (nuevo): con sesión válida deja `req.user`; sin cookie, o con una inválida, caducada, revocada o de un usuario borrado, sigue como visitante. Nunca responde 401 ni toca la cookie.
- `middleware/requireAuth.js`: la comprobación de la cookie (firma, caducidad y `token_version`) pasó a `resolveSession(req)`, que comparten los dos middlewares. `requireAuth` se comporta igual que antes (401; borra la cookie solo si el usuario ya no existe).
- Abiertas con `optionalAuth`: `GET /api/anime/season`, `/top`, `/:malId`, `/:malId/news` y `GET /api/news`. `GET /api/anime/search` sigue con `requireAuth` (sin sesión, 401) y se resuelve antes que `/:malId`. Todo lo demás, igual.
- `middleware/rateLimits.js`:
  - Visitante: **un solo cupo por IP, 60 por hora**, compartido entre las rutas abiertas del catálogo y `/api/news`, clave `ip:<ip>` (`ipKeyGenerator`, seguro con IPv6), mensaje `limit.catalog`. Solo se aplica si no hay `req.user`.
  - Con sesión: `catalogLimiter` como hoy (60/min por usuario) en las rutas del catálogo, incluido `/search`; `/api/news` con sesión sigue sin límite. Un usuario desde una IP de visitante agotada sigue entrando con su cupo.
- Las respuestas son idénticas con y sin sesión.

**Verificado** (script contra `animestack_back_test`, 38 comprobaciones): visitante 200 en las cinco rutas abiertas y 401 en search, `/me/*`, `/auth/me`, users y friends; cookie ajena, basura, caducada, revocada y de usuario borrado → 200 como visitante sin `Set-Cookie` (y 401 en las privadas); 60 peticiones y luego 429 es/en repartidas entre anime y noticias; un usuario de la misma IP no se ve afectado; búsqueda sin sesión 401, no 429. `oxlint` sin avisos.

**⚠️ Pruebas que contradicen C-10 (son de QA, no las toqué)**: 6 fallan porque exigen 401 sin sesión en rutas que ahora son abiertas: `airingStatus.test.js` («sin sesión el catálogo sigue pidiendo login»), `anime.routes.test.js` (2: sin cookie y cookie basura/ajena/vencida), `news.routes.test.js` (sin sesión → 401), `news.test.js` («requieren sesión») y `session.test.js` («token revocado en todas las rutas con sesión», incluye `/api/anime/season`). Resto de la suite: 525 pasan. QA-26 debe actualizarlas (en `/search` sí siguen siendo 401).

---

# BACK-23: proveedor AniList y búsqueda abierta (ronda 12, C-11)

Rama `feat/backend`: commit encima de `6e04a67` (BACK-22) más el merge de `main` con los planes. Sin push. Sin dependencias nuevas ni cambios de esquema; no toqué `.env`.

**Hecho**
- `services/catalog/anilist.js` (nuevo): `search`, `seasonNow`, `top` y `detail` contra `POST https://graphql.anilist.co`. Consultas fijas con `isAdult: false` y `type: ANIME`; lo que escribe el usuario va solo en `variables`. Se piden `idMal` y se descartan los resultados sin él. `Page(perPage: 24)`; `search` con `SEARCH_MATCH`, `seasonNow` con la temporada actual y `POPULARITY_DESC`, `top` con `SCORE_DESC`; `pagination: { page, lastPage: null, hasNextPage }`.
- Normalización como en C-11: `title` ← romaji, `titleEnglish`, `imageUrl` (con `safeUrl`), tipos con los mismos textos que Jikan (`TV_SHORT`→TV), `score` ← `averageScore/10` con un decimal (0 → null), `airingStatus` (`RELEASING` y `HIATUS` → airing, `FINISHED` y `CANCELLED` → finished, `NOT_YET_RELEASED` → upcoming) y `status` con los textos de siempre. Detalle: sinopsis sin HTML (los `<br>` pasan a saltos de línea, se quitan las etiquetas y se decodifican las entidades en una sola pasada), `season` en minúsculas, `rank` RATED de todos los tiempos, `scoredBy` null, tráiler solo si es de YouTube.
- Errores: «Not Found» (HTTP 404 o `errors` en el cuerpo) → 404 `catalog.notFound`; otro error GraphQL, `data` ausente o red caída → 502 `catalog.unavailable`; 429 → reintento esperando `Retry-After` (tope de 10 s, como los demás proveedores).
- Cola de 2 s entre consultas y 30 por minuto; caché de 30 min y 500 entradas, como los demás. Sin `animeNews`: las noticias por anime siguen saliendo del RSS de ANN.
- `http.js`: `request(path, { method, body })`. Sin esas opciones la petición es idéntica a la de antes (no se añaden claves a `fetch`).
- `CATALOG_PROVIDER` acepta `anilist` (`config.js`, `catalog/index.js`). `.env.example` y `render.yaml` ahora con `anilist`; el valor por defecto en el código sigue siendo `jikan`.
- `GET /api/anime/search` pasa a `optionalAuth` con el cupo de visitante de C-10 (60 por hora por IP, compartido con el resto de rutas abiertas) y el de usuario con sesión. Sigue resolviéndose antes que `/:malId`.

**Verificado**: script propio con `fetch` simulado (consulta con variables y sin el texto del usuario, descarte sin `idMal`, normalización completa, 404, errores GraphQL, 429 con `Retry-After`, 2 s entre consultas, caché) y 5 consultas reales a AniList (búsqueda «naruto», ficha 5114, id inexistente → 404, temporada y top): todo correcto. `oxlint` sin avisos.

**⚠️ Para QA**: 6 pruebas siguen en rojo en esta rama porque exigen 401 sin sesión en rutas abiertas por C-10 (QA-26 las actualiza; con C-11 también `/search` pasa a 200 de visitante). Resto de la suite: 525 pasan.

---

# BACK-24: avisos de amistad por correo (ronda 13, C-12)

Rama `feat/backend` con `main` @ `3462ef3` y las aclaraciones del Lead. Sin dependencias nuevas. Cambio de esquema aprobado. No toqué `.env`.

**✅ Hecho**
- Esquema: `users.lang CHAR(2) NOT NULL DEFAULT 'es'` y `users.email_notifications TINYINT(1) NOT NULL DEFAULT 1`, en `schema.sql` y en `ADDED_COLUMNS`. Aplicado en `animestack_back_test`.
- `register` guarda `lang = req.lang`. `login` lo actualiza si cambió. `publicUser` suma `lang` y `emailNotifications` (boolean).
- `PATCH /api/me/account/preferences` (en `accountRouter`, con `accountLimiter`): zod estricto con al menos un campo. Responde 200 `{ user }` y 400 con `fields`: `_` si el cuerpo viene vacío o trae campos de más, y si no `lang` o `emailNotifications`. Solo toca `req.user.id`.
- Correos en `services/friendMail.js`:
  - Solicitud pendiente (201): aviso a quien la recibe, con enlace a `/amigos`.
  - Aceptar (200), o un cruce que se acepta solo: aviso de «aceptó» a quien envió la primera, con enlace a `/u/<quien aceptó>`. En el cruce no sale el de solicitud.
  - Cada correo va en el `users.lang` del destinatario y solo si tiene `email_notifications = 1`.
  - `username` escapado en el HTML. Pie con «Desactívalos en tu perfil» y `/u/<destinatario>`.
- Envío: fuera de `withTransaction`, después del commit, con `runInBackground`. Un fallo se anota con `maskEmail` y no cambia la respuesta.
- Antispam en memoria: un correo de solicitud por pareja remitente → destinatario cada 24 h. Se reserva sin `await` previo, así que dos solicitudes simultáneas no envían dos correos. Con los avisos apagados, o si falla la lectura de la base, el intento no gasta el tope.
- `accept` corre ahora en una transacción con `SELECT … FOR UPDATE` para saber quién envió la solicitud.
- Transporte `log`: `[mail:log] <kind> <to> <link>`, con `kind` `friend-request` o `friend-accepted`. Sin `kind`, la línea `reset-link` no cambia.
- La cola de segundo plano pasó a `services/background.js`. `passwordReset.js` sigue exportando `runInBackground` y `whenIdle`, con la misma firma. `maskEmail` y `escapeHtml` ahora se exportan desde `mailer.js`.
- i18n es/en: `mail.friendRequest.*`, `mail.friendAccepted.*`, `mail.footer.{optOut,linkHint}` y `validation.preferences.{empty,lang,emailNotifications}`.

**🧪 Verificado**
- `npm test`: 639/639. Ninguna prueba vieja se rompió con la nueva forma de `publicUser`. `oxlint` sin avisos.
- Prueba temporal (borrada, sin commitear), 7 casos:
  - `lang` y `emailNotifications` en register, login y me.
  - `PATCH`: 401 sin sesión, 200, no toca a otro usuario, y 5 cuerpos inválidos dan 400.
  - Solicitud → correo en inglés a beto. Aceptar → correo en español a ana. Aceptar dos veces → 404 y sin correo.
  - Cruce: solo «aceptó».
  - Antispam: los avisos apagados no gastan el tope, el reenvío no repite el correo y a las 24 h vuelve a salir.
  - Un mailer caído deja la respuesta en 201 y anota `b***@example.com`.
  - Líneas del transporte `log`.

**⚠️ Notas**
- Para QA: `setMailer(fake)`, `whenIdle()` (de `passwordReset.js` o `background.js`), `resetFriendMailThrottle()` y `FRIEND_REQUEST_MAIL_WINDOW_MS` (de `services/friendMail.js`). Cada mensaje lleva `{ to, lang, link, kind, subject, html, text }`. Las 24 h se prueban con `vi.useFakeTimers({ toFake: ['Date'] })`.
- El antispam vive en memoria: se reinicia con cada deploy o reinicio de Render.
- Lead: la migración en TiDB va **antes** de desplegar el back, porque `USER_COLUMNS` ya pide las columnas nuevas.

---

# BACK-25: proxy de `/api` en Cloudflare Pages (ronda 14, C-13)

Rama `feat/backend` con `main` @ `d9440a9`. Sin dependencias nuevas ni cambios de esquema. Sin push.

**✅ Hecho**
- `client/functions/api/[[path]].js` (JS estándar de Workers): reenvía solo a `env.API_ORIGIN || https://animestack-api.onrender.com`. Del destino solo se usa el `origin`; `pathname` y `search` son los de la petición.
  - La ruta debe empezar por `/api/`; si no, 404. Así `//otro-host/api/x`, `/api/../x` y `/api` no llegan al backend.
  - Mismo método y cuerpo (se lee con `arrayBuffer()`; no hay cuerpo en GET/HEAD). `redirect: 'manual'`.
  - Se quitan `host`, hop-by-hop (`connection`, `keep-alive`, `transfer-encoding`, `upgrade`, `te`, `trailer`, `proxy-*`), `content-length` (lo recalcula `fetch`) y `forwarded`.
  - `X-Forwarded-For` se **reemplaza** por `CF-Connecting-IP`; si no viene esa cabecera, se quita. `X-Forwarded-Proto: https`.
  - La respuesta conserva status y cabeceras, con varias `Set-Cookie`. Si el back no manda `Cache-Control` se pone `no-store`, y el `fetch` lleva `cf: { cacheTtl: 0 }`.
  - Si `fetch` falla, o `API_ORIGIN` está mal escrito: 502 `{ error }` en es/en según `Accept-Language`, sin trazas.
- `render.yaml`: solo comentarios (Netlify → Cloudflare Pages). Valores sin cambios.

**🧪 Verificado**
- Script con `fetch` simulado: ruta y query, POST con cuerpo, cabeceras copiadas y quitadas, XFF falso reemplazado, 2 `Set-Cookie` intactas, 302 sin seguir, 404 en `//evil.com/api/x`, `/api/../etc` y `/api`, 502 en inglés, y `API_ORIGIN` con ruta (se ignora la ruta).
- `client: npm run lint` y `npm run build` sin errores; `dist/` no contiene `functions/`. `server: npm test` 676/676.

**⚠️ Notas**
- Texto del 502: no copié `catalog.unavailable` (habla del catálogo) sino uno equivalente genérico: «El servidor no responde ahora mismo. Prueba de nuevo en un momento.» / «The server isn't responding right now. Try again in a moment.» Si prefieres el literal, es cambiar dos cadenas.
- Para QA: exporta `proxyRequest(request, env, fetchImpl)`, `buildTarget(url, apiOrigin)`, `buildUpstreamHeaders(headers)` y `onRequest({ request, env })`. El `fetchImpl` recibe `(url: string, init)` con `init.body` como `ArrayBuffer` o `undefined`, y `init.headers` como `Headers`.
- `cf` en el `init` lo ignora Node: solo lo usa Workers.

**`TRUST_PROXY` (razonado, no verificado en producción)**
Con `trust proxy = n`, Express cuenta la conexión del socket como salto 0 y confía en los `n` primeros; `req.ip` es la primera dirección **no** confiable, empezando por la derecha. Render añade al `X-Forwarded-For` la IP desde la que le llega la petición.
- Hoy: cliente → Netlify (pone XFF = cliente) → Render. En el servidor: socket = balanceador, XFF = `cliente, IP de Netlify`. Con 2 se confía en balanceador y Netlify, y `req.ip` = cliente. Es lo que funciona hoy.
- Con la función: cliente → función (XFF = `CF-Connecting-IP` = cliente) → Render. Cambia quién envía, no la forma: XFF = `cliente, IP de salida de la función` y el mismo socket. **`TRUST_PROXY=2` sigue dando la IP del cliente.** El valor es el número de saltos *después* del que fija el XFF, y ese número no cambia.
- Riesgo: si Cloudflare añadiera otra entrada al XFF en el subrequest de la función hacia Render, harían falta 3. No encontré eso documentado y no lo pude comprobar desde aquí. Cómo comprobarlo tras el deploy sin cambiar nada: pedir `/api/anime/top` 60 veces como visitante desde una IP (debe dar 429 a la 61) y ver que otra IP distinta sigue en 200; si el cupo es global para todos, `req.ip` es la IP de Cloudflare y habría que subir a 3.
- El valor lo cambia el Lead en Render, después del deploy, si hiciera falta.

---

# BACK-26: IP del cliente firmada por el proxy (ronda 14, C-14)

Rama `feat/backend` con `main` @ `d10106c`. Sin dependencias nuevas ni cambios de esquema. Sin push.

**✅ Hecho**
- `server/src/middleware/clientIp.js` (nuevo), montado al principio de `app.js`, antes de CORS y de cualquier limitador: si `X-AnimeStack-Proxy-Secret` coincide con `config.proxySecret` (SHA-256 de ambos + `timingSafeEqual`) y `X-AnimeStack-Client-IP` pasa `net.isIP`, `req.clientIp` es esa IP; si no, `req.ip`. Borra las dos cabeceras de `req.headers` siempre.
- `rateLimits.js`: todo cupo por IP usa `req.clientIp` con `ipKeyGenerator` (el `limiter` ahora trae `byIp` por defecto; el cupo de visitante usa `ip:<clientIp>`). Los cupos por usuario no cambian.
- `config.js`: `proxySecret` opcional (`PROXY_SECRET`). Sin él todo funciona como antes; en producción solo hay un `console.warn`.
- Worker (`client/functions/api/[[path]].js`): descarta siempre las dos cabeceras del navegador; con `env.PROXY_SECRET` (y `CF-Connecting-IP`) añade `X-AnimeStack-Client-IP` y `X-AnimeStack-Proxy-Secret`.
- `server/.env.example` (`PROXY_SECRET=` comentado) y `render.yaml` (`PROXY_SECRET`, `sync: false`). El secreto no está en `wrangler.jsonc`.

**🧪 Verificado**
- `server: npm test` 676/676, `oxlint` limpio; `client: lint` y `build` bien.
- Prueba temporal (borrada): secreto correcto (IPv4 e IPv6 → esa IP), secreto incorrecto, vacío, ausente en el back, IP inválida y cabeceras falsas sin secreto → `req.ip`, y las cabeceras nunca llegan a `req.headers`. Con límites activados: 25 IPs firmadas distintas hacen login sin 429; la misma IP 21 veces → 429 y otra IP firmada sigue en 401; con cabeceras falsas sin secreto todos comparten `req.ip` y se limitan.
- Worker con un fetch simulado: con secreto manda las dos cabeceras con los valores del Worker (las del navegador se ignoran); sin secreto no manda ninguna.

**⚠️ Notas**
- Lo pone el usuario: el mismo valor en el secret `PROXY_SECRET` del Worker y en `PROXY_SECRET` de Render. Primero Render (el back ignora las cabeceras si no hay secreto), después el Worker; en cualquier orden no rompe nada.
- Netlify no trae el secreto: sigue con `req.ip` como hoy. `TRUST_PROXY` se queda en 2.
- Tras el deploy: el `pk` de `RateLimit-Policy` debe ser estable entre peticiones desde la misma IP al entrar por el Worker.

---

# BACK-27: «Te puede gustar» (ronda 15, C-15)

Rama `feat/backend` con `main` @ `2d78dbf`. Sin dependencias nuevas ni cambios de esquema. Sin push. (El Lead pidió `back.md`; lo dejé aquí, en `dev-back.md`, donde están los reportes anteriores.)

**✅ Hecho**
- `anilist.js`: `recommendations(malIds)` → `Map<malId, [{ rating, anime }]>`. Una consulta por lote de hasta 10 semillas, con alias fijos `m0…m9` y los ids enteros solo en `variables`. Descarta `isAdult`, sin `idMal` y `rating <= 0`. Un id que AniList no conoce llega como alias `null` + «Not Found» y se tolera (semilla sin recomendaciones). Caché por semilla de 24 h compartida entre usuarios: las que ya están no se piden. Usa la cola y los reintentos de siempre; cualquier otro error → 502 `catalog.unavailable`.
- `fixture.js`: recomendaciones fijas y un `EXTRA` de animes que solo aparecen como recomendación (con ficha, pero no en temporada/top/búsqueda, para no alterar el E2E actual).
- `services/recommendations.js`: semillas, favoritos, puntos, desempates, `because` (hasta 2), 12 items, `needsList` (sin llamar al catálogo), caché de resultado de 6 h por usuario con la huella de la lista en la clave, y `clearRecommendationCaches(provider)` para las pruebas.
- `routes/recommendations.js`, montada en `/api/me/recommendations`: 401 sin sesión, 501 `recommendations.unavailable` si el proveedor no tiene el método (jikan, rapidapi), 502 si falla AniList.
- `cache.js`: `peek`, `set` y `clear` nuevos (no cambian el comportamiento anterior). i18n es/en: `recommendations.unavailable`.

**🧪 Verificado**
- `npm test` 692/692, `oxlint` sin avisos.
- Pruebas temporales (borradas): con `fetch` simulado, el texto de la consulta, los ids solo en `variables`, el descarte de adultos/sin idMal/rating 0, el alias null y que la segunda llamada no hace `fetch`. Con la ruta y el fixture: 401, `needsList` sin llamar al proveedor, exclusión de lo que ya está en la lista y del adulto, orden, caché del resultado, recálculo al cambiar una nota, 501, 502 y semillas sin nota.

**⚠️ Notas y desviaciones**
- `needsList` responde exactamente `{ items: [], seeds: 0, reason }`, sin `generatedAt` (el contrato no lo lista ahí).
- El resumen que devuelve `toAnimeSummary` no incluye `status` (nunca lo tuvo); las recomendaciones son ese resumen + `genres`, como el resto del catálogo.
- «Sin nota» para completar semillas es `score IS NULL` con `watched`/`watching`; una entrada con nota < 7 no es semilla.
- Si hay un valor vencido en la caché del resultado y AniList falla, `getOrLoad` entrega el vencido (comportamiento de `cache.js`) en vez de un 502; la clave lleva la huella de la lista, así que solo ocurre con la lista sin cambios pasadas 6 h.
- Una semilla cuyo lote falla no deja nada en caché; el 502 se reintenta en la próxima petición.

---

# BACK-28: filtro por géneros en la búsqueda (ronda 16, C-16)

Rama `feat/backend` con `main` @ `03182c5`. Sin dependencias nuevas ni cambios de esquema. Sin push.

**✅ Hecho**
- `routes/anime.js`: `/search` exige `q` o `genres` (si faltan los dos o vienen vacíos → 400 `validation.search.required`, en `fields.q`). `genres` va separado por comas y se valida contra `SEARCH_GENRES` (`validators/common.js`, los 18 del contrato) sin distinguir mayúsculas y normalizado al nombre exacto; más de 3, repetidos (también `action,ACTION`), vacíos (`Action,`), desconocidos, `Hentai` o el parámetro repetido (`genres=a&genres=b`) → 400 `validation.search.genres` en `fields.genres`. `optionalAuth` y el cupo por IP no cambian.
- `anilist`: una consulta fija `search(q, page, genres)` → `media(search: $q, genre_in: $genres, type: ANIME, isAdult: false, sort: $sort)`. Variables: `{ page, q: <texto>|null, genres: [ordenados]|null, sort: ['SEARCH_MATCH' | 'POPULARITY_DESC'] }`. Clave de caché: `search:<q en minúsculas>:<géneros ordenados>:<página>`; `['Drama','Action']` y `['Action','Drama']` comparten entrada.
- `fixture`: filtra por géneros con lógica Y (sin distinguir mayúsculas) y con `q` opcional.
- `jikan` y `rapidapi`: con `genres` no vacío → 501 `search.genresUnavailable`; sin `genres`, igual que antes.
- i18n es/en: `validation.search.genres`, `search.genresUnavailable`.

**Firma de `search`** en todos los proveedores: `search(q, page = 1, genres = [])`; `q` puede ser `''` si hay géneros. La ruta llama `search(q, page)` si no hay géneros (como siempre) y `search(q, page, genres)` si los hay.

**Géneros del fixture** (para el E2E): 1 Cowboy Bebop → Action, Award Winning, Sci-Fi · 21 One Piece → Action, Adventure, Fantasy · 5114 Fullmetal Alchemist: Brotherhood → Action, Adventure, Drama. Ejemplos: `Action` → 1, 21, 5114 · `Action,Adventure` → 21, 5114 · `Action,Drama` → 5114 · `Sci-Fi` → 1 · `Mecha` → ninguno. Los extras de recomendaciones (9253, 11061…) no salen en la búsqueda.

**🧪 Verificado**
- `oxlint` limpio. `npm test`: 758/759.
- Pruebas temporales (borradas): 400 sin `q` ni `genres`/vacíos, 7 casos inválidos de `genres`, normalización de mayúsculas, Y en el fixture, `q` + género, y en AniList las variables y la caché (dos órdenes del mismo conjunto = una sola consulta).

**⚠️ Desviaciones y pruebas viejas**
- Falla 1 prueba vieja de QA, por el cambio de contrato: `anilist.test.js` «el texto del usuario va solo en variables…» espera `variables` exactamente `{ page, q }`; ahora también llevan `genres: null` y `sort`. Hay que actualizarla (QA-33); no la toqué.
- El orden va como variable `$sort` (el texto de la consulta sigue siendo fijo) en vez de dos consultas distintas.
- `jikan.search` lanza el 501 de forma síncrona (la ruta ya lo recoge); no he probado el 501 de jikan/rapidapi por HTTP, solo que lanzan.

---

# BACK-29: «Dónde verlo» en la ficha (ronda 17, C-17)

Rama `feat/backend` con `main` @ `fb7b358`. Sin dependencias nuevas ni cambios de esquema. Sin push.

**✅ Hecho**
- La ficha (`GET /api/anime/:malId`) suma `streaming: [{ site, url, color }]`.
- `http.js`: `streamingLinks(links)` aplica las reglas comunes: solo https, sin repetir el sitio (sin distinguir mayúsculas, se queda el primero), máximo 10, `site` recortado de 1 a 60 caracteres, y `color` solo si cumple `/^#[0-9a-f]{6}$/i` (si no, `null`). `streamingFromExternalLinks(links)` añade el filtro de AniList: `type === 'STREAMING'` y `isDisabled !== true`.
- `anilist`: `externalLinks { site url type isDisabled color }` dentro de `DETAIL_FIELDS`, es decir, en la misma consulta y en la misma caché de la ficha. Sin consultas nuevas.
- `jikan`: mapea `streaming [{ name, url }]` de `/full` con `color: null`; si no viene, `[]`. `rapidapi`: `[]`.
- `fixture`: guarda los enlaces en formato AniList y la ficha los pasa por el mismo filtro. `externalLinks` no sale en la respuesta.

**Datos del fixture** (lo que devuelve la ficha)
- **1 Cowboy Bebop:** Crunchyroll `https://www.crunchyroll.com/series/GYQ4MW246/cowboy-bebop` `#F47521` y Netflix `https://www.netflix.com/title/80001` `#E50914`. Se descartan: «Sitio inseguro» (`http:`), «Sitio caído» (`isDisabled`) y «Official Site» (`INFO`).
- **21 One Piece:** Crunchyroll `https://www.crunchyroll.com/series/GRMG8ZQZR/one-piece` `#F47521`.
- **5114 y los extras de recomendaciones (9253, 11061…):** `[]`.

**🧪 Verificado**
- `oxlint` limpio. `npm test`: 796/797.
- Comprobado con scripts (sin dejar archivos): fixture (1 → 2, 21 → 1, 5114 → `[]`, y no aparece `externalLinks`); AniList con 15 enlaces STREAMING → 10, `isDisabled`, `javascript:`, SOCIAL y color «red» (→ `null`) correctos, nombre con espacios recortado, y sin `externalLinks` → `[]`; Jikan con duplicado, `http:` y nombre vacío descartados, y sin `streaming` → `[]`.

**⚠️ Prueba vieja que falla (QA)**
- `tests/anilist.test.js` → «AniList: normalización (C-11) > detalle completo de Cowboy Bebop» compara la ficha con `toEqual` campo por campo. Ahora recibe también `streaming: []`. Es la única; hay que añadirle ese campo (y ampliar la consulta/fixture de la prueba con `externalLinks` en QA-34).

**Notas**
- `safeUrl` normaliza la URL (por ejemplo `https://n.com` → `https://n.com/`).
- Al recortar `site` a 60 caracteres se vuelve a hacer `trim()`, así que nunca queda con un espacio al final.

---

# BACK-30: PUBLIC_APP_URL exige https en producción (endurecimiento)

Rama `feat/backend` con `origin/main` @ `ade6198`. Sin dependencias ni cambios de esquema.

- ✅ `server/src/config.js`: con `isProduction`, `PUBLIC_APP_URL` (o su valor por defecto, `CLIENT_ORIGIN`) debe empezar por `https://`; si no, el servidor no arranca: «PUBLIC_APP_URL debe empezar por https:// en producción, p. ej. https://animestack.online». Fuera de producción sigue aceptando `http://`.
- 🧪 `server/tests/publicAppUrl.test.js` (nuevo, proceso aparte por caso): producción + http → falla con el mensaje; producción + https (con barra final) → ok; producción sin `PUBLIC_APP_URL` con `CLIENT_ORIGIN` https → ok; con `CLIENT_ORIGIN` http o sin ninguno → falla; test y development + http → ok; valor sin protocolo → el mensaje de siempre. Suite: 832/832.
- ⚠️ Render: con `PUBLIC_APP_URL` o `CLIENT_ORIGIN` en `http://` el servicio dejará de arrancar tras este deploy. En producción deben ser `https://animestack.online` (o la URL `https://` de la copia del Worker).

---

# BACK-31: topes de correos de amistad por destinatario y global (auditoría run-2)

Rama `feat/backend` con `origin/main` @ `c81d5be`. Sin dependencias ni cambios de esquema.

- ✅ `server/src/services/friendMail.js`, en memoria y con ventana deslizante de 24 h:
  - por destinatario: máx. 10 correos de solicitud (`FRIEND_REQUEST_MAIL_PER_RECIPIENT`);
  - global: máx. 60 correos de amistad, solicitud + «aceptó» (`FRIEND_MAIL_GLOBAL`). La recuperación de contraseña no pasa por aquí: no cuenta ni se ve afectada;
  - el tope por pareja de siempre se mantiene; el «aceptó» solo cuenta para el global.
  - La reserva sigue siendo síncrona. Devuelve una función que la deshace: con los avisos apagados (o si falla la lectura del usuario) no se gasta ningún tope.
  - Si un tope lo impide: no se envía, `console.warn` sin datos personales («tope por destinatario» / «tope global»), y la API responde igual (la solicitud o la aceptación se crea).
  - Memoria: las listas por destinatario se podan al consultarlas; con ≥ 10 000 entradas se barren las caducadas (`SWEEP_ABOVE`). La lista global nunca pasa de 60. `resetFriendMailThrottle()` limpia los tres contadores.
- 🧪 `server/tests/friendMail.caps.test.js` (nuevo, 6 casos): 11 remitentes → 10 correos y 11 solicitudes creadas, y el aviso no lleva nombres ni correos; otro destinatario y las aceptaciones no se ven afectados; avisos apagados no gastan el tope; ventana de 24 h vencida vuelve a permitir (fake timers); global a 60 → no sale la solicitud 61 ni el «aceptó», pero sí la recuperación de contraseña; el «aceptó» cuenta para el global y tras 24 h vuelve a salir.
- Nota de contrato añadida en `.agents/PLAN-R13.md` (C-12).

---

# BACK-32: noticias desde el RSS de MyAnimeList (ANN bloquea con challenge)

Rama `feat/backend` con `origin/main` @ `8a6cf61`. Sin dependencias ni cambios de esquema. No uso la API v2 de MAL.

- ✅ `server/src/services/news.js`: el feed general sale de `https://myanimelist.net/rss/news.xml`; si MAL falla (red, respuesta no ok, XML que no se puede leer o feed sin noticias) se usa el RSS de ANN; si fallan los dos, 502 (el error es el de ANN). Una sola clave de caché (`feed`) de 30 min, mismo timeout (10 s) y `User-Agent: AnimeStack/1.0`.
- `parseMalRss(xml)` → mismo modelo que `parseAnnRss`: `{ id (guid), title, date ISO, url (safeUrl, sin ?_location=rss), source: 'MyAnimeList', excerpt, category: null, kind: 'news' }`. Las entidades doble-escapadas (`&#039;`, `&amp;#039;`, `&amp;quot;`) quedan como texto normal.
- **No añadí `image`**: el front (`NewsList`) no tiene campo para imagen en las noticias; `media:thumbnail` se ignora.
- Las noticias por anime (`filterNewsForAnime`) no cambian y filtran el feed resultante. Comentario de cabecera actualizado.
- 🧪 `server/tests/news.mal.test.js` (12 casos): modelo y entidades doble-escapadas con textos reales, limpieza del `?_location=rss`, descartes, MAL ok (ANN no se toca, caché), MAL 503 / sin red / XML roto / sin noticias → ANN, las dos fallan → 502, y filtro por anime. Además, una descarga real de MAL: 20 noticias, sin entidades sin decodificar.
- ⚠️ Pruebas viejas (`news.test.js`): siguen en verde, pero ahora su único `fetch` simulado responde con el XML de ANN al *primer* intento, que es el de MAL, y como tiene la misma forma de RSS se acepta como noticias de MAL (`source: 'MyAnimeList'`). Pasan porque no comprueban `source`; QA debería separar los mocks por URL como en `news.mal.test.js`.
- Nota: `id` conserva el `guid` tal cual, que en el feed real todavía trae `?_location=rss`; es estable y no se muestra.

---

# BACK-33: mantener Render despierto (ping cada 14 min)

Rama `feat/backend` con `origin/main` @ `071d56a`. Sin dependencias ni cambios de esquema.

- ✅ `wrangler.jsonc`: `"triggers": { "crons": ["*/14 * * * *"] }` con comentario.
- ✅ `client/worker/index.js`: `scheduled(controller, env, ctx)` → `ctx.waitUntil(keepAlive(env))`. `keepAlive` pide `<origen de API_ORIGIN>/api/health` con `User-Agent: AnimeStack-keepalive/1.0` y timeout de 60 s; sin `API_ORIGIN` no hace nada; cualquier fallo se traga con un `console.warn` que no incluye la URL ni el mensaje del error. No manda `PROXY_SECRET` ni la cabecera de IP. El `fetch` del proxy no cambia.
- ✅ `/api/health` (`server/src/app.js`): se registra antes de todos los routers; antes solo pasan `clientIp`, CORS, `language`, `express.json` y `cookieParser`. No toca la base y no pasa por ningún limitador, así que el ping no gasta cupos de nadie.
- ✅ `CLAUDE.md`: línea en Deploy.
- 🧪 `client/tests/workerScheduled.test.js` (7 casos): URL correcta dentro de `waitUntil`, User-Agent y timeout, sin secreto ni IP, no lanza si `fetch` falla ni con timeout (y el aviso no lleva datos), sin `API_ORIGIN` no hace nada, `API_ORIGIN` con ruta apunta al origen, y el proxy sigue igual.
- ⚠️ Cuenta de horas: con el ping cada 14 min, Render queda activo ~720 h/mes; caben en las 750 h gratis solo si es el único servicio free de la cuenta. Una caída de Render de más de 60 s solo genera un aviso en los logs del Worker.

---

# BACK-34: catálogo con filtros y orden (ronda 18, C-18)

Rama `feat/backend` con `origin/main` @ `eb610fe`. Sin dependencias ni cambios de esquema.

- ✅ `GET /api/anime/browse` (`routes/anime.js`, antes de `/:malId`, con `optionalAuth` + `openCatalogLimiter`). Validación en `validators/browse.js`: `sort` (popularity por defecto, score, recent, title), `genres` (el mismo `genresParam` que `/search`, ahora en `validators/common.js`), `format` (tv, movie, ova, ona, special), `status` (airing, finished, upcoming), `year` (1960 → año actual + 2) y `page`. Valores vacíos = ausentes; sin distinguir mayúsculas; parámetros desconocidos ignorados; inválidos → 400 con `validation.browse.{sort,format,status,year}` o `validation.search.genres`. i18n es/en con las mismas claves, más `browse.unavailable` (501).
- ✅ `anilist.browse(filters, page)`: una consulta fija con `LIST_ARGS` y los filtros solo en variables; caché de 30 min con clave `browse:<orden>:<géneros ordenados>:<tipo>:<estado>:<año>:<página>`. `sort=recent` sin `status` → `status_not: NOT_YET_RELEASED`; el año → `startDate_like: "<año>%"`.
- ✅ `fixture.browse`: mismas reglas. Se añadieron 5 animes que **solo** salen en browse (y tienen ficha): 9001 Movie 2001, 9002 OVA 2011, 9003 ONA en emisión (año actual), 9004 Special 2009 y 9005 TV próximamente (año que viene). Temporada, top y búsqueda siguen con los tres de siempre.
- ✅ `jikan` y `rapidapi` no tienen `browse` → 501.
- 🧪 `server/tests/browse.test.js` (45 casos): validación (es y en), límites del año, ruta antes de `/:malId`, 501, cada filtro y orden → variables de AniList con `fetch` simulado, consulta fija sin texto del usuario, caché normalizada, fixture (cada tipo y estado, órdenes, filtros, Y de géneros, E2E sin cambios). Suite completa: 895/895.
- ⚠️ Hallazgos con AniList real (comprobado con consultas reales): un `null` en `format`/`status` no se ignora (filtra por «sin valor» → 0 resultados) y en `startDate_like` da 400; por eso `browseVariables` omite las variables que no se usan. Con `sort=recent`, AniList pone primero los que no tienen fecha de inicio: se añade `startDate_greater: 19600000`. Anotado en `PLAN-R18.md`.
