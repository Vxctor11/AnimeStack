# PLAN — Ronda 9: estilo nuevo «Bento + Póster» y esqueletos de carga

Base: `main` @ `ac8545a` (en producción). Siguen valiendo las reglas, la propiedad de archivos y la definición de terminado de `.agents/PLAN.md` §0. Cada agente hace `git merge --ff-only main` antes de empezar. Sin dependencias npm nuevas, sin cambios de esquema y **sin cambios en el servidor**.

## 0. Decisión del usuario (2026-12-07)

Se le mostraron seis propuestas (A «Cel», B «Manga», C «Temporada», D «Hoja de animación», E «Póster», F «Bento»). Eligió **una mezcla de E y F**: «me gusta como se ve la estética en blanco de la F y cómo está organizado, pero con la E me gusta para un darkmode».

- **Tema claro = F «Bento»:** fondo gris cálido claro, bloques blancos muy redondeados, mucho aire, títulos grandes y apretados.
- **Tema oscuro = E «Póster»:** fondo casi negro índigo, la portada del anime desenfocada detrás de la ficha, superficies translúcidas tipo cristal.
- **La organización (bloques) es la misma en los dos temas**; solo cambian los materiales.
- Entran en esta ronda los **esqueletos de carga** propuestos antes (catálogo, ficha, Mi lista, perfil, lista compartida).

Las maquetas de referencia las tiene el Lead (capturas `mock-modern`); este documento es la fuente de verdad.

## 1. Contrato C-8 (solo front)

### Tokens

| Token | Claro (F) | Oscuro (E) |
|---|---|---|
| `--bg` | `#f2f1ee` | `#100e1a` |
| `--surface` (bloques) | `#ffffff` | `rgb(255 255 255 / .06)` + borde `rgb(255 255 255 / .12)` |
| `--text` | `#16151a` | `#f5f4fa` |
| `--text-muted` | `#6c6a72` | `#b9b6cc` |
| `--accent` (rojo AnimeStack) | `#e11d48` | `#ff4d5e` |
| Bloque destacado («Mi lista» en la ficha) | fondo `--text`, texto blanco | cristal con tinte del acento |
| Estrellas | `#fbbf24` sobre oscuro / `#b45309` sobre blanco (mantener AA de la ronda 8) | `#ffd166` |

- **Contraste AA obligatorio** en texto y controles. Ojo: texto blanco sobre `#ff4d5e` NO llega a 4,5:1 → en oscuro los botones con acento llevan texto oscuro o usan `#e11d48`. FRONT mide y lo reporta.
- Las etiquetas de emisión (C-6) mantienen texto + color y AA en los dos temas.
- **Radios con jerarquía:** bloques 22 px, elementos internos (portadas, inputs) 12 px, chips y botones píldora 999 px. Sin sombras grises genéricas en claro; en oscuro, solo la sombra profunda bajo la portada de la ficha.

### Tipografía

- **Bricolage Grotesque** (títulos: 700–800, interletrado negativo) y **Onest** (texto e interfaz: 400/500/600), en los dos temas.
- **Autoalojadas**: archivos `woff2` (subconjuntos latin + latin-ext) en `client/public/fonts/`, con `@font-face`, `font-display: swap` y `preload` de las dos más usadas. **Prohibido** cargar Google Fonts u otro CDN en runtime. Ambas son OFL: incluir `client/public/fonts/LICENSE-OFL.txt`.
- Escala tipográfica fija (p. ej. 13 / 15 / 17 / 21 / 28 / 40 px); en 375 px el título de la ficha baja a ~28 px.

### Estructura por pantalla

- **Barra de navegación:** fija arriba (sticky). Claro: fondo `--bg` al 80 % con desenfoque; oscuro: píldora flotante de cristal (E). Pestaña activa en píldora sólida. El selector ES/EN, el tema y la sesión siguen ahí (mismos nombres accesibles). A 375 px sigue el menú compacto actual.
- **Ficha del anime (pieza principal):** cuadrícula de bloques — portada (alta, a la izquierda) · bloque de título (inglés grande + japonés en gris + etiqueta de emisión) · bloque «MyAnimeList» (★ nota, episodios, tipo) · bloque «Mi lista» destacado (estado, +1 episodio, barra de progreso de episodios, estrellas). Debajo: sinopsis, datos, tráiler, noticias, cada uno como bloque. En 375 px los bloques se apilan en una columna.
  - **Solo en oscuro:** la portada desenfocada (`filter: blur(~60px)`, opacidad ~.5, degradado al `--bg`) ocupa el fondo de la cabecera de la ficha. Es una `<img>`/fondo decorativo con `aria-hidden`; si no hay portada, fondo liso. Con `prefers-reduced-transparency: reduce` o sin soporte de `backdrop-filter`, superficies opacas.
  - La barra de progreso es solo visual (episodios vistos / total; sin total no se muestra) y no agrega funciones.
