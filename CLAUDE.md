# AnimeStack

Catálogo de anime por usuario: listas, noticias, amigos con comparación de gustos y exportación (CSV, JSON, enlace público). El plan completo se aprobó en la Fase 0; el alcance está cerrado: no agregar funciones fuera de él.

## Stack

- **Frontend:** React 19 + Vite + React Router (`client/`). CSS plano (`index.css`, `App.css`).
- **Backend:** Node 24 + Express 5 + mysql2 con SQL a mano, sin ORM (`server/`). Validación con zod v4.
- **Sesión:** JWT (7 días) en cookie httpOnly `animestack_session`, SameSite=Lax. Contraseñas con bcryptjs.
- **Pruebas:** Vitest + Supertest, contra la base `animestack_test` (se vacía antes de cada prueba). Jikan y RSS se simulan.
- **Deploy previsto:** Netlify (front, con redirect de `/api/*` al backend: mismo origen), Render (back), Aiven MySQL.

## Reglas

- UI y mensajes al usuario en español; código, tablas y columnas en inglés.
- Toda llamada a Jikan (`/anime?q=`, `/seasons/now`, `/top/anime`, `/anime/{id}/full`, `/anime/{id}/news`) sale del backend: cola ≤3 req/s y 55/min, caché en memoria de 10–30 min, reintento con backoff ante 429/503.
- Noticias generales: RSS de Anime News Network, parseado en el backend, caché de 30 min.
- En la DB solo `mal_id` + datos mínimos (título, imagen, géneros, total de episodios). Nunca copiar el catálogo.
- Validar todo input en el backend. Rutas privadas con `requireAuth`. `/me/*` usa solo `req.user.id`.
- Responsive desde 375 px; siempre estados de carga, error y vacío (`components/Feedback.jsx`).
- Secretos en `.env` (hay `.env.example`). Nunca hardcodear credenciales.
- Preguntar antes de: instalar dependencias no listadas, cambiar el esquema, borrar archivos, usar APIs no indicadas.
- Al cerrar cada fase: correr app y pruebas, resumen ✅ / 🧪 / ⚠️, y detenerse.

## Dependencias aprobadas

server: express, mysql2, dotenv, cors, bcryptjs, jsonwebtoken, cookie-parser, zod, fast-xml-parser, express-rate-limit · dev: vitest, supertest
client: react, react-dom, react-router

## Esquema

`server/sql/schema.sql` (aplicar con `npm run db:migrate` / `db:migrate:test`). Tablas: `users`, `user_anime` (status `watched|watching|plan_to_watch|dropped`, score 1–10), `friendships` (pending → accepted; rechazar/eliminar = borrar fila; `user_low/user_high` VIRTUAL con UNIQUE para un solo par), `share_links` (token, `status_filter` NULL = todo, `revoked_at`).

## Fases

0. Plan ✅
1. Setup, base de datos y autenticación ✅ (pendiente: permisos de `animestack_test` para correr las pruebas)
2. Catálogo (proxy + caché de Jikan) y listas personales
3. Noticias
4. Perfiles, amigos y comparación de gustos
5. Exportación (CSV, JSON, enlace público)
