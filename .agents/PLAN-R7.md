# PLAN — Ronda 7: quitar la exportación CSV/JSON

Base: `main` @ `bf71c04` (en producción). Siguen valiendo las reglas, la propiedad de archivos y la definición de terminado de `.agents/PLAN.md` §0. Cada agente hace `git merge --ff-only main` antes de empezar. Sin dependencias nuevas ni cambios de esquema.

## 0. Decisión del usuario (2026-12-04)

Quitar de «Mi lista» los botones «Exportar CSV» / «Exportar JSON» y el selector de estado que los acompaña: «no la veo tan útil». Se elige **quitar todo**: la interfaz, el endpoint `GET /api/me/export`, sus textos es/en y sus pruebas. No debe quedar código sin uso.

**Se queda sin cambios** el enlace público para compartir la lista (`share_links`, `/api/me/share-links`, `/api/public/share/:token`, el panel de compartir de Mi lista y la página `/compartida`).

## 1. Contrato C-1 v4 (sustituye a C-1 v1–v3)

- `GET /api/me/export` deja de existir y se comporta como cualquier ruta desconocida bajo `/api/me`: **404 con sesión** y **401 sin sesión** (enmienda del Lead: `accountRouter` aplica `requireAuth` a todo `/api/me`, y no vale la pena cambiar eso solo por esta ruta).
- Las demás rutas, el esquema y las respuestas no cambian.
- `title_english` (C-4) se sigue guardando y devolviendo en las listas; solo desaparece su uso en la exportación.

## 2. Tareas

| ID | Agente | Qué | Archivos |
|---|---|---|---|
| **BACK-20** | DEV-BACK | Borrar `routes/export.js` y `services/csv.js` (si nadie más lo usa) y quitar el montaje en `app.js`. En `validators/export.js` quitar `exportQuery` y dejar lo de los enlaces (`shareLinkBody`, `SHARE_TOKEN_RE`, `SHARE_ID_RE`); si queda solo eso, se puede renombrar a `validators/shareLinks.js` y actualizar los imports. Quitar `validation.export.*` de los diccionarios es/en. | `server/src/**` |
| **FRONT-16** | DEV-FRONT | Borrar `ExportMenu.jsx` y `lib/csv.js`; quitarlo de `MyListPage.jsx`; quitar `.export-menu` de `styles/export.css` sin tocar los estilos de compartir (renombrar la hoja a `share.css` si queda solo eso). Quitar `downloadFile` de `api/client.js` si ya nadie lo usa. Quitar las claves `export.*` de es/en. La barra de herramientas de Mi lista debe verse bien a 375 y 1280 px sin el menú. | `client/src/**` |
| **QA-22** | REVIEWER-QA | Servidor: borrar `export.test.js` (mover a `shareLinks`/`public` cualquier prueba de enlaces que viva ahí), quitar la fila de `/api/me/export` en `session.test.js` y agregar una prueba de que `GET /api/me/export` da 404. Cliente: borrar `ExportMenu.test.jsx` y `csv.test.js`, ajustar `language.test.jsx` (la prueba de `Accept-Language` en descargas). E2E: en `export-flow.spec.js` quitar los pasos de CSV/JSON y el bloque en-US, conservar el flujo del enlace público (crear → abrir sin sesión → revocar → 404 amigable), y comprobar que Mi lista ya no tiene la región «Exportar mi lista». Revisión QA-13 de las dos ramas. | `server/tests/**`, `client/tests/**`, `e2e/**`, `.agents/reports/qa.md` |

## 3. Orden

```
BACK-20 ───┐
FRONT-16 ──┼─► QA-22 ─► Lead integra, E2E, push (producción) y verifica
```

## 4. Cierre de la ronda 7 (Lead, 2026-12-04)

Integrada en `main` y en producción: feat/backend (`fb08423`, BACK-20), feat/frontend (`6cae28e`, FRONT-16) y feat/qa-tests (`f06be3d`, QA-22). QA-13 dio APROBADO a las dos ramas de código, sin hallazgos de código.

Verificación en `main`: server 474/474, client 114/114, lint (client y server) y build OK, E2E 18/18 (el flujo del enlace público y la ausencia de la exportación; 375 y 1280 px). R7-D1 (docs) corregido al cerrar: `README.md` y `CLAUDE.md` ya no mencionan la descarga CSV/JSON.

Siguiente: `.agents/PLAN-R8.md` (ronda 8: puntuar con 5 estrellas).
