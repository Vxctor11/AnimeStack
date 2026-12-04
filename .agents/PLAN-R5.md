# PLAN — Ronda 5: idioma según el dispositivo (español / inglés)

Base: `main` @ `137e734` (en producción). Siguen valiendo las reglas, la propiedad de archivos y la definición de terminado de `.agents/PLAN.md` §0. Cada agente hace `git merge --ff-only main` antes de empezar. No se instalan dependencias: el i18n se hace a mano.

## 0. Decisiones del usuario (2026-12-04)

- Idiomas: **español e inglés**. Un dispositivo en español (cualquier país) ve la app en español; **cualquier otro idioma → inglés**.
- **Selector ES/EN en la barra**, junto al de tema. Se recuerda en el navegador; si nunca se tocó, manda el idioma del dispositivo.
- Títulos de anime: **inglés principal en ambos idiomas** (sin cambios respecto a la ronda 4).
- Esto reemplaza la regla «UI y mensajes al usuario en español» de `CLAUDE.md` (el Lead la actualiza al cerrar).

## 1. Contrato C-5

**Idioma activo (front):**
1. `localStorage['animestack_lang']` si vale `es` o `en`.
2. Si no, el primer elemento de `navigator.languages` (o `navigator.language`): si empieza por `es` → `es`.
3. Si no → `en`.

El front pone `<html lang>`, traduce el `<title>` y formatea fechas y números con `Intl` en ese idioma.

**Front → back:** toda petición de `api/client.js` (también la descarga de archivos) manda `Accept-Language: es` o `Accept-Language: en` según el idioma activo.

**Back:**
- Elige el idioma por petición: si `Accept-Language` empieza por `es` → `es`; si viene otro valor → `en`; **si no viene la cabecera → `es`**, para que las pruebas actuales y los clientes viejos sigan igual.
- Responde con `Content-Language` y `Vary: Accept-Language`.
- **Todos** los mensajes al usuario salen traducidos: los de `HttpError`, los de validación (zod, incluidos los de `fields`), los del límite de peticiones, los de `errorHandler`/`notFound` y el 404 amigable de la lista pública.
- Las claves y los textos viven en diccionarios `es`/`en` con las mismas claves.

**Lo que NO cambia:**
- las cabeceras de columna del CSV y los nombres de archivo (son técnicos);
- el contenido externo: sinopsis y noticias de ANN, que solo existen en inglés;
- los valores de `status` en la API.

**Paridad:** en el front y en el back, los diccionarios `es` y `en` tienen exactamente las mismas claves (QA lo verifica).

## 2. Tareas

| ID | Agente | Qué | Archivos |
|---|---|---|---|
| **BACK-18** | DEV-BACK | i18n del servidor según C-5: middleware de idioma, diccionarios, `HttpError` y validadores con claves, `errorHandler`, límites, cabeceras. Los textos en español quedan **idénticos** a los de hoy (así las pruebas actuales siguen en verde sin cabecera). | `server/src/**` |
| **FRONT-13** | DEV-FRONT | Infraestructura: proveedor de idioma + `useT()`, detección C-5, selector ES/EN en la barra, `Accept-Language` en `api/client.js`, `<html lang>`, el título y el formato de fechas y números. | `client/src/**`, `client/index.html` |
| **FRONT-14** | DEV-FRONT | Traducir **todas** las vistas y componentes: barra, auth, catálogo, ficha, Mi lista, noticias, perfiles, amigos, comparación, ajustes, exportación, enlaces, lista compartida, 404, errores y estados de carga y vacíos. Responsive a 375 px en los dos idiomas (el inglés suele ser más corto, pero revisar los botones). | `client/src/**` |
| **QA-20** | REVIEWER-QA | Pruebas del servidor: cabecera `es`/`en`/ausente/otra; `fields` traducidos; `Content-Language` y `Vary`; paridad de claves; ningún mensaje vacío ni con la clave cruda. Pruebas del cliente: detección C-5, selector y persistencia, `Accept-Language` en las peticiones, paridad de claves, componentes en inglés. E2E: proyecto `en-US` con la UI en inglés y `es-ES` en español; actualizar los specs que buscan textos. Revisión QA-13 de las dos ramas. | `server/tests/**`, `client/tests/**`, `e2e/**`, `.agents/reports/qa.md` |

## 3. Orden

```
BACK-18 ───────────────┐
FRONT-13 ─► FRONT-14 ──┼─► QA-20 ─► Lead integra, E2E, push (producción) y prueba en los dos idiomas
```

## 4. Cierre de la ronda 5 (Lead, 2026-12-04)

Integrada en `main` y en producción: feat/backend (`8cadebc`, BACK-18 + R5-B1), feat/frontend (`0198ab1`, FRONT-13/14) y feat/qa-tests (`a5152f5`, QA-20). QA-13 dio APROBADO a las dos ramas de código.

Verificación en `main`: server 441/441, client 109/109, lint y build OK (JS principal 271 → 225 kB), E2E 16/16 (es-ES y en-US, 375 y 1280 px). En producción: el login sin datos responde en español con `es`, en inglés con `en` y en inglés con `fr`; `Content-Language` y `Vary: Accept-Language` presentes; el bundle publicado trae los dos diccionarios. La regla de idioma de `CLAUDE.md` quedó actualizada.

Abiertos (INFO, aceptados): R5-B2 (`translate()` del back muestra «undefined» si falta un marcador; hoy no ocurre), R5-B3 (solo cuenta el primer idioma de la cabecera, como pide C-5), R5-F1 (las URL siguen en español: `/mi-lista`, `/registro`, `/compartida`) y las notas de FRONT (notas con coma en español, `<title>` fijo, separador del CSV según el navegador, un mensaje ya mostrado no se retraduce).


Siguiente: `.agents/PLAN-R6.md` (ronda 6: estado de emisión con colores).
