# PLAN — Ronda 15: «Te puede gustar» (recomendaciones según tu lista)

Base: `main` @ `2d78dbf`. Valen las reglas, la propiedad de archivos y la definición de terminado de `.agents/PLAN.md` §0 (commits **sin** `Co-Authored-By` ni `Claude-Session`). **Sin dependencias nuevas. Sin cambios de esquema.** API: solo AniList, que ya está aprobada.

## 0. Decisión del usuario (2026-12-08)

Recomendaciones personales a partir de la lista del usuario. Se usan las «recomendaciones de usuarios» que AniList guarda por anime: se toman los animes que más te gustaron, se juntan sus recomendaciones, se quitan los que ya tienes y se ordenan. Solo con sesión. Amplía el alcance cerrado de `CLAUDE.md` por decisión del usuario.

## 1. Contrato C-15

### Proveedor de catálogo

- Método nuevo y **opcional** del proveedor: `recommendations(malIds)` → `Map<malId, Array<{ rating, anime }>>`. Cada `anime` es un resumen con la forma de `toAnimeSummary` (`malId`, `title`, `titleEnglish`, `imageUrl`, `type`, `episodes`, `score`, `year`, `airingStatus`, `airing`, `status`) más `genres`.
- **`anilist`**:
  - **Una sola** consulta GraphQL por lote de hasta 10 semillas, con alias fijos (`m0: Media(idMal: $id0, type: ANIME) { … }` … `m9`). Las consultas las arma el código con forma fija: el usuario no aporta texto, solo ids enteros en `variables`.
  - Por semilla: `recommendations(sort: RATING_DESC, perPage: 10) { nodes { rating mediaRecommendation { idMal isAdult title { romaji english } coverImage { large } format episodes averageScore seasonYear startDate { year } status genres } } }`.
  - Se descartan las recomendaciones sin `idMal`, con `isAdult` o con `rating <= 0`.
  - Usa la cola, los reintentos y la normalización de siempre.
  - Caché **por semilla** de 24 h, compartida entre usuarios: una semilla que ya está en caché no se vuelve a pedir.
- **`fixture`**: datos fijos para las pruebas y el E2E. Al menos 3 semillas conocidas con recomendaciones que se solapen, una que ya esté en la lista del usuario de prueba y una para adultos que se descarte.
- **`jikan` / `rapidapi`**: no lo implementan. La ruta responde **501** `{ error: recommendations.unavailable }` y el front oculta la sección.

### `GET /api/me/recommendations` (con sesión)

**Semillas**
- Las entradas del usuario con `score >= 7`, ordenadas por `score` (de mayor a menor) y después por `updated_at` (de más reciente a más antigua). Hasta 10.
- Si hay menos de 3, se completan con `watched` / `watching` sin nota, de las más recientes a las más antiguas, hasta 10.
- Peso de cada semilla: `score / 10`, o `0.6` si no tiene nota.

**Candidatos**
- Se juntan las recomendaciones de todas las semillas.
- Se excluye **todo** `malId` que ya esté en la lista del usuario, en cualquier estado, `dropped` incluido.

**Orden** (determinista)
- `puntos = Σ por semilla (peso × min(rating, 100) / 100) + 0.15 × número de géneros del candidato que estén entre los 5 géneros favoritos del usuario`.
- Los géneros favoritos son los de su lista, ponderados por la nota (sin nota cuenta 5).
- Empates: más semillas en común, luego `score` del catálogo, luego `malId`.

**Respuesta 200**
```json
{
  "items": [ { …resumen…, "genres": [], "because": [ { "malId": 1, "title": "", "titleEnglish": null } ] } ],
  "seeds": 7,
  "generatedAt": "ISO"
}
```
- Hasta 12 `items`.
- `because`: hasta 2 semillas, las que más aportaron.
- Sin semillas → `{ items: [], seeds: 0, reason: "needsList" }`.

**Caché del resultado**
- 6 h en memoria, por usuario.
- La clave incluye la huella de la lista (los `malId` con su estado y su nota). Si cambia la lista, se recalcula.

