# PLAN — Ronda 11: ver sin cuenta (modo visitante)

Base: `main` @ `bc8c8f5` (en producción). Siguen valiendo las reglas, la propiedad de archivos y la definición de terminado de `.agents/PLAN.md` §0. Cada agente hace `git merge --ff-only main` antes de empezar. **Sin dependencias npm nuevas. Sin cambios de esquema.**

## 0. Decisiones del usuario (2026-12-07)

- Cualquiera que entre puede **ver** el contenido; para **crear una lista o puntuar** hace falta cuenta (amplía el alcance cerrado; lo pide el usuario).
- Abiertas sin cuenta: **Explorar** (`/`: temporada y top), **ficha** (`/anime/:malId`, con sus noticias) y **Noticias** (`/noticias`).
- Siguen pidiendo cuenta: **Buscar** (`/buscar`; protege la cuota de RapidAPI, ~250 consultas/mes, con Jikan aún caído), Mi lista, Amigos, Comparar y perfiles `/u/:username`. El enlace público de lista (`/compartida/:token`) no cambia.

## 1. Contrato C-10

### Servidor

- Middleware nuevo `optionalAuth` (`server/src/middleware/`): si la cookie de sesión es válida (firma, caducidad **y** `token_version` como en `requireAuth`) pone `req.user`; si falta, es inválida, caducada o revocada, sigue **como visitante** (sin 401, sin tocar la cookie).
- Rutas abiertas con `optionalAuth`:
  - `GET /api/anime/season`, `GET /api/anime/top`, `GET /api/anime/:malId`, `GET /api/anime/:malId/news`
  - `GET /api/news`
- `GET /api/anime/search` sigue con `requireAuth` (sin sesión → 401). Ojo con el orden: `/search` debe seguir resolviéndose antes que `/:malId`.
- Todo lo demás sigue igual (`/api/me/*`, `/api/users/*`, `/api/friends/*` → 401 sin sesión).
- Límites:
  - Con sesión: `catalogLimiter` como hoy (60/min por usuario).
  - Visitante: limitador nuevo **por IP** para las rutas abiertas del catálogo y noticias: **60 por hora**, con el mensaje `limit.catalog` (es/en ya existe). Clave distinta de la de usuarios (`ip:<ip>`). **Un solo cupo** compartido por el catálogo y las noticias. Solo se aplica sin `req.user`: un usuario con sesión desde una IP agotada sigue entrando. `trust proxy` ya está en producción.
- Las respuestas son las mismas con o sin sesión (ningún dato del usuario en estas rutas).

### Cliente

- Rutas `/`, `/anime/:malId` y `/noticias` salen de `ProtectedRoute` a un grupo público que **espera a la sesión** (`SessionGate`) antes de pintar, para saber si hay usuario.
- `/buscar` sigue protegida: sin sesión → `/login` con `state.from` = la búsqueda (`/buscar?q=…`).
- **Barra de navegación del visitante:** Explorar y Noticias; botones «Iniciar sesión» y «Crear cuenta» (en lugar de Mi lista, Amigos y el menú del avatar). El selector ES/EN y el tema siguen. El buscador se ve, pero **a un visitante no le pide sugerencias** a `/api/anime/search` (gastaría cuota y daría 401); al enviar, va a `/login` con `from` = `/buscar?q=…`.
- **Ficha para el visitante:** el bloque «Mi lista» (estado, episodios, estrellas) se cambia por una tarjeta: «Crea una cuenta para guardar este anime en tu lista y puntuarlo» con «Crear cuenta» (`/registro`) e «Iniciar sesión» (`/login`), los dos con `state.from` = la ficha. **Ninguna** petición a `/api/me/*` sin sesión.
- Cualquier otra acción de lista en Explorar (si existe) se comporta igual: lleva a crear cuenta, nunca un 401 a la vista.
- **Volver a donde estaba:** login **y registro** respetan `state.from` (el registro hoy no lo hace). `from` solo se acepta si es una ruta interna (empieza por `/` y no por `//`); si no, `/`. El enlace entre login ↔ registro conserva `from`.
- En `/login` y `/registro`, si llegan con `from`, un aviso corto: «Inicia sesión o crea una cuenta para continuar».
- **Cerrar sesión** estando en una página abierta: se queda en ella como visitante (en una privada, al login como hoy).
- Si una petición de `/api/me/*` da 401 (sesión caducada) en una página abierta, la página sigue como visitante.
- `client/public/robots.txt`: `Disallow: /api/` y `Disallow: /anime/` (para que los buscadores no recorran fichas y gasten la cuota); Explorar y Noticias permitidas.
- Textos nuevos en es y en con las mismas claves. Estilo de la ronda 9; bien a 320/375/1280 en claro y oscuro.

## 2. Tareas

| ID | Agente | Qué | Archivos |
|---|---|---|---|
| **BACK-22** | DEV-BACK | `optionalAuth`, rutas abiertas, limitador por IP para visitantes, `/search` con sesión. | `server/src/**` |
| **FRONT-22** | DEV-FRONT | Rutas públicas, barra del visitante, tarjeta «Crea una cuenta» en la ficha, `from` en login y registro (solo rutas internas), aviso, cierre de sesión en página abierta, 401 → visitante, `robots.txt`. | `client/src/**`, `client/public/robots.txt` |
| **QA-26** | REVIEWER-QA | Servidor: visitante → 200 en season/top/ficha/noticias de la ficha/noticias; 401 en search, `/me/*`, users y friends; cookie inválida, caducada o revocada en una ruta abierta → 200 como visitante (y 401 en las privadas); límite por IP del visitante (429 con mensaje es/en) sin afectar al cupo por usuario; las respuestas no cambian con sesión. Cliente: barra del visitante, tarjeta en la ficha sin peticiones a `/me/*`, `from` interno y rechazo de `//evil.com` y URLs absolutas, aviso, textos es/en. E2E: visitante entra a `/`, abre una ficha, pulsa «Crear cuenta», se registra y vuelve a la misma ficha y puede puntuar; visitante en `/buscar` → login → vuelve a la búsqueda; cerrar sesión en una ficha la deja como visitante; regresiones de la suite. Revisión QA-13 de las dos ramas. | `server/tests/**`, `client/tests/**`, `e2e/**`, `.agents/reports/qa.md` |

## 3. Orden

```
BACK-22 ──┐
FRONT-22 ─┼─► QA-26 ─► Lead integra, pruebas completas, push y comprobación en producción
```

## 4. Cierre (2026-12-07)

- Integrado en `main` con `--no-ff` en los commits exactos (sin la ronda 12): `feat/backend` @ 6e04a67 (BACK-22), `fix/r11-q1` @ 04bcc66 (FRONT-22 + R11-Q1), `feat/qa-tests` @ db34c6e (QA-26). Veredicto QA-13: los dos aprobados.
- R11-Q1 (QA): tras restablecer la contraseña con la sesión abierta en ese navegador, «Iniciar sesión» llevaba a «/» (ya abierta) con la barra de una sesión revocada. Corregido: `ResetPasswordPage` llama a `checkSession()` tras el 204.
- Decisión: `GET /api/auth/me` sin sesión sigue dando 401 (comprobación de sesión al arrancar; sin cambio de contrato).
- Pruebas en `main`: servidor 561/561, cliente 258/258, oxlint 0, build bien, E2E 76/76.
- INFO: un `/api/anime/*` desconocido de un visitante gasta cupo antes del 404.

Siguiente: `.agents/PLAN-R12.md` (AniList y búsqueda abierta).
