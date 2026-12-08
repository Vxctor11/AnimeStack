# PLAN — Ronda 17: «Dónde verlo» en la ficha

Base: `main` @ `1e10282`. Siguen valiendo las reglas de `.agents/PLAN.md` §0:
- commits **sin** `Co-Authored-By` ni `Claude-Session`;
- nadie hace merge ni push a `main`;
- **sin dependencias nuevas, sin cambios de esquema y sin APIs nuevas**: los enlaces salen de AniList, que ya está aprobada.

## 0. Pedido del usuario (2026-12-08)

> «¿Hay una forma de que en los detalles del anime se sepa dónde se puede ver? Algo como "lo puedes ver o encontrar en…" y se indica el lugar.»

AniList guarda `externalLinks` con `type: STREAMING`. Para Frieren devuelve Crunchyroll, Netflix, Hulu, Amazon Prime Video, Bilibili TV y YouTube. **No dice en qué países** está disponible cada uno.

## 1. Contrato C-17

### Back: `GET /api/anime/:malId` (ficha)

La respuesta suma `streaming: Array<{ site: string, url: string, color: string | null }>`.

- **`anilist`**: agrega a `DETAIL_QUERY` el campo `externalLinks { site url type isDisabled color }`. Sin consultas nuevas; va en la misma consulta y en la misma caché de la ficha. Se queda con:
  - solo `type === 'STREAMING'` y `isDisabled !== true`;
  - solo enlaces **https** (`safeUrl` y el protocolo `https:`);
  - sin sitios repetidos (se queda el primero de cada uno), en el orden que da AniList, con un máximo de 10;
  - `color` solo si cumple `/^#[0-9a-f]{6}$/i`; si no, `null`;
  - `site`: el texto recortado, de 1 a 60 caracteres.
- **`jikan`**: si `/anime/{id}/full` trae `streaming: [{ name, url }]`, se mapea con las mismas reglas y `color: null`. Si no trae nada, `[]`.
- **`rapidapi`**: `[]`.
- **`fixture`**: Cowboy Bebop (1) con Crunchyroll (`#F47521`) y Netflix (`#E50914`); One Piece (21) con uno; Fullmetal Alchemist: Brotherhood (5114) con `[]`. Además, un enlace `http:` y uno desactivado que se tienen que descartar.

### Front: ficha (`AnimePage`)

- **Dónde va**: dentro del bloque de datos (`.anime-mal`), debajo de los datos, separado con una línea como la que hay bajo la puntuación.
  - Título pequeño: «Dónde verlo» / «Where to watch».
  - Texto: «Lo puedes ver en:» / «You can watch it on:».
- **Plataformas**: una píldora por cada una, como enlace (`<a target="_blank" rel="noopener noreferrer">`). Cada píldora lleva:
  - un punto pequeño con el color del sitio (`aria-hidden`; si no hay color, gris);
  - el nombre;
  - un icono ↗ `aria-hidden`.
  - El nombre accesible es «Ver en Crunchyroll (se abre en otra pestaña)» / «Watch on Crunchyroll (opens in a new tab)».
- **Nota** en gris debajo: «La disponibilidad puede variar según tu país.» / «Availability may vary by country.»
- **Sin plataformas** (`[]` o no viene el campo): «No conocemos plataformas para este anime.» / «We don't know where to stream this one yet.», sin la nota.
- **Quién lo ve**: también los visitantes, porque la ficha es abierta.
- **Contraste y tamaños**: AA en claro y oscuro (el color del sitio solo va en el punto, nunca en el texto). Desde 375 px, sin scroll horizontal; las píldoras pasan a la línea siguiente cuando no caben.
- **Textos**: todo texto nuevo va en es y en, con las mismas claves.

## 2. Tareas

| ID | Agente | Qué | Archivos |
|---|---|---|---|
| **BACK-29** | DEV-BACK | `streaming` en la ficha: `anilist` (filtros), `jikan`, `rapidapi`, `fixture` | `server/src/**` |
| **FRONT-29** | DEV-FRONT | Sección «Dónde verlo» en la ficha, con su estado vacío, i18n y CSS | `client/src/**` |
| **QA-35** | QA | **Server**: la consulta pide `externalLinks`; el filtrado (no STREAMING, desactivado, `http:`, `javascript:`, repetidos, color inválido, más de 10); `jikan` con y sin `streaming`; la ficha del `fixture` trae `streaming`. **Client**: las píldoras, `target`/`rel` y el nombre accesible; el estado vacío; el punto de color sin color. **E2E**: un visitante abre la ficha 1 y ve Crunchyroll y Netflix con un `href` https; la ficha 5114 muestra el texto vacío; el contraste AA en el visual; 375 px sin scroll. | `server/tests/**`, `client/tests/**`, `e2e/**`, `.agents/reports/qa.md` |
| **LEAD** | Lead | Integrar, probar contra AniList real y hacer el deploy cuando el usuario lo apruebe | `.agents/**`, `CLAUDE.md` |

Orden: BACK-29 y FRONT-29 en paralelo, programando contra el contrato. QA-35 cuando estén los dos.

## 3. Terminado

Pasan:
- `server: npm test`
- `client: npm run lint && npm run build && npx vitest run`
- `e2e: npx playwright test`

## 4. Cierre (2026-12-08)

- BACK-29 `04fa653`, FRONT-29 `9a6096d` y QA-35 `5169909`, integrados en `main`.
- Probado contra AniList real en local:
  - Frieren: Crunchyroll, Bilibili TV, YouTube, Netflix, Hulu, Amazon Prime Video.
  - Cowboy Bebop: Prime, Tubi, Adult Swim, Netflix.
  - JJK: Crunchyroll, Netflix, iQ, Bilibili, YouTube, Hulu.
- QA corrigió una carrera en `language.spec.js`: ahora espera la respuesta del login antes de navegar.
- 🧪 server 826/826 · client 381/381 · e2e 102/102.
