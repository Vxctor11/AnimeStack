# PLAN — Ronda 10: recuperar la contraseña por correo

Base: `main` @ `126a633` (en producción). Siguen valiendo las reglas, la propiedad de archivos y la definición de terminado de `.agents/PLAN.md` §0. Cada agente hace `git merge --ff-only main` antes de empezar. **Sin dependencias npm nuevas.**

## 0. Decisiones del usuario (2026-12-07)

- Agregar «¿Olvidaste tu contraseña?» (amplía el alcance cerrado; lo pide el usuario).
- Correo con **Resend** (API HTTPS, sin SDK: `fetch` a `https://api.resend.com/emails`). Remitente `AnimeStack <noreply@animestack.online>`; el dominio lo verifica el usuario en Resend (registros DNS).
- **Cambio de esquema aprobado:** tabla `password_resets`.
- La clave `RESEND_API_KEY` la pega el usuario en Render. Nadie la pide por chat ni la escribe en archivos del repo.

## 1. Contrato C-9

### Esquema

```sql
CREATE TABLE IF NOT EXISTS password_resets (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  token_hash CHAR(64) NOT NULL,          -- SHA-256 hex del token; el token nunca se guarda
  expires_at DATETIME NOT NULL,          -- creado + 30 min (UTC)
  used_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_password_resets_token (token_hash),
  KEY ix_password_resets_user (user_id, created_at),
  CONSTRAINT fk_password_resets_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
```

En `schema.sql` (idempotente; el build de Render corre `db:migrate`). Compatible con MySQL 8 y TiDB. Ajustar el tipo de `user_id` al de `users.id`.

### API

- **`POST /api/auth/forgot-password`** `{ email }` → **siempre 204** si el email es válido, exista o no la cuenta (no revela qué correos están registrados). Con límite propio por IP **y** por email (p. ej. 3 por email cada 15 min, 10 por IP cada 15 min) → 429 traducido. Si la cuenta existe:
  - token = 32 bytes aleatorios en base64url; se guarda solo `sha256(token)`; caduca a los 30 min;
  - los tokens anteriores sin usar de ese usuario se invalidan;
  - un fallo del envío no cambia la respuesta (se registra en el log sin el token ni el email completo);
  - el tiempo de respuesta no debe delatar si la cuenta existe (envío sin esperar dentro de la respuesta, o igualar la latencia).
- **`POST /api/auth/reset-password`** `{ token, password }` → valida el token (hash, no caducado, no usado) en una transacción con `FOR UPDATE` (regla de TiDB: después de `FOR UPDATE`, leer con lock). Si vale: nueva contraseña con las mismas reglas que el registro (bcrypt), marca el token usado, invalida los demás tokens del usuario y **sube `token_version`** (cierra todas las sesiones). Responde 204. Token inválido/caducado/usado → 400 con un único mensaje traducido («El enlace no es válido o ya caducó»). Límite por IP.
- No inicia sesión automáticamente: el usuario va al login con su contraseña nueva.

### Correo

- Enlace: `${PUBLIC_APP_URL}/restablecer#token=<token>` — el token va en el **fragmento** (`#`): no viaja al servidor de Netlify, ni a logs, ni en el `Referer`.
- Idioma según `Accept-Language` de la petición (C-5), textos en los diccionarios es/en del servidor. Asunto + HTML sencillo + versión texto. Dice para qué es, que caduca en 30 min y que si no lo pidió puede ignorarlo.
- `server/src/services/mailer.js` con dos transportes: `resend` (si hay `RESEND_API_KEY`) y `log` (sin clave y `NODE_ENV !== 'production'`: escribe el enlace en la consola, para desarrollo y E2E). En producción sin clave el servidor **no arranca** (mensaje claro), igual que con `fixture`. En pruebas se inyecta un transporte falso.
- Variables nuevas en `.env.example` y `render.yaml` (`sync: false` para la clave): `RESEND_API_KEY`, `MAIL_FROM` (por defecto `AnimeStack <noreply@animestack.online>`), `PUBLIC_APP_URL` (local `http://localhost:5174`; producción `https://animestack.online`, o la de Netlify mientras el dominio no esté listo).

