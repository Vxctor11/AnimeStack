# PLAN — Ronda 13: avisos de amistad por correo

Base: `main` @ `2a6558f` (ronda 12, el ojo de la contraseña y QA-28). Siguen valiendo las reglas, la propiedad de archivos y la definición de terminado de `.agents/PLAN.md` §0 (commits **sin** `Co-Authored-By` ni `Claude-Session`). **Sin dependencias npm nuevas.**

## 0. Decisiones del usuario (2026-12-08)

- Cuando alguien envía una solicitud de amistad, **a quien la recibe le llega un correo**. Cuando la acepta, **le llega un correo a quien la envió**.
- **Cambio de esquema aprobado:** se guarda el idioma de cada usuario (`users.lang`) para escribirle en su idioma, y una preferencia para apagar estos correos (`users.email_notifications`, encendida por defecto) con un interruptor en los ajustes del perfil.
- Se usa el envío de correo que ya existe (`server/src/services/mailer.js`: Resend en producción, transporte `log` en local y E2E). Remitente `noreply@animestack.online`, sin variables nuevas.

## 1. Contrato C-12

### Esquema

| Columna | Definición |
|---|---|
| `users.lang` | `CHAR(2) NOT NULL DEFAULT 'es'` (`es` \| `en`) |
| `users.email_notifications` | `TINYINT(1) NOT NULL DEFAULT 1` |

En `server/sql/schema.sql` y en `scripts/migrate.js` → `ADDED_COLUMNS` (las bases que ya existen se actualizan con `db:migrate`). Los usuarios que ya existen quedan con `es` y avisos encendidos.

### Idioma guardado

- `POST /api/auth/register` guarda `lang = req.lang`. `POST /api/auth/login` lo actualiza a `req.lang` (el front manda en `Accept-Language` el idioma elegido).
- `publicUser` (respuesta de register, login y `GET /api/auth/me`) suma `lang: 'es'|'en'` y `emailNotifications: boolean`.

### `PATCH /api/me/account/preferences` (con sesión)

- Cuerpo (zod, estricto, al menos un campo): `{ "lang"?: "es"|"en", "emailNotifications"?: boolean }`.
- 200 → `{ "user": publicUser }`. 400 con `fields` si el cuerpo no vale. Solo toca `req.user.id`.
- Con el mismo limitador de la cuenta (`accountLimiter`) o uno equivalente.

### Correos

| Cuándo | A quién | Asunto (es / en) | Enlace |
|---|---|---|---|
| `POST /api/friends/requests` crea una solicitud **pendiente** (201) | quien la recibe | «{username} quiere ser tu amigo en AnimeStack» / «{username} wants to be your friend on AnimeStack» | `${PUBLIC_APP_URL}/amigos` |
| `POST /api/friends/requests/:id/accept` (200) | quien la envió | «{username} aceptó tu solicitud de amistad» / «{username} accepted your friend request» | `${PUBLIC_APP_URL}/u/{username}` (perfil del nuevo amigo) |
| `POST /api/friends/requests` cuando ya había una solicitud al revés y se acepta sola (200, `friends`) | quien había enviado la primera | el mismo correo de «aceptó» | igual |

- Cada correo sale **en el idioma del destinatario** (`users.lang`) y **solo si** el destinatario tiene `email_notifications = 1`.
- Se envía **después de confirmar la transacción**, en segundo plano (`runInBackground`). Un fallo del correo **nunca** cambia la respuesta de la API: se registra con el email enmascarado (como `maskEmail`) y sigue.
- HTML y texto plano, con el mismo estilo que el de recuperación (`buildResetEmail`): `username` escapado. Pie con «¿No quieres estos avisos? Desactívalos en tu perfil» y el enlace `${PUBLIC_APP_URL}/u/{destinatario}`.
- **Antispam:** como mucho **un correo de solicitud por pareja (remitente → destinatario) cada 24 h**, en memoria (enviar, cancelar y volver a enviar no repite el correo). El correo de «aceptó» no necesita tope: solo pasa una vez por pareja.
  - **Topes añadidos en BACK-31** (en memoria, ventana deslizante de 24 h): como mucho **10 correos de solicitud por destinatario** y **60 correos de amistad en total** (solicitud + «aceptó»; el de recuperación de contraseña no cuenta). Pasarse de un tope solo omite el correo (se anota sin datos personales); la API responde igual. Un intento a un destinatario con avisos apagados no gasta ningún tope. Constantes: `FRIEND_REQUEST_MAIL_PER_RECIPIENT`, `FRIEND_MAIL_GLOBAL`, `FRIEND_REQUEST_MAIL_WINDOW_MS` (`friendMail.js`); `resetFriendMailThrottle()` limpia todos los contadores.
- Textos nuevos en `server/src/i18n/es.js` y `en.js` (`mail.friendRequest.*`, `mail.friendAccepted.*`, `mail.footer.*`) con las mismas claves.
- Transporte `log`: una línea por correo con un prefijo fijo para el E2E, `[mail:log] <tipo> <to> <link>`, con tipo `friend-request` o `friend-accepted`. La línea de `reset-link` no cambia.

