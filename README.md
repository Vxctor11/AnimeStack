# AnimeStack

Catálogo de anime por usuario: listas (Visto / Viendo / Quiero ver / Abandonado), noticias, amigos con comparación de gustos y exportación de listas.

- **Frontend:** React 19 + Vite + React Router (`client/`)
- **Backend:** Node 24 + Express 5 + MySQL 8 (`server/`)
- **Pruebas:** Vitest + Supertest (`server/tests/`)

## Requisitos

- Node.js 20 o superior (probado con 24)
- MySQL 8

## 1. Base de datos

Con un usuario administrador de MySQL (por ejemplo `root`), crea el usuario de la app y sus dos bases:

```sql
CREATE USER IF NOT EXISTS 'animestack'@'localhost' IDENTIFIED BY 'tu_contraseña';
CREATE DATABASE IF NOT EXISTS animestack      CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
CREATE DATABASE IF NOT EXISTS animestack_test CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
GRANT ALL PRIVILEGES ON animestack.*      TO 'animestack'@'localhost';
GRANT ALL PRIVILEGES ON animestack_test.* TO 'animestack'@'localhost';
```

`animestack_test` la usan solo las pruebas, y **se vacía en cada corrida**.

## 2. Backend

```bash
cd server
npm install
cp .env.example .env        # y rellena DB_PASSWORD y JWT_SECRET
npm run db:migrate          # crea las tablas en animestack
npm run db:migrate:test     # crea las tablas en animestack_test
npm run dev                 # http://localhost:3000
```

Para generar `JWT_SECRET`:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

## 3. Frontend

```bash
cd client
npm install
npm run dev                 # http://localhost:5174
```

Vite reenvía `/api/*` al backend (`localhost:3000`), así que el navegador ve un solo origen y la cookie de sesión funciona sin CORS. El puerto está fijado en 5174 (`strictPort`): si está ocupado, Vite falla en vez de cambiar de puerto.

## Fuente del catálogo de anime

En `server/.env`, `CATALOG_PROVIDER` elige de dónde salen los datos:

| Valor | Fuente | Notas |
|---|---|---|
| `jikan` (por defecto) | [Jikan v4](https://api.jikan.moe/v4) | Gratis, sin key. Algunas redes móviles no llegan a su servidor. |
| `rapidapi` | MyAnimeList (`myanimelist5`) en RapidAPI | Necesita `RAPIDAPI_KEY`. El plan gratis da ~250 peticiones al mes. |
| `fixture` | Datos locales (3 animes) | Sin red; para el E2E y para desarrollar sin gastar cuota. **No arranca con `NODE_ENV=production`.** |

Las noticias generales salen siempre del RSS de Anime News Network. Las noticias de cada anime salen de Jikan, o del RSS de ANN filtrado por título si se usa RapidAPI.

## Pruebas

```bash
cd server
npm test
```

Necesitan MySQL encendido y `animestack_test` migrada (paso 2). Cada prueba vacía esa base: no corras dos suites a la vez contra la misma base.

### E2E (Playwright)

```bash
cd e2e
npm install
npx playwright install chromium   # una sola vez
npx playwright test               # flujo principal de listas a 375 y 1280 px
```

Playwright levanta su propio backend (puerto 3100, `CATALOG_PROVIDER=fixture`, base `animestack_test`) y frontend (puerto 5180). Detalles en `e2e/README.md`.

## Scripts útiles

| Carpeta | Script | Qué hace |
|---|---|---|
| server | `npm run dev` | Backend con recarga automática |
| server | `npm run db:migrate` | Aplica `sql/schema.sql` (idempotente) |
| server | `npm test` | Pruebas |
| client | `npm run dev` | Frontend en modo desarrollo |
| client | `npm run build` | Build de producción en `client/dist` |
| client | `npm run lint` | Lint con oxlint |

## Sesión

El login devuelve un JWT (7 días) en una cookie `httpOnly`, `SameSite=Lax` (y `Secure` en producción). El logout borra la cookie.

## Exportación

Desde **Mi lista**: descarga en CSV o JSON (toda la lista o la pestaña actual) y enlaces públicos de solo lectura (`/compartida/<token>`) que se pueden revocar.