### Front

- Enlace «¿Olvidaste tu contraseña?» / «Forgot your password?» en el login.
- **`/recuperar`**: un campo email → al enviar, siempre el mismo mensaje: «Si hay una cuenta con ese correo, te enviamos un enlace. Revisa también el spam.» Estados de carga y error (429, red).
- **`/restablecer`**: lee el token del fragmento y lo quita de la URL con `history.replaceState`; contraseña nueva + repetirla (mismas reglas y mensajes que el registro); al terminar, mensaje de éxito con botón «Iniciar sesión». Sin token o con 400 → mensaje claro + enlace para pedir otro correo.
- Rutas públicas. Textos es/en, estilo de la ronda 9, responsive desde 375 px, foco y lector de pantalla bien.

## 2. Tareas

| ID | Agente | Qué | Archivos |
|---|---|---|---|
| **BACK-21** | DEV-BACK | Esquema, `mailer.js` (resend/log), rutas `forgot-password` y `reset-password`, límites, i18n es/en (mensajes y correo), configuración y arranque en producción, `.env.example`, `render.yaml`. | `server/sql/schema.sql`, `server/src/**`, `server/.env.example`, `render.yaml` |
| **FRONT-21** | DEV-FRONT | Enlace en el login y páginas `/recuperar` y `/restablecer` según C-9. | `client/src/**` |
| **QA-25** | REVIEWER-QA | Servidor: 204 igual exista o no el email (sin envío si no existe), límites por email e IP, solo se guarda el hash, caducidad a 30 min, un solo uso, el token nuevo invalida los anteriores, `token_version` sube y la sesión vieja da 401, reglas de contraseña del registro, idioma del correo, el log no contiene el token, producción sin clave no arranca, concurrencia (dos resets con el mismo token → solo uno 204). Cliente: formularios, mensajes es/en, token leído del fragmento y borrado de la URL. E2E: olvidé → leer el enlace del transporte `log`/falso → restablecer → login con la nueva → la vieja falla. Revisión QA-13 de las dos ramas. | `server/tests/**`, `client/tests/**`, `e2e/**`, `.agents/reports/qa.md` |

## 3. Orden

```
BACK-21 ──┐
FRONT-21 ─┼─► QA-25 ─► Lead integra, E2E y push; el usuario verifica el dominio en Resend y pone RESEND_API_KEY / MAIL_FROM / PUBLIC_APP_URL en Render; el Lead prueba un correo real
```

## 4. Cierre (2026-12-07)

- Integrado en `main` con `--no-ff`: `feat/backend` @ c7fb344 (BACK-21), `feat/frontend` @ 96f337f (FRONT-21), `feat/qa-tests` @ 39b3dac (QA-25). Veredicto QA-13: los dos aprobados, sin hallazgos que bloqueen.
- Pruebas en `main`: servidor 531/531, cliente 207/207, oxlint 0 en los dos, build bien, E2E 66/66. Antes, `db:migrate:test` en `animestack_test` y `animestack_back_test` (tabla `password_resets`).
- Producción (push 92319b8): el build de Render aplicó la migración en TiDB; el back arrancó con `RESEND_API_KEY` (sin ella no arranca). Front servido en https://animestack.online con el mismo bundle que el build local. `forgot-password` → 204 en ~0,5 s; `reset-password` con un token falso → 400 «El enlace no es válido o ya caducó». Usuario de prueba con `delivered@resend.dev` → 204 y envío por Resend; usuario borrado después.
- Dominio: `animestack.online` en Namecheap, verificado en Resend (DKIM, SPF con dos CNAME, DMARC `p=none`); A `@` → Netlify y `www` → 301 al dominio.
- Notas informativas que quedan fuera de C-9: el registro revela si un email ya tiene cuenta; un error de MySQL en segundo plano podría anotar el hash del token (nunca el token).

Siguiente: `.agents/PLAN-R11.md` (ver sin cuenta).
