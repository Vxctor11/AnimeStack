# AnimeStack

Catálogo de anime por usuario: listas, noticias, amigos con comparación de gustos y enlace público de la lista (la exportación CSV/JSON se quitó en la ronda 7). El plan completo se aprobó en la Fase 0; el alcance está cerrado: no agregar funciones fuera de él.

## Stack

- **Frontend:** React 19 + Vite + React Router (`client/`). CSS plano (`index.css` + hojas por zona en `src/styles/*.css`, importadas en `App.jsx`). Páginas con carga diferida (`lazy` + `Suspense`).
- **Backend:** Node 24 + Express 5 + mysql2 con SQL a mano, sin ORM (`server/`). Validación con zod v4.
- **Sesión:** JWT (7 días) en cookie httpOnly `animestack_session`, SameSite=Lax. Contraseñas con bcryptjs.
- **Pruebas:** Vitest + Supertest, contra la base `animestack_test` (se vacía antes de cada prueba). Jikan y RSS se simulan.
- **Deploy (en producción desde 2026-12-04):** https://animestack.online (registrado en Namecheap; DNS en Cloudflare desde el 2026-12-08, nameservers `harlee`/`zod.ns.cloudflare.com`) → **Cloudflare Workers con archivos estáticos** (front, plan gratis; `wrangler.jsonc` en la raíz: `client/dist` en modo SPA y solo `/api/*` pasa por el Worker `client/worker/index.js`, que reenvía a Render con la IP del visitante firmada con `PROXY_SECRET`, secret en el Worker y en Render; build y deploy en cada push a `main`), Render (back), TiDB Cloud Starter (gratis, compatible con MySQL; conexión SSL con `DB_SSL_CA` = ISRG Root X1). Copia en `animestack.<cuenta>.workers.dev`. Netlify se dejó (ronda 14) porque cobra 15 créditos por deploy: `netlify.toml` tiene `ignore = "exit 0"`.
  - Cron Trigger del Worker cada 14 min a `/api/health` para que Render no se duerma (BACK-33).
  - DNS de Resend en Cloudflare, siempre en DNS only: TXT `resend._domainkey`, CNAME `send` → `send.forge.rmta.net`, TXT `_dmarc`.
  - Aiven retiró su MySQL gratis (2026-11-06), por eso se usa TiDB. La suite completa pasa contra TiDB (2026-12-04). Render guarda `DB_SSL_CA` con espacios en lugar de saltos de línea: `dbSsl.js` rearma el PEM. El plan free de Render se duerme tras 15 min sin tráfico (la primera petición tarda ~1 min). En TiDB una lectura sin lock dentro de una transacción ve el snapshot del inicio: después de un `FOR UPDATE`, leer también con lock.

## Reglas

