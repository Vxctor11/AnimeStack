# PLAN — Ronda 14: el front pasa de Netlify a Cloudflare Pages

Base: `main` @ `4dcd031`. Siguen valiendo las reglas y la definición de terminado de `.agents/PLAN.md` §0 (commits **sin** `Co-Authored-By` ni `Claude-Session`). **Sin dependencias npm nuevas** (nada de `wrangler`: el proyecto se conecta desde el panel de Cloudflare). **Sin cambios de esquema.** El back sigue en Render y la base en TiDB.

## 0. Decisiones del usuario (2026-12-08)

- Netlify pasó a precios por créditos: 300 al mes en el plan gratis, 15 por deploy a producción y el tráfico del mismo saldo. Si se acaban, pausa la web hasta el 4 de enero. Quedaban 136.
- El front se va a **Cloudflare Pages, plan gratis**: archivos estáticos sin límite, 500 builds al mes, Functions con 100.000 peticiones al día (solo cuentan las de `/api`).

## 1. Contrato C-13: proxy de `/api` en Cloudflare

Requisito: el navegador sigue viendo **un solo origen** (`https://animestack.online`). La cookie de sesión es `SameSite=Lax` y, con dominios distintos, Safari la bloquea.

### `client/functions/api/[[path]].js` (Pages Functions; la raíz del proyecto en Cloudflare es `client/`)

- `onRequest({ request, env })` reenvía **solo** a `API_ORIGIN = env.API_ORIGIN || 'https://animestack-api.onrender.com'`, con el mismo `pathname` (empieza por `/api/`) y `search`. Nunca a otro host: no es un proxy abierto.
- Mismo método. El cuerpo se reenvía tal cual (salvo en GET y HEAD). `redirect: 'manual'`.
- **Cabeceras de la petición:**
  - Se copian todas menos `host` y las hop-by-hop (`connection`, `keep-alive`, `transfer-encoding`, `upgrade`, `te`, `trailer`, `proxy-*`).
  - `X-Forwarded-For` se **reemplaza** (no se añade) por `CF-Connecting-IP`: así no se puede falsear desde el navegador.
  - `X-Forwarded-Proto: https`.
- **Respuesta:** status y cabeceras tal cual, incluidas **varias `Set-Cookie`**. No se cachea nada de `/api`.
- **Errores:** si `fetch` falla (Render caído), 502 con JSON `{ "error": "..." }` en el idioma de `Accept-Language` (es por defecto), con el mismo texto que `catalog.unavailable` o uno nuevo equivalente. Sin trazas.
- **IP para los límites:** hoy, con `TRUST_PROXY=2`, Express toma bien la IP del cliente a través de Netlify → Render. Con la función, la cadena es cliente → función (pone el XFF) → balanceador de Render. DEV-BACK confirma que `TRUST_PROXY=2` sigue dando la IP del cliente y no la de Cloudflare. Si hay que cambiar el valor, el Lead lo cambia en Render **después** de desplegar (regla de `CLAUDE.md`).

### Lo demás

- Rutas de la app (`/anime/52991`, `/u/...`): Pages sirve `index.html` si no existe `404.html`. No se añade `404.html`.
- `robots.txt`, fuentes y favicons salen de `client/public` igual que ahora.
- Configuración en el panel de Cloudflare (la pone el usuario):
  - raíz `client`, build `npm run build`, salida `dist`;
  - variables `NODE_VERSION=24` y `API_ORIGIN=https://animestack-api.onrender.com`.
- `netlify.toml` se queda mientras exista el sitio de Netlify. Se borra al final, con el OK del usuario.

### Cambio (2026-12-08): Worker en lugar de Pages

El panel de Cloudflare creó un **Worker** conectado al repo (Workers Builds), no un proyecto Pages. Nos quedamos con el Worker: es lo que Cloudflare recomienda ahora y tiene el mismo plan gratis (archivos estáticos sin límite y 100.000 peticiones al día al Worker).
- `wrangler.jsonc` en la raíz: `assets.directory = client/dist`, `not_found_handling = single-page-application` y `run_worker_first = ["/api/*"]`. El Worker solo corre para `/api`. `API_ORIGIN` va en `vars`.
- `client/worker/index.js` (`export default { fetch }`) llama a `proxyRequest` de `client/functions/api/[[path]].js`. La lógica de C-13 no cambia y las pruebas de QA-30 siguen valiendo.
- En el panel: build `npm --prefix client ci && npm --prefix client run build`, deploy `npx wrangler deploy`, raíz `/`, variable de build `NODE_VERSION=24`.