- **Catálogo (Explorar, búsqueda, Temporada, Top):** tarjetas = bloque con la portada redondeada dentro (claro) o portada sola con título debajo (oscuro). Título y metadatos debajo; etiqueta de emisión como hoy. Encabezados alineados a la izquierda.
- **Columna de noticias:** sin degradado; bloque sobrio. Las categorías dejan de ir en MAYÚSCULAS (sentence case). «Ver todas →» pasa a «Ver todas» (sin flecha).
- **Mi lista, perfil, lista compartida, amigos, comparación, login/registro, 404:** mismos tokens, bloques y tipografía; sin cambios de estructura ni de funciones.
- **Esqueletos de carga** (reemplazan al `Loader` con spinner): catálogo (cuadrícula de tarjetas), ficha (bloques), Mi lista, perfil y lista compartida (filas). Mismo tamaño que el contenido real (sin saltos al cargar). Siguen anunciando «Cargando…» al lector (`role="status"` con texto oculto a la vista). Brillo animado solo sin `prefers-reduced-motion`. El spinner se queda en: comprobación de sesión, `Suspense` de rutas, búsqueda de amigos, panel de enlaces, comparación y amigos.

### Lo que NO cambia

Funciones, rutas, API, textos (salvo la flecha y las mayúsculas de las categorías), **nombres accesibles y roles** (los E2E dependen de ellos), selector de idioma, detección de tema, estrellas (C-7) y etiqueta de emisión (C-6) en su comportamiento. Responsive desde 375 px sin scroll horizontal; foco visible en los dos temas; `prefers-reduced-motion` respetado.

## 2. Tareas

| ID | Agente | Qué | Archivos |
|---|---|---|---|
| **FRONT-18** | DEV-FRONT | Tokens, fuentes autoalojadas (con licencia), barra, ficha en bloques con el fondo de póster en oscuro, catálogo y noticias según C-8. Commit propio. | `client/src/**`, `client/index.html`, `client/public/fonts/**` |
| **FRONT-19** | DEV-FRONT | Resto de pantallas con el sistema nuevo y los esqueletos de carga. Revisión a 320/375/1280 px, es/en, claro/oscuro, teclado; tabla de contrastes medidos en el reporte. Peso de las fuentes en el reporte. | `client/src/**` |
| **QA-24** | REVIEWER-QA | Cliente: esqueletos (aparecen al cargar, `role="status"` con texto es/en, desaparecen con datos/error/vacío), «Ver todas» sin flecha. E2E: los 26 actuales en verde sin cambiar nombres accesibles; nuevo spec visual: sin scroll horizontal a 375 px en ficha/catálogo/Mi lista en los dos temas, contraste AA calculado en el navegador de texto, botones con acento, etiquetas y estrellas en claro y oscuro, fondo de póster solo en oscuro y con `aria-hidden`, fuentes servidas desde el mismo origen (ninguna petición a otro dominio de fuentes). Revisión QA-13 de la rama. | `client/tests/**`, `e2e/**`, `.agents/reports/qa.md` |

DEV-BACK no tiene tarea en esta ronda.

## 3. Orden

```
FRONT-18 ─► FRONT-19 ─► QA-24 ─► Lead integra, E2E, push (producción), capturas y verifica
```

## 4. Cierre de la ronda 9 (Lead, 2026-12-07)

Integrada en `main` y en producción en dos pasos: FRONT-18/19 + QA-24 (`83dfd3f`, `4b74d24`) y, tras revisar capturas de producción con portadas reales, FRONT-20 + QA-24 (`efe6661`, `9119125`). QA-13 dio APROBADO a FRONT-18/19 (tras R9-Q1, R9-Q2 y R9-Q5) y a FRONT-20 (tras R9-L3, R9-L4 y R9-L5).

FRONT-20 (agregada por el Lead al ver producción): R9-L1, el resplandor del póster en oscuro se veía apagado y con bordes duros → capa fija a todo el ancho, más color y desvanecido radial; R9-L2, el bloque MAL quedaba casi vacío → ahora lleva los datos (tipo, episodios, temporada, duración, ranking) bajo un h2 «Datos», y la sección «Datos» de abajo se quitó.

Verificación en `main` @ `9119125`: server 474/474, client 180/180, lint y build OK, E2E 58/58 (375 y 1280 px; contraste AA medido en píxeles con cuatro pósters extremos, claro/oscuro, reduced-motion y reduced-transparency emulados, fuentes del mismo origen). Producción: capturas con portadas reales en claro y oscuro a 1280 y 375 px; usuario temporal borrado.

Abiertos (INFO, aceptados): R9-Q3 (inicial del avatar, ya en AA), R9-Q4 (spinner en los controles de lista de la ficha), la barra es fija solo desde 900 px, y la etiqueta «Powered by Netlify» la inyecta Netlify (no es código nuestro). Sin verificar: lector de pantalla real y Safari.

Siguiente: `.agents/PLAN-R10.md` (ronda 10: recuperar la contraseña por correo).