### Front

- **Selector ES/EN:** con sesión abierta, al cambiar de idioma también manda `PATCH /api/me/account/preferences { lang }`. Si falla, el cambio en la pantalla se queda igual y no se muestra error (se vuelve a guardar en el próximo login).
- **Ajustes del perfil** (`ProfileSettings`, en tu propio perfil `/u/:username`): un interruptor accesible (checkbox con etiqueta) «Avisarme por correo cuando me envíen o acepten una solicitud de amistad» / «Email me when someone sends or accepts a friend request», con el valor de `user.emailNotifications`. Guarda al cambiar y muestra estados de guardando, guardado y error (si falla, vuelve al valor anterior). Funciona desde 375 px y en los temas claro y oscuro.
- `AuthContext` toma `lang` y `emailNotifications` del usuario. Textos nuevos en `client/src/i18n/es.js` y `en.js`.

### Aclaraciones del Lead (huecos que vio QA, 2026-12-08)

1. El mensaje del mailer lleva `kind: 'friend-request' | 'friend-accepted'` y el transporte `log` lo imprime: `[mail:log] <kind> <to> <link>`. El de recuperación sigue imprimiendo `reset-link`.
2. En el cruce (la segunda solicitud acepta sola) sale **solo** el correo de «aceptó», a quien envió la primera. No sale ningún correo de solicitud.
3. El antispam en memoria se exporta con una función para reiniciarlo en las pruebas: `resetFriendMailThrottle()`.
4. Los envíos de amistad usan `runInBackground`, así que `whenIdle()` también los espera en las pruebas.
5. El envío va **fuera** del callback de `withTransaction`, después de que se confirme. Si la transacción se reintenta, no sale duplicado.
6. Si el destinatario tiene los avisos apagados, ese intento **no** consume el tope de 24 h.
7. `PATCH /api/me/account/preferences` usa `accountLimiter`. El 429 se prueba con `enableRateLimits`, como en `passwordLimits.test.js`.
8. `login` actualiza `lang` con el idioma del dispositivo con el que se entra, que es lo que el usuario eligió ahí (selector → navegador). Gana el último dispositivo usado: aceptado.

## 2. Tareas

| ID | Agente | Qué | Archivos |
|---|---|---|---|
| **BACK-24** | DEV-BACK | Esquema + migración, `lang` en register y login, `publicUser`, `PATCH /api/me/account/preferences`, correos de solicitud y de aceptación con antispam, i18n es/en, línea del transporte `log`. | `server/src/**`, `server/sql/schema.sql`, `server/scripts/migrate.js` |
| **FRONT-24** | DEV-FRONT | Selector de idioma que guarda en el servidor con sesión; interruptor de avisos en los ajustes del perfil; i18n es/en. | `client/src/**` |
| **QA-29** | QA | Pruebas del servidor (correos con `setMailer` falso: a quién, idioma, preferencia apagada, antispam 24 h, cruce que se acepta solo, fallo del correo que no rompe la API, `PATCH` con validación y sin tocar a otro usuario); del cliente (interruptor y selector); y E2E (dos usuarios: solicitud → línea `friend-request` en el log → aceptar → línea `friend-accepted`; con avisos apagados no sale nada). | `server/tests/**`, `client/tests/**`, `e2e/**`, `.agents/reports/qa.md` |
| **LEAD** | Lead | Integrar, `db:migrate` en las bases de prueba, aplicar la migración en TiDB **antes** de desplegar el back, desplegar y comprobar en producción. Cerrar `CLAUDE.md`. | `.agents/**`, `CLAUDE.md` |

Orden: BACK-24 y FRONT-24 en paralelo (el contrato de arriba manda). QA-29 empieza con las pruebas del servidor en cuanto BACK-24 esté en su rama, y sigue con el cliente y el E2E cuando estén las dos.

## 3. Terminado

- `server: npm test`, `client: npm run lint && npm run build && npx vitest run` y `e2e: npx playwright test` en verde.
- Cada agente deja su reporte (✅ / 🧪 / ⚠️) en `.agents/reports/<agente>.md` y el hash del commit en su rama. Nadie hace merge ni push a `main`.

## 4. Cierre (2026-12-08)

- Integrado en `main`: BACK-24 `d9d1963`, FRONT-24 `738bc43` + `561ef34`, QA-29 `ba68fac` (merge final `0ea8f39`).
- Pruebas en `main`: servidor 676/676, cliente 285/285, lint y build bien, E2E 86/86. QA no encontró errores de la app.
- Producción (push `0ea8f39`): el build de Render aplicó la migración en TiDB y el back nuevo arrancó. Con dos usuarios `delivered+…@resend.dev`: registro en es y en (`lang` guardado), solicitud → 201, aceptar → 200, `PATCH /api/me/account/preferences` → 200 y `{lang:"xx"}` → 400. El front publicado ya trae el interruptor.
- Pendiente: confirmar en el panel de Resend que salieron los dos correos y borrar los usuarios de prueba (`qa_r13_a*`, `qa_r13_b*`) en TiDB.