- UI y mensajes al usuario en español e inglés (C-5, ronda 5): el front elige el idioma con `localStorage['animestack_lang']` (selector ES/EN en la barra) → `navigator.languages` (`es*` → es) → en, y lo manda en `Accept-Language`; el back traduce con `server/src/i18n` (sin cabecera → es). Todo texto nuevo va en los diccionarios es/en de los dos lados, con las mismas claves. Código, tablas y columnas en inglés.
- Catálogo con proveedores intercambiables (`CATALOG_PROVIDER` en `.env`), todos en `server/src/services/catalog/` y normalizados al mismo modelo (`malId` como id): **`anilist`** (en uso en local y en producción desde la ronda 12: GraphQL gratis y sin clave, 30 consultas/min; descarta lo que no tiene `idMal`; sin noticias por anime → se filtran del RSS de ANN), `rapidapi` (respaldo; myanimelist5, ~250 peticiones/mes) y `jikan` (por defecto en el código; caído desde el 2026-12-02: volver a probar https://api.jikan.moe/v4/anime/1). Toda llamada sale del backend: cola con límite, caché en memoria de 10–30 min, reintento con backoff ante 429/503.
- Cambiar `CATALOG_PROVIDER` en Render **solo después** de desplegar el código que acepta ese valor: con un valor desconocido el back no arranca (le pasó a la ronda 11).
- Noticias generales: RSS de MyAnimeList (`myanimelist.net/rss/news.xml`, sin clave) desde el 2026-12-09, con el de Anime News Network de respaldo (ANN bloquea su RSS con un challenge de Cloudflare: 403); parseado en el backend, caché de 30 min. Las noticias por anime se filtran del mismo feed.
- En la DB solo `mal_id` + datos mínimos (título, imagen, géneros, total de episodios). Nunca copiar el catálogo.
- Validar todo input en el backend. Rutas privadas con `requireAuth`; los cupos por IP usan `req.clientIp` (middleware `clientIp`, C-14); las abiertas a visitantes (ronda 11: temporada, top, ficha, noticias; ronda 12: búsqueda) con `optionalAuth` y un cupo por IP de 60/hora. `/me/*` usa solo `req.user.id`.
- Responsive desde 375 px; siempre estados de carga, error y vacío (`components/Feedback.jsx`).
- Secretos en `.env` (hay `.env.example`). Nunca hardcodear credenciales.
- Bases de prueba por agente: `animestack_test` (Lead/E2E), `animestack_back_test`, `animestack_qa_test` (el nombre debe terminar en `_test`).
- Preguntar antes de: instalar dependencias no listadas, cambiar el esquema, borrar archivos, usar APIs no indicadas.
- Al cerrar cada fase: correr app y pruebas, resumen ✅ / 🧪 / ⚠️, y detenerse.

## Dependencias aprobadas

server: express, mysql2, dotenv, cors, bcryptjs, jsonwebtoken, cookie-parser, zod, fast-xml-parser, express-rate-limit · dev: vitest, supertest
client: react, react-dom, react-router
e2e (proyecto `e2e/`): @playwright/test · client dev: vitest, @testing-library/react, @testing-library/user-event, jsdom (aprobados el 2026-12-03)

## Esquema

`server/sql/schema.sql` (aplicar con `npm run db:migrate` / `db:migrate:test`). Tablas: `users` (avatar MEDIUMBLOB ≤300 KB, ya recortado a 256×256 en el navegador; `lang` es|en y `email_notifications` desde la ronda 13; columnas nuevas se agregan en `scripts/migrate.js` → `ADDED_COLUMNS`), `user_anime` (status `watched|watching|plan_to_watch|dropped`, score 1–10), `friendships` (pending → accepted; rechazar/eliminar = borrar fila; `user_low/user_high` VIRTUAL con UNIQUE para un solo par), `share_links` (token, `status_filter` NULL = todo, `revoked_at`), `password_resets` (solo el sha256 del token, caduca a 30 min, `used_at`; ronda 10).

## Fases

0. Plan ✅
1. Setup, base de datos y autenticación ✅
2. Catálogo y listas personales ✅ (Jikan pendiente de que vuelva el servicio)
3. Noticias ✅ código (feed de ANN + noticias por anime)
4. Perfiles, amigos y comparación de gustos ✅
5. Exportación (CSV, JSON, enlace público) ✅ — CSV/JSON retirados en la ronda 7 (ronda 1 del equipo de agentes; ver `.agents/`)
   - Ronda 2 del equipo ✅ (endurecimiento, revocación de sesiones, rendimiento del front, pruebas del cliente; ver `.agents/PLAN-R2.md` §5)
   - Ronda 3 del equipo ✅ (logout solo del dispositivo actual, CSV con `,` o `;` según el idioma del navegador, boundary de rutas; ver `.agents/PLAN-R3.md` §4)
   - Ronda 4 ✅ títulos en inglés: `user_anime.title_english` (NULL = sin consultar, '' = no tiene), inglés como principal y japonés en gris (`displayTitle`); relleno con `npm run db:backfill-titles` (ver `.agents/PLAN-R4.md`)
   - Ronda 5 ✅ idioma según el dispositivo (español/inglés) con selector ES/EN (ver `.agents/PLAN-R5.md`)
   - Ronda 6 ✅ estado de emisión con colores (`airingStatus`: en emisión / finalizado / próximamente) en el catálogo y la ficha (ver `.agents/PLAN-R6.md`)
   - Ronda 7 ✅ se quitó la exportación CSV/JSON a pedido del usuario; se queda el enlace público (ver `.agents/PLAN-R7.md`)
   - Ronda 8 ✅ puntuación con 5 estrellas con medias (cada media = 1 punto; se sigue guardando 1–10) en Mi lista y la ficha (ver `.agents/PLAN-R8.md`)
   - Ronda 9 ✅ estilo nuevo: claro «Bento» y oscuro «Póster» (portada desenfocada detrás de la ficha), fuentes autoalojadas Bricolage Grotesque + Onest en `client/public/fonts/`, esqueletos de carga (ver `.agents/PLAN-R9.md`)
   - Ronda 10 ✅ recuperar la contraseña por correo (`/recuperar` → enlace `/restablecer#token=…`, C-9) con Resend desde `noreply@animestack.online` (dominio verificado; `RESEND_API_KEY` y `PUBLIC_APP_URL` en Render; sin clave el back no arranca en producción; en local y en el E2E el transporte `log`) (ver `.agents/PLAN-R10.md`)
   - Ronda 11 ✅ ver sin cuenta: Explorar, ficha y Noticias abiertas; para la lista y las estrellas se pide cuenta (tarjeta en la ficha) y se vuelve a la misma página (`state.from`, solo rutas internas: `lib/redirect.js`); `robots.txt` sin `/anime/` ni `/api/` (ver `.agents/PLAN-R11.md`)
   - Ronda 12 ✅ catálogo con AniList (proveedor `anilist`) y búsqueda abierta a visitantes, con sugerencias (ver `.agents/PLAN-R12.md`)
   - Ojo para ver la contraseña en todos los campos de contraseña (`FormField`, 2026-12-07)
   - Ronda 13 ✅ avisos de amistad por correo: solicitud → correo a quien la recibe; aceptada → correo a quien la envió; en el idioma guardado del destinatario (`users.lang`), con interruptor en el perfil (`users.email_notifications`, `PATCH /api/me/account/preferences`) y tope de 1 correo de solicitud por pareja cada 24 h en memoria (ver `.agents/PLAN-R13.md`)
   - Ronda 14 ✅ front de Netlify a Cloudflare Workers (plan gratis) con proxy de `/api` y la IP del visitante firmada (`PROXY_SECRET`), que arregla los cupos por IP que antes no contaban por visitante (ver `.agents/PLAN-R14.md`)
   - Ronda 15 ✅ «Te puede gustar»: recomendaciones personales en la portada (solo con sesión) con las recomendaciones de usuarios de AniList para lo mejor puntuado de tu lista (`GET /api/me/recommendations`; una consulta con alias por lote de 10 semillas; caché 24 h por semilla y 6 h por usuario con la huella de la lista; 501 con proveedores sin el método) (ver `.agents/PLAN-R15.md`)
   - Ronda 16 ✅ filtro por géneros en la búsqueda: fila de chips deslizable bajo la barra, al estilo YouTube («Todos» + 18 géneros; cada toque aplica; hasta 3, lógica Y, lista fija sin Hentai; reemplazó al icono con panel); `/buscar?generos=…` funciona también sin texto; `GET /api/anime/search?genres=` (AniList `genre_in`, por popularidad sin `q`; 501 con jikan/rapidapi). Además: barra en píldora en los dos temas, «Mi lista» con degradado rojo en claro y desplegables con `appearance: base-select` (Safari conserva el nativo) (ver `.agents/PLAN-R16.md`)
   - Ronda 17 ✅ «Dónde verlo» en la ficha: plataformas de streaming desde `externalLinks` de AniList (solo STREAMING, https, sin desactivados, máx. 10; en la misma consulta de la ficha), píldoras que abren en otra pestaña y nota de que la disponibilidad varía por país (ver `.agents/PLAN-R17.md`)
   - Ronda 18 ✅ «Catálogo» como pestaña principal de la portada (Catálogo · De temporada · Top de siempre): `GET /api/anime/browse` con orden (`popularity|score|recent|title`), géneros (como C-16), tipo, estado y año (AniList; lo que no se filtra no va en `variables`: un `null` filtra por «sin valor»; 501 con jikan/rapidapi). El usuario pidió quitar los desplegables de la portada: el Catálogo va por popularidad y solo se filtra con los chips de género (`/?generos=…`, en el sitio); el back sigue aceptando los demás parámetros (ver `.agents/PLAN-R18.md`)
     - Después: «Te puede gustar» pasó de fila encima de las pestañas a la pestaña **«Para ti»** (`/?vista=para-ti`, solo con sesión; sin sesión muestra el Catálogo sin pedir `/api/me/*`), en cuadrícula con «Porque te gustó…». La fila de pestañas lleva la activa a la vista y desvanece los bordes si no caben.
