# PLAN — Ronda 6: estado de emisión con colores

Base: `main` @ `9260b77` (en producción). Siguen valiendo las reglas, la propiedad de archivos y la definición de terminado de `.agents/PLAN.md` §0. Cada agente hace `git merge --ff-only main` antes de empezar. Sin dependencias nuevas ni cambios de esquema.

## 0. Decisión del usuario (2026-12-04)

Etiqueta de color con el estado de emisión, **solo en el catálogo** (tarjetas de Explorar, búsqueda, Temporada y Top) **y en la ficha del anime**. Mi lista y los perfiles no cambian (no se guarda en la base).

## 1. Contrato C-6

- **API del catálogo:** el resumen y el detalle llevan `airingStatus: 'airing' | 'finished' | 'upcoming' | null`.
  - Jikan: "Currently Airing" → `airing`, "Finished Airing" → `finished`, "Not yet aired" → `upcoming`.
  - RapidAPI: `currently_airing` / `finished_airing` / `not_yet_aired`.
  - Fixture: uno de cada uno; si hace falta, cambiar solo el estado de un anime, sin tocar `mal_id` ni títulos.
  - `airing` (booleano) se mantiene por compatibilidad.
- **Front:** una etiqueta con texto **y** color (el color nunca es la única señal):
  - 🟢 «En emisión» / «Airing», verde;
  - ⚪ «Finalizado» / «Finished», gris;
  - 🟠 «Próximamente» / «Upcoming», ámbar.
  - Con `null` no se muestra nada.
  - Contraste AA en los temas claro y oscuro. Los textos van en los diccionarios es/en (C-5).
  - Responsive a 375 px: en la tarjeta no debe tapar la imagen ni el título.

## 2. Tareas

| ID | Agente | Qué | Archivos |
|---|---|---|---|
| **BACK-19** | DEV-BACK | `airingStatus` en los tres proveedores (resumen y detalle). | `server/src/services/catalog/**` |
| **FRONT-15** | DEV-FRONT | Componente de etiqueta en las tarjetas del catálogo y en la ficha, con los textos en es/en. | `client/src/**` |
| **QA-21** | REVIEWER-QA | Pruebas del mapeo de los tres proveedores (incluidos estados desconocidos → `null`), del componente (texto, clase y nada con `null`, en es/en) y un paso del E2E que vea la etiqueta en Explorar y en la ficha. Revisión QA-13 de las dos ramas. | `server/tests/**`, `client/tests/**`, `e2e/**`, `.agents/reports/qa.md` |

## 3. Orden

```
BACK-19 ──┐
FRONT-15 ─┼─► QA-21 ─► Lead integra, E2E, push (producción) y verifica
```

## 4. Cierre de la ronda 6 (Lead, 2026-12-04)

Integrada en `main` y en producción: feat/backend (`6163e5c`, BACK-19), feat/frontend (`e12f7c2`, FRONT-15) y feat/qa-tests (`50aa3af`, QA-21 + R6-Q1). QA-13 dio APROBADO a las dos ramas de código. El Lead corrigió R6-F2 (espacio en un import de `AnimePage.jsx`) al integrar.

Verificación en `main`: server 494/494, client 133/133, lint (client y server) y build OK, E2E 20/20 (es-ES y en-US, 375 y 1280 px; contraste AA en claro y oscuro). Las pruebas del cliente ya no dependen de `server/node_modules`.

Abiertos (INFO, aceptados): R6-B1 (el 5114 del fixture sale «Próximamente» con año y nota, a propósito), R6-B2 (la caché previa al deploy no trae `airingStatus`; Render la vacía al reiniciar y el front tolera la clave ausente) y R6-F1 (las sugerencias del buscador de la barra no llevan etiqueta; la página de resultados sí).

Siguiente: `.agents/PLAN-R7.md` (ronda 7: quitar la exportación CSV/JSON).
