# Auditoría UX · 9. Técnico y bugs

Alcance: P1 (`login.html`). Resto: no verificado.

## Consola
- Al cargar P1: 1 error, un 401 en `/api/me`. Es el comportamiento esperado sin sesión (la app pregunta quién está dentro y no hay nadie).
- Al enviar el formulario vacío: 2 errores en total, el mismo 401.
- Pantallas P2 a P9: no verificadas (falta sesión).

## Matriz de tamaños y navegadores

| Tamaño | Chromium (Playwright) | Firefox | WebKit |
|--------|-----------------------|---------|--------|
| 390 px (móvil) | verificado (`capturas/login-movil-390.png`) con desbordamiento (B-01) | no verificado | no verificado |
| Escritorio (tamaño por defecto del navegador de Playwright, no anotado) | verificado (`capturas/login-escritorio.png`) | no verificado | no verificado |
| 360, 768, 1280, 1920 px | no verificado | no verificado | no verificado |

## Web Vitals y Lighthouse
- No medidos en esta auditoría. **No verificado.**

## Hallazgos

| Id | Pantalla | Pasos | Esperado | Obtenido | Sev. | Evidencia | Causa probable |
|----|----------|-------|----------|----------|------|-----------|----------------|
| B-01 | P1 | Abrir `login.html` con ventana de 390 px y medir | La página cabe en la ventana sin desplazamiento horizontal | `scrollWidth` 510 px en una ventana de 390 px. Al buscar los elementos que sobrepasan el borde derecho, el resultado fue vacío: **la causa no se ha localizado** | 2 Moderado (sin confirmar la causa) | Evaluación de `document.documentElement.scrollWidth` y `window.innerWidth` en el navegador | Sin verificar. Puede ser un elemento decorativo o un pseudoelemento; no confirmado |
| B-02 | P1 | Abrir la página sin sesión | Sin errores en consola para el usuario | 401 en `/api/me` (y otro al enviar el formulario) | 1 Leve | Consola de Playwright | Es lo esperado sin sesión; ruido en consola, no afecta al usuario |
| B-03 | Todas | Pedir las 9 páginas HTML sin sesión (curl y fetch) | — | Las 9 páginas responden 200 (el HTML se sirve sin sesión; los datos van por `/api/*` con 401). El bloqueo lo hace el navegador, redirigiendo a `login.html` | Sin severidad UX; **pasar a seguridad** | `curl -s -o /dev/null -w "%{http_code}"` sobre `/index.html`, `/campanas.html`, `/direccion.html`, `/compradores.html`, `/redes.html`, `/scouting.html`, `/seguridad.html`, `/video.html` (todos 200) y `/api/me`, `/api/scouting` (401) | Revisar con Salvador si el HTML de las pantallas protegidas debe servirse sin sesión |

## Pantallas con sesión (copia de prueba, P2 a P9)

Medidas de ancho (`document.documentElement.scrollWidth` frente a `innerWidth`):

| Pantalla | Ventana | Ancho de contenido | Resultado |
|----------|---------|--------------------|-----------|
| P2 Workspace | 390 px | 390 px | sin desbordamiento |
| P3 Panel | 1280 px | 1280 px | sin desbordamiento |
| P4 Campañas | 1280 px | **1730 px** | **desbordamiento de 450 px** |
| P5 Compradores | 1280 px | 1280 px | sin desbordamiento |
| P6 Redes | 1280 px | 1280 px | sin desbordamiento |
| P7 Scouting | 1280 px | 1280 px | sin desbordamiento |
| P8 Seguridad | 1280 px | 1280 px | sin desbordamiento |

| Id | Pantalla | Pasos | Esperado | Obtenido | Sev. | Evidencia | Causa probable |
|----|----------|-------|----------|----------|------|-----------|----------------|
| B-04 | P4 Campañas | Abrir la pantalla a 1280 px y medir | Sin desplazamiento horizontal | Contenido de 1730 px en una ventana de 1280 px | 2 Moderado | Evaluación en el navegador (`scrollWidth` 1730) | Sin verificar: tabla o canvas ancho sin ajustar. No localizado el elemento |
| B-05 | P2 Workspace, P3 Panel | Ventana de 390 px, ver el ancho | Cabe en la ventana | 390 px (correcto en el Workspace) | — | Evaluación | Solo confirma que el Workspace no desborda a 390 px |
| B-06 | P5 Compradores | Cargar la pantalla | Datos en pocos segundos | «Cargando…» unos 6 s | 1 Leve | Texto de la pantalla a los 0 s y a los 6 s | Carga lenta sin indicador (ver E-03) |

Ancho de las capturas: `copia-direccion-panel.png` y `copia-index-radar.png` se tomaron a 390 px (el navegador seguía con el ajuste móvil del login). Las demás, a 1280 px.

Consola en P2 a P9: no revisada en esta pasada (no se han guardado errores de consola de esas pantallas). **No verificado.**

## No verificado
- Imágenes rotas, fuentes que no cargan, enlaces 404 en P2 a P9.
- Recarga y botón atrás a mitad de una tarea.
- Red lenta y sin conexión.
- Dominio de Vercel (`mediterra-app.vercel.app`): el `ESTADO.md` dice que está apagado, pero figura responder 200. No auditado.

Siguiente: informe (`10-informe.md`).