## 2. Tareas

| ID | Quién | Qué | Archivos |
|---|---|---|---|
| **U-1** | Usuario | **Ya:** en Netlify, *Project configuration → Build & deploy → Stop builds*. La web sigue sirviéndose con el deploy actual y los pushes dejan de gastar créditos. | — |
| **BACK-25** | DEV-BACK | La función de C-13. Confirmar lo de `TRUST_PROXY`. Actualizar los comentarios de `render.yaml` («Netlify» → «Cloudflare»). | `client/functions/**` (excepción de propiedad: es infraestructura de la API), `render.yaml` |
| **QA-30** | QA | Pruebas unitarias de la función con `fetch` simulado: ruta y query, método y cuerpo, cabeceras copiadas y quitadas, `X-Forwarded-For` reemplazado, varias `Set-Cookie`, sin redirecciones seguidas, sin proxy abierto y 502 si Render falla. Después, un **smoke E2E** de solo lectura contra la URL de vista previa de Pages (`BASE_URL`): portada, ficha por enlace directo, búsqueda, noticias, y `/amigos` → login. | `client/tests/**` (o `e2e/**`), `.agents/reports/qa.md` |
| **U-2** | Usuario | Cuenta de Cloudflare → *Workers & Pages → Create → Pages → Connect to Git* → repo `Vxctor11/AnimeStack`, rama `main`, con la configuración de §1. Le pasa al Lead la URL `*.pages.dev`. | — |
| **LEAD** | Lead | Integrar y subir. Con la URL de vista previa, probar con sesión (registro, login, cookie, `/api/me/*`) y pasarle la URL a QA para el smoke. | `.agents/**`, `CLAUDE.md` |
| **U-3** | Usuario, con el Lead | **Cambio de dominio.** En Pages → *Custom domains*, añadir `animestack.online` y `www`. Cloudflare pide añadir el dominio a su DNS y cambiar los nameservers en Namecheap. **Antes de cambiarlos**, comprobar que Cloudflare importó **todos** los registros, sobre todo los de **Resend** (TXT `resend._domainkey` y los MX/TXT de `send`). Sin ellos dejan de salir los correos de contraseña y de amistad. | — |
| **LEAD** | Lead | Tras el cambio: E2E de humo contra `https://animestack.online`, correo de recuperación de prueba y cierre en `CLAUDE.md`. Después, con el OK del usuario, borrar `netlify.toml` y el sitio de Netlify. | |

## 3. Terminado

- `client: npm run lint && npm run build && npx vitest run` y `server: npm test` en verde.
- La vista previa de Pages pasa el smoke. Con sesión, en la vista previa, funcionan registro, login, Mi lista, solicitud de amistad y cambio de preferencias.
- `animestack.online` servido por Cloudflare, con correos de Resend funcionando, y Netlify sin builds.

## 4. Cierre (2026-12-08)

- Integrado en `main`: BACK-25 `809d258`, BACK-26 `ea5c447`, QA-30 `3e8193e` + `ec4fa69`, QA-31 `d6382b2`, Lead `wrangler.jsonc` y `client/worker/index.js`.
- Pruebas: servidor 692/692, cliente 324/324, E2E 86/86 (ronda 13) y smoke 16/16 contra `workers.dev`.
- Hallazgo y arreglo: con Netlify, los cupos por IP contaban por IP del intermediario (la `pk` de `RateLimit-Policy` cambiaba en cada petición). Con C-14, la `pk` es estable y `r` baja (59 → 58 → 57) en `animestack.online`.
- Dominio: nameservers en Cloudflare (`harlee`/`zod`), Custom domains `animestack.online` y `www` en el Worker, registros de Resend copiados (con `send` añadido a mano porque el escaneo no lo encontró). En el dominio real, por Cloudflare: portada, `www`, ficha directa, búsqueda, noticias, `/amigos` → login, consola sin errores a 375 y 1280 px, y `forgot-password` → 204.
- Pendiente:
  - confirmar en Resend que salió el correo de recuperación a `delivered+r1440103@resend.dev`;
  - borrar los usuarios de prueba;
  - borrar los MX `eforward` y el SPF de Namecheap (el usuario no recibe correo en el dominio);
  - pasadas ~48 h (cachés de DNS), borrar el sitio de Netlify y `netlify.toml`, con el OK del usuario.
