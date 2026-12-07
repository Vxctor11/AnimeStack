# PLAN — Ronda 8: puntuar con 5 estrellas (con medias)

Base: `main` @ `6b3817e` (en producción). Siguen valiendo las reglas, la propiedad de archivos y la definición de terminado de `.agents/PLAN.md` §0. Cada agente hace `git merge --ff-only main` antes de empezar. Sin dependencias nuevas, sin cambios de esquema y **sin cambios en el servidor**.

## 0. Decisión del usuario (2026-12-04)

El desplegable 1–10 de la puntuación se cambia por **5 estrellas con medias estrellas** («opción A»). Cada media estrella vale un punto: ★★★½☆ = 7. Se sigue guardando de 1 a 10, así que la API, la base, las notas existentes y la comparación de gustos no cambian.

## 1. Contrato C-7 (solo front)

- **Dónde:** el control de puntuación de `EntryEditor` (lo usan Mi lista y la ficha del anime a través de `ListControls`). Aparece en los mismos casos que hoy el desplegable (no con «Quiero ver»).
- **Valor:** `score` entero 1–10 o `null`. Estrellas llenas = `floor(score / 2)`; media estrella si `score` es impar.
- **Ratón / toque:** la mitad izquierda de la estrella *n* pone `2n − 1`; la mitad derecha pone `2n`. Tocar el valor que ya está elegido no lo borra (evita borrados por accidente); para quitar la nota hay un botón «Quitar nota» / «Clear rating», visible solo si hay nota. Al pasar el ratón se previsualiza el valor, sin guardar.
- **Texto junto a las estrellas:** el valor en la escala del usuario, p. ej. «3,5 / 5» en es y «3.5 / 5» en en (`Intl`), o «Sin puntuar» / «Not rated».
- **Accesibilidad:** grupo de 10 radios nativos (ocultos a la vista, no al lector) con nombre accesible «3,5 estrellas» / «3.5 stars», dentro de un `fieldset` con la leyenda «Puntuación»/«Rating». Flechas izquierda/derecha bajan/suben media estrella (comportamiento nativo del grupo de radios). Foco visible. El color nunca es la única señal (contorno vs relleno).
- **Tamaño:** cada estrella ≈ 40 px (cada mitad ≈ 20 px de ancho, ≥ 24 px de alto), las 5 caben en 375 px sin scroll horizontal. Contraste AA en claro y oscuro.
- **Mientras guarda:** deshabilitado como hoy (`busy`); si falla, vuelve al valor anterior y se muestra el error como hoy.
- **Lo que NO cambia:** el formato de las notas en perfiles, lista compartida y comparación («★ 7/10», «★ 7»), la puntuación de MyAnimeList (★ 9,24) y la API.
- Textos nuevos en los diccionarios es/en con las mismas claves (C-5). `SCORES` de `lib/status.js` se borra si queda sin uso.

## 2. Tareas

| ID | Agente | Qué | Archivos |
|---|---|---|---|
| **FRONT-17** | DEV-FRONT | Componente `StarRating` según C-7 y reemplazo del `<select>` en `EntryEditor`. Revisar a 320/375/1280 px, es/en, claro/oscuro, teclado y ratón. | `client/src/**` |
| **QA-23** | REVIEWER-QA | Cliente: mapeo valor ↔ estrellas (1–10 y `null`), clic en mitad izquierda/derecha → PATCH con el entero correcto, «Quitar nota» → `score: null`, teclado (flechas), nombres accesibles es/en, error → vuelve al valor anterior. E2E: en Mi lista y en la ficha, poner 3,5 estrellas → el servidor guarda 7 y sobrevive a recargar; quitar la nota; sin scroll horizontal a 375 px. Ajustar los specs que usaban el `<select>`. Revisión QA-13 de la rama. | `client/tests/**`, `e2e/**`, `.agents/reports/qa.md` |

DEV-BACK no tiene tarea en esta ronda.

## 3. Orden

```
FRONT-17 ─► QA-23 ─► Lead integra, E2E, push (producción) y verifica
```

## 4. Cierre de la ronda 8 (Lead, 2026-12-04)

Integrada en `main` y en producción: feat/frontend (`2673e61`, FRONT-17) y feat/qa-tests (`96be886`, QA-23). QA-13 dio APROBADO a FRONT-17, sin hallazgos de código.

Verificación en `main`: server 474/474 (sin cambios), client 149/149, lint (client y server) y build OK, E2E 26/26 (3,5 estrellas → `score: 7` en Mi lista y en la ficha, sobrevive a recargar, «Quitar nota» → `null`; 375 y 1280 px). Colores: `--star` #b45309 (claro) y #fbbf24 (oscuro), por encima del 3:1 que pide un elemento gráfico; la estrella vacía usa `--text-muted`.

Abiertos (INFO, aceptados): R8-Q1 (cada flecha guarda; con la flecha derecha en 5 estrellas pasa a 0,5, comportamiento nativo del grupo de radios) y R8-Q2 (a 320 px las estrellas de Mi lista miden 36 px; el mínimo del proyecto es 375).

Siguiente: `.agents/PLAN-R9.md` (ronda 9: estilo nuevo «Bento + Póster» y esqueletos de carga).
