# Auditoría UX · 3. Accesibilidad (WCAG 2.2 AA)

Alcance: P1 (`login.html`). Las demás pantallas: no verificado (falta sesión).

## Resumen de cumplimiento
- Fallos claros en P1: 1.3.1 / 4.1.2 (campos sin nombre), 4.1.3 (error sin anunciar), 1.4.3 (contraste en textos pequeños).
- Posibles fallos sin confirmar: 2.4.7 (foco visible), 1.4.10 (reflujo a 390 px, ver B-01 en `09-tecnico.md`).
- Sin comprobar: axe-core y Lighthouse no se han ejecutado en esta auditoría (no había herramienta disponible en esta sesión). Lector de pantalla real, teclado completo y zoom al 200 %: no probados.

## Lo que está bien (verificado)
- `<html lang="es">`: correcto (evaluación en `login.html`).
- Título de la página: «Acceso · Mobia».
- Un único `h1`: «Acceso a la plataforma».
- Logo con texto alternativo «Mobia».
- `autocomplete="username"` y `autocomplete="current-password"` en los campos: correcto.
- Botones de usuario de 31 px de alto y botón «Entrar» de 42 px: por encima de 24 px (criterio 2.5.8).

## Hallazgos

| Id | Pantalla | Criterio WCAG | Sev. | Evidencia | Arreglo concreto |
|----|----------|---------------|------|-----------|------------------|
| A-01 | P1 | 1.3.1 Información y relaciones; 4.1.2 Nombre, función, valor | 3 Grave | Evaluación de `login.html`: los dos campos tienen `label[for]` = no, están dentro de un `label` = no, `aria-label` = null, `aria-labelledby` = null. Los textos «Usuario» y «Contraseña» son `div`, no etiquetas. Solo tienen placeholder. | Asociar cada texto visible a su campo con `<label for="u">` y `<label for="p">` |
| A-02 | P1 | 4.1.3 Mensajes de estado | 2 Moderado | Evaluación: el mensaje de error es un `div` con clase `err`, sin `role` ni `aria-live`. | Añadir `role="alert"` (o `aria-live="assertive"`) al contenedor del error |
| A-03 | P1 | 4.1.2 Nombre, función, valor | 2 Moderado | Evaluación: los botones de usuario no tienen `aria-pressed`. Al elegir uno cambia a fondo oscuro (`capturas/login-foco-entrar.png`, «Ana M.»), pero el estado solo se ve por color. | Añadir `aria-pressed="true/false"` a cada botón de usuario |
| A-04 | P1 | 1.4.3 Contraste (mínimo) | 2 Moderado | Calculado con la fórmula WCAG a partir de los colores computados: «¿QUIÉN ENTRA?» 3,90:1 (11 px, 700); «Mobia · Valencia» 3,90:1 (11,5 px); «Dirección» 4,16:1 (12,5 px, 600); texto de error ≈ 4,2:1 (13 px, sobre fondo 247,234,232). Todos por debajo de 4,5:1. | Oscurecer el gris azulado y el teal de esos textos, o subir su tamaño |
| A-05 | P1 | 2.4.7 Foco visible | 2 Moderado (sin confirmar) | Evaluación al dar foco a cada botón y campo: `outline-style: none`, `box-shadow: none`. No se ha probado con Tab real, así que puede haber otro borde de foco. | Comprobar con Tab real y, si no hay anillo, añadir `:focus-visible` visible |

## No verificado
- Lector de pantalla real (NVDA, VoiceOver): no probado.
- Navegación con teclado completa (orden de Tab): no recorrido de principio a fin.
- Zoom al 200 %: no probado.
- Pantallas P2 a P9 (copia de prueba, con sesión): comprobación por código del navegador (sin axe-core ni lector de pantalla). Resultados:

| Id | Pantallas | Criterio WCAG | Sev. | Evidencia | Arreglo concreto |
|----|-----------|---------------|------|-----------|------------------|
| A-06 | P2 Workspace (11 campos), P4 Campañas (17), P6 Redes (5), P7 Scouting (3 de 6), P9 Vídeo (8), P3 Panel (4) | 1.3.1; 3.3.2; 4.1.2 | 3 Grave | Evaluación: ningún campo tiene `label for`, ni etiqueta envolvente, ni `aria-label`. Son los filtros, buscadores, selectores de inmueble y de Catastro. Mismo patrón que A-01 | Etiqueta visible o `aria-label` en cada campo (cuenta total: 48 campos sin nombre en las 6 pantallas medidas) |
| A-07 | P3 Panel | 1.3.1 | 2 Moderado | Evaluación: las 12 cabeceras de tabla (`th`) no tienen `scope` | Añadir `scope="col"` a las cabeceras de columna |
| A-08 | P3 Panel, P7 Scouting | 2.1.1 Teclado (sin confirmar) | 2 Moderado (sin confirmar) | Las filas de agente y de oportunidades se abren con clic (`cursor: pointer`), pero son `tr` o `div`, no botones enlazados. No probado con teclado | Que se abran también con Intro y tengan foco |

Lo visto en la copia: el botón «Salir» del Panel apunta a `#` (sin confirmar que cierre sesión; no pulsado).

Siguiente: área «contenido» (`04-contenido.md`).
