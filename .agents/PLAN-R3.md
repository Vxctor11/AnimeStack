# PLAN — Ronda 3

Base: `master` @ `fa04f0c` (ronda 2 integrada y cerrada en `.agents/PLAN-R2.md` §5). Siguen valiendo las reglas, la tabla de propiedad de archivos y la definición de terminado de `.agents/PLAN.md` §0. Cada agente: `git merge --ff-only master` antes de empezar.

## 0. Decisiones del usuario (2026-12-03)

- **Logout (R2-B3):** «que sea solo en el dispositivo actual. No en todos.» Cerrar sesión borra la cookie de ese navegador y nada más. El cambio de nombre de usuario sigue cerrando las otras sesiones (BACK-09, sin cambios).
- **CSV (R2-F4):** «usa la mejor opción para ambos lenguajes». Excel toma el separador de lista de la configuración regional: con decimal `.` (inglés, es-MX) usa `,`, y con decimal `,` (es-ES, es-AR, etc.) usa `;`. El front detecta el decimal del navegador y pide el separador que corresponde. Google Sheets abre bien los dos.
- Credenciales: quedan como están (LEAD-06 cerrado).

## 1. Contrato C-1 v2 (sustituye la línea «Cuerpo» de C-1 en `PLAN.md`)

`GET /api/me/export?format=csv|json&status=<…>&sep=comma|semicolon`

- `sep` es opcional; si falta, vale `comma` (compatible con v1). Solo aplica a `format=csv`: con `json` se acepta y se ignora. Un valor distinto de esos dos → 400 con mensaje en español.
- Cuerpo CSV: BOM UTF-8, separador `,` o `;` según `sep`, fin de línea `\r\n`, escapado RFC 4180 **con el separador elegido** (un título con `;` va entre comillas cuando `sep=semicolon`). Columnas, nombre de archivo y cabeceras HTTP, sin cambios.

## 2. Tareas

### DEV-BACK (rama `feat/backend`)

| ID | Descripción | Archivos | Terminado cuando |
|---|---|---|---|
| **BACK-10** (R2-B3) | `POST /api/auth/logout` solo borra la cookie (204) y ya no sube `token_version`. Corregir el comentario. El rename sigue revocando las demás sesiones. | `server/src/routes/auth.js` | Tras el logout en A, la sesión B del mismo usuario sigue respondiendo 200 en `/api/auth/me`. |
| **BACK-11** (R2-F4) | Implementar C-1 v2: `sep` en `exportQuery` y un separador configurable en `toCsv` (también en el escapado). | `server/src/validators/export.js`, `server/src/services/csv.js`, `server/src/routes/export.js` | Cumple C-1 v2 al pie de la letra. |
| **BACK-12** (R2-B1, R2-B2) | Comentario desactualizado en `public.js:35`; espacio que falta en el mensaje de `news.js:13`. | `server/src/routes/public.js`, `server/src/services/news.js`, comentarios de `server/src/middleware/requireAuth.js` y `server/sql/schema.sql` (sin DDL) | Diff mínimo. |

> Las pruebas de logout actuales (`server/tests/session.test.js`, `auth.test.js`) esperan que se cierren todos los dispositivos, así que **van a fallar con BACK-10**. Eso es lo esperado: las actualiza QA-11. No las toques; avísale a QA cuando BACK-10 esté en tu rama.

### DEV-FRONT (rama `feat/frontend`)

| ID | Descripción | Archivos | Terminado cuando |
|---|---|---|---|
| **FRONT-10** (R2-F4) | Función pura `csvSeparator(locale = navigator.language)`: devuelve `'semicolon'` si el decimal de `Intl.NumberFormat(locale)` es `,`, y `'comma'` en otro caso (también si `Intl` falla). `ExportMenu` agrega `sep=semicolon` solo cuando aplica; con `comma` no manda nada. | `client/src/lib/csv.js` (nuevo), `client/src/components/ExportMenu.jsx` | Con `es-ES` el CSV abre en columnas en un Excel en español; con `en-US`/`es-MX`, igual que antes. |
| **FRONT-11** (R2-F1) | Un error boundary dentro de `<main>` que envuelva el `Suspense`, se reinicie al cambiar de ruta y no tape la NavBar. Mensaje en español con «Reintentar» (recarga la página: así se recupera un chunk de un deploy nuevo). | `client/src/App.jsx`, `client/src/components/ErrorBoundary.jsx` si hace falta una prop `resetKey` | Con la red cortada, navegar a una página no visitada muestra el error con la NavBar visible; al volver la red, otra ruta carga. |

### REVIEWER-QA (rama `feat/qa-tests`)

| ID | Descripción | Archivos | Terminado cuando |
|---|---|---|---|
| **QA-11** | Actualizar las pruebas de logout a la nueva regla: logout en A → A da 401 sin cookie, B sigue con 200; el rename sigue revocando B. Pruebas de C-1 v2: `sep` por defecto, `semicolon` (separador y escapado de un título con `;` y con `,`), valor inválido → 400, `json` ignora `sep`. | `server/tests/**` | En verde contra `feat/backend` integrada. |
| **QA-12** | Pruebas de cliente: `csvSeparator` (`es-ES`→semicolon, `en-US`/`es-MX`→comma, locale inválido→comma), `ExportMenu` arma la URL con y sin `sep`, y el boundary de FRONT-11 muestra el error sin tapar la NavBar. | `client/tests/**` | `cd client && npm test` en verde. |
| **QA-13** | Revisión QA-09 de `feat/backend` y de `feat/frontend` (veredicto en `.agents/reports/qa.md`). | `.agents/reports/qa.md` | APROBADO o lista de cambios. |

El E2E lo corre el Lead al integrar (`animestack_test`, puertos 3100/5180): nadie más lo usa.

## 3. Orden

```
(todos) git merge --ff-only master
BACK-10 ─► BACK-11 ─► BACK-12 ─► aviso a QA
FRONT-10 ─► FRONT-11 ─► aviso al Lead
QA-11 tras BACK-10/11 (merge de feat/backend en un worktree temporal, sin push)
QA-12 tras FRONT-10/11
QA-13 ─► Lead integra (backend + QA, luego front + QA), E2E, resumen al usuario
```

## 4. Cierre de la ronda 3 (Lead, 2026-12-03)

Integrada en `master`: feat/backend (`b9a4ab3`, BACK-10 a 12), feat/frontend (`9baca6d`, FRONT-10 y 11), feat/qa-tests (`da391bc`, QA-11 a 13) y QA-14 (`5822e33`, por fast-forward). QA-13 dio APROBADO a las dos ramas de código.

Verificación en `master` @ `e954f29`: server 331/331, client 55/55, lint (client y server) y build OK, E2E 6/6 (lista, exportación es-ES con `;` y exportación en-US con `,`; a 375 y 1280 px).

QA-14 se agregó al integrar: el E2E fija `locale: 'es-ES'` y su aserción esperaba `,`. No era un bug: así funciona FRONT-10.

Abiertos (aceptados, sin tarea):

| ID | Sev. | Qué |
|---|---|---|
| R3-F1 | BAJO | El separador sale del idioma del navegador; Excel usa la región de Windows. Si no coinciden, el CSV puede abrirse en una sola columna. |
| R3-F2 | INFO | El boundary se reinicia por `pathname`; un cambio solo de query no lo limpia. |
| R3-B1 | INFO | Tras el logout, una copia del token sigue valiendo hasta que caduque (7 días) o hasta un rename. Es la consecuencia de §0. |

Siguiente: `.agents/PLAN-R4.md` (ronda 4: títulos en inglés).