**Errores**
- AniList caído → 502 `catalog.unavailable`.
- Sin sesión → 401.

**Textos**
- Claves nuevas en `server/src/i18n` es/en: `recommendations.unavailable`.

### Front

- **Dónde:** en la portada (`ExplorePage`), **solo con sesión**, sección **«Te puede gustar» / «Recommended for you»** encima de las pestañas Temporada/Top. Fila deslizable de tarjetas, con el mismo estilo que las del catálogo.
- **Cada tarjeta:** enlace a la ficha y una línea pequeña «Porque te gustó *X*» / «Because you liked *X*» (con `displayTitle`).
- **Estados (`Feedback.jsx`):**
  - carga: esqueleto de 4 tarjetas;
  - error: mensaje con «Reintentar»;
  - `needsList`: «Puntúa algunos animes de tu lista para recibir recomendaciones» con enlace a Mi lista;
  - **501**: la sección no se muestra.
- **Visitante:** no pide nada a `/api/me/*`. La prueba de visitante de QA-28 tiene que seguir en verde.
- Desde 375 px, en los temas claro y oscuro. Textos en es y en, con las mismas claves.

## 2. Tareas

| ID | Agente | Qué | Archivos |
|---|---|---|---|
| **BACK-27** | DEV-BACK | `recommendations` en `anilist` y `fixture`, el servicio de cálculo y caché, la ruta, el 501 para otros proveedores y la i18n. | `server/src/**` |
| **FRONT-26** | DEV-FRONT | Sección «Te puede gustar» en la portada, con sus estados e i18n. | `client/src/**` |
| **QA-32** | QA | **Servidor:** consulta con alias, una por lote y sin texto del usuario; descarte de adultos, sin `idMal` y lo que ya está en la lista; orden determinista; `because`; `needsList`; caché del resultado y por semilla (la segunda llamada no hace `fetch`); se recalcula si cambia la lista; 401; 501 con otro proveedor; 502 si AniList falla. **Cliente:** los estados y que el visitante no haga la petición. **E2E** con `fixture`: usuario con 3 animes puntuados → ve recomendaciones con «Porque te gustó»; usuario sin lista → mensaje con enlace. | `server/tests/**`, `client/tests/**`, `e2e/**`, `.agents/reports/qa.md` |
| **LEAD** | Lead | Integrar, deploy (Render + Cloudflare) y comprobar en producción con una cuenta de prueba: consultas a AniList dentro del límite. | `.agents/**`, `CLAUDE.md` |

Orden: BACK-27 y FRONT-26 en paralelo, programando contra el contrato. QA-32 empieza cuando estén las dos.

## 3. Terminado

`server: npm test`, `client: npm run lint && npm run build && npx vitest run` y `e2e: npx playwright test` en verde. Reportes ✅ / 🧪 / ⚠️ en `.agents/reports/<agente>.md`. Nadie hace merge ni push a `main`.

## 4. Cierre (2026-12-08)

- BACK-27 `653d22e`, FRONT-26 `f0eb762`, QA-32 `3ff02f4`, integrados en `main`.
- **Fix del Lead `c7b48fa`.** Probado contra AniList real: si un id del lote no existe, AniList responde **HTTP 404** y pone en `null` **todos** los alias. Ahora el lote se parte en mitades hasta aislar ese id, que se guarda como `[]` durante 24 h. Con 3 semillas reales la consulta tarda ~350 ms y trae 10 recomendaciones por semilla.
- **Desviaciones aceptadas:**
  - `needsList` no lleva `generatedAt`.
  - `status` no va en el resumen, igual que siempre.
  - Las semillas sin nota solo salen de entradas con `score` nulo.
  - Si el resultado guardado está vencido y AniList falla, se entrega el vencido en lugar de un 502.
  - En móvil la sección va después de «Últimas noticias».
  - Hay un texto para `items: []` sin `reason`.
- 🧪 server 759/759 · client 333/333 · e2e 92/92.
