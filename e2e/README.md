# E2E de AnimeStack (Playwright)

Flujo principal de listas en navegador real, a 375 px y 1280 px (QA-04):
registrarse → buscar «bebop» → agregar como Viendo → +1 dos veces → Visto con nota 9 →
comprobar en `/mi-lista?estado=visto` → cerrar sesión.

## Requisitos

- **BACK-04 en la rama**: el back debe aceptar `CATALOG_PROVIDER=fixture` (contrato C-3). Sin él, el
  servidor no arranca (`CATALOG_PROVIDER debe ser "jikan" o "rapidapi"`) y la prueba no corre.
- MySQL con la base `animestack_test` migrada (`cd server && npm run db:migrate:test`).
- `server/.env` con las credenciales de MySQL y `JWT_SECRET`. Si el `.env` está en otro sitio:
  `DOTENV_CONFIG_PATH=/ruta/al/.env`.
- `npm install` en `server/`, `client/` y `e2e/`, y una vez: `npx playwright install chromium`.

## Correr

```bash
cd e2e
npx playwright test            # las dos vistas
npx playwright test --repeat-each=3   # criterio de terminado: 3 veces seguidas en verde
npx playwright show-report     # informe HTML (capturas y traza si algo falla)
```

Playwright levanta solo:

| Servicio | Puerto | Detalles |
|---|---|---|
| Back | 3100 | `NODE_ENV=test` (base `animestack_test`), `CATALOG_PROVIDER=fixture`, sin red |
| Front | 5180 | Vite con `vite.e2e.config.js` (la config del cliente, con el proxy `/api` → 3100) |

Usa puertos propios para no chocar con `npm run dev`. Cada ejecución registra un usuario único
(`e2e_…`): no hace falta limpiar la base. Las pruebas del servidor (`server: npm test`) sí la vacían.

## Smoke contra la copia desplegada (QA-30)

`smoke/smoke.spec.js` es de solo lectura y no crea cuentas. No corre con `npx playwright test`: hay que pasar la URL.

```
BASE_URL=https://animestack.victorortiz928.workers.dev npm run smoke
```

Comprueba portada, ficha por enlace directo y recarga, búsqueda, noticias, redirección de `/amigos` y `/mi-lista` a `/login`, página de «no existe», `robots.txt`, fuentes del mismo origen y consola sin errores (salvo el 401 esperado de `/api/auth/me` para visitantes). Render puede tardar ~60 s en despertar; el timeout de cada prueba es de 90 s.
