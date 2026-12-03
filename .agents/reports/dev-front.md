# Reporte DEV-FRONT — Ronda 1

Fecha: 2026-12-03 · Rama: `feat/frontend`, creada desde `5c637c5` (punta de `master`; no existe `main`).
**Integrar desde `feat/frontend`, no desde `agent/front`** (esa rama del plan quedó sin uso).

## Estado

| Tarea | Estado | Commit |
|---|---|---|
| FRONT-01 vite y puerto 5174 | ✅ Completa | `154e0bc` |
| FRONT-02 debounce y Amigos | ✅ Completa | `965fde7` |
| FRONT-03 ErrorBoundary, `useApi`, paginación | ✅ Completa | `25725c6`, `bfa91d5` |
| FRONT-04 menú compacto y a11y | ✅ Completa (sin PR; capturas aparte) | `a42079a` |
| FRONT-05 exportación y enlaces públicos | ⚠️ Front completo; falta BACK-05 (B-3) | `8030727`, `0550ea5` |

En cada commit: `npm run lint` y `npm run build` sin errores. No hay pruebas de frontend (H-19). Las pruebas del servidor no se corrieron aquí: no se tocó nada de `server/`.

**Cómo se verificó:** en Chrome, contra un servidor simulado fuera del repo que sirve `client/dist` e imita `/api` (incluidos C-1 y C-2). **Nada se probó contra el backend real**, ni en Firefox o Safari.

## Pendiente y bloqueos

### B-1 y B-2 · Resueltos
El usuario autorizó los dos cambios: `ErrorBoundary` envuelve la app en `main.jsx` y la ruta pública `/compartida/:token` está en `App.jsx`. Ambos se comprobaron en la app compilada. Cada uno va en un commit aparte porque no se reescribe el historial.

**Integrar FRONT-05 junto con BACK-05 o después:** sin ese backend, exportar y los enlaces públicos solo muestran error. FRONT-01 a 04 se pueden integrar ya (para dejar fuera FRONT-05: no tomar `8030727` ni `0550ea5`).

### B-3 · BACK-05 no existe todavía (FRONT-05)
Exportar y enlaces públicos llaman a C-1 y C-2 tal cual; sin backend muestran error. Hay `TODO(BACK-05)` en `ExportMenu.jsx`, `ShareLinksPanel.jsx` y `SharedListPage.jsx`. Falta probar contra el backend real: descarga, tildes en Excel y enlace en ventana privada.

### B-4 · Referencias al puerto 5173 en archivos ajenos
- Lead: `README.md:50` y `README.md:53`.
- DEV-BACK: `server/.env.example:3` (`CLIENT_ORIGIN`) y `server/src/config.js:31`.

Con el proxy de Vite no rompe nada; solo afectaría a quien llame al backend sin proxy.

## Decisiones tomadas

- **FRONT-01:** vite 8.3.8 y no 8.4.1: corrige la vulnerabilidad sin salir de 8.3.x. `npm audit`: 0.
- **FRONT-02:** cada buscador conserva sus valores (anime 3 letras/500 ms, personas 2/350). «Solicitudes recibidas» y «enviadas» ahora se ven siempre, para tener carga, error y vacío; si falla la petición, las dos muestran el error.
- **FRONT-03:** `MyListPage.jsx` no necesitó cambios. `FirstPageLink` se exporta desde `CatalogResults.jsx` y también lo usa `NewsPage`. Aparece además con el 400 de páginas mayores que 1000.
- **FRONT-04:** el menú compacto actúa por debajo de 900 px, con y sin sesión.
- **FRONT-05:** `api/client.js` separa una función `request()` común a `api()` y a la nueva `downloadFile()`. El panel de enlaces va plegado y pide la lista solo al abrirlo.

## Cómo probar a mano

Preparación: `cd client && npm install`. Hace falta el backend en `:3000` (con `server/.env`). `npm run dev` abre en `http://localhost:5174`; si el puerto está ocupado, falla a propósito (`strictPort`). Usa dos cuentas, A y B.

**FRONT-01**
1. `npm audit` → 0 vulnerabilidades.
2. `npm run dev` → levanta en 5174 (aquí no se pudo ver arrancar: otro vite ocupaba el puerto).

**FRONT-02**
1. B envía solicitud a A.
2. A, en `/amigos`, busca a B (aparece «Aceptar»).
3. A acepta desde «Solicitudes recibidas» → el resultado de búsqueda pasa a «Comparar gustos» sin recargar.
4. Con el backend apagado, buscar → error con «Reintentar»; encenderlo y reintentar.
5. En `/`, escribir 3 letras → aparecen sugerencias.

**FRONT-03**
1. `/noticias?pagina=999`, `/?pagina=999` y `/buscar?q=naruto&pagina=999` → «Ir a la primera página»; en la búsqueda conserva `q`.
2. En `/mi-lista`, con red lenta (DevTools), cambiar un estado y pasar enseguida a otra pestaña → los contadores no se descuadran.
3. Para ver el `ErrorBoundary`: en DevTools, sustituir la respuesta de `/api/me/list` por `{}` (Network → Override content) y recargar → «Algo salió mal» con «Recargar».

**FRONT-04**
1. A 375 px: la barra ocupa una fila.
2. Tab hasta «Menú», Enter, Tab entre enlaces, Esc → se cierra y el foco vuelve al botón.
3. Elegir un enlace → se cierra; «atrás» no lo reabre.
4. A 900 px o más: barra como antes, sin botón.
5. En «Comparar gustos», cada porcentaje lleva su explicación visible.

**FRONT-05** (tras BACK-05)
1. En `/mi-lista`, exportar CSV y JSON, de la pestaña y de toda la lista → nombre `animestack-<usuario>-<fecha>`.
2. Abrir «Enlaces públicos», crear uno, copiarlo y abrirlo en una ventana privada.
3. Revocarlo y recargar la ventana privada → «Este enlace no existe o fue revocado».
