# Auditoría UX · 10. Informe (Mobia)

Fecha: 25-12-2026. **Auditoría parcial, con dos fuentes:**
- **Pantalla de acceso (P1)** en la app viva (https://mediterra.tailf13d1b.ts.net). Con sesión no se pudo entrar: el usuario que dio Salvador (`director`) fue rechazado («Usuario o contraseña incorrectos», un solo intento).
- **Pantallas P2 a P9 con sesión** en la **copia de prueba** (http://100.89.139.18:8731), entrando con la cuenta de dirección del código de desarrollo. Autorizado por Salvador en el cuadro de opciones («Sí, adelante»). Solo lectura: no se creó, borró ni envió nada, no se tocó código. **Estos resultados son de la copia, no de la app viva.**

Nada se ha arreglado ni cambiado en el código.

## Resumen de una página: las 5 cosas que más fallan (en todo el conjunto)
1. **Campos sin nombre para el lector de pantalla, en todas las pantallas.** Acceso (2 campos), Workspace (11), Campañas (17), Vídeo (8), Redes (5), Scouting (3), Panel (4): 48 campos sin etiqueta en las seis pantallas medidas. Grave (3). Evidencia: evaluación del DOM (A-01, A-06, F-01, F-03).
2. **Datos de prueba que se confunden con datos reales.** El Radar del Workspace no avisa arriba de que son simulados (solo al pie); Scouting dice «datos de hace 90 días» y «hoy a las 07:09» en la misma pantalla; Seguridad afirma que no hay datos reales de clientes mientras en el Panel y en Compradores se ven registros con nombre, correo y teléfono (a verificar). Moderado (2) (U-03, U-04, C-07).
3. **Textos internos visibles para quien usa la app.** Redes muestra «hay que poner la clave ANTHROPIC_API_KEY en el servicio». Moderado (2) (C-05).
4. **Mensajes de error y estados poco claros.** Acceso: envío vacío → «Usuario o contraseña incorrectos», sin anunciarse a lectores de pantalla (U-01, A-02, E-01, E-02). Compradores: «Cargando…» y cifras «—» unos 6 s (E-03). Moderado (2).
5. **Anchos que se salen de la pantalla y menús distintos en cada página.** Campañas mide 1730 px en una ventana de 1280 px (B-04); el acceso mide 510 px en 390 px (B-01, causa sin localizar). Menús distintos en cada pantalla, y Compradores, Redes y Vídeo no se alcanzan desde el Panel (N-02, U-06). Moderado (2).

Lo que va bien (verificado): pantalla de acceso sobria con una acción principal clara; idioma `es` en todas; estados vacíos con texto y acción («Sin campañas todavía», «Sin recados todavía»); las 8 pantallas protegidas sin sesión llevan al acceso.

## Nota por área (1-5; 5 = sin fallos vistos)

| Área | Nota | Motivo |
|------|------|--------|
| 1 Contexto y acceso | 3 | Entrada a la app viva fallida; copia con sesión; P2 a P9 recorridas |
| 2 Usabilidad | 2 | Error genérico al enviar vacío; datos simulados poco avisados; menús distintos |
| 3 Accesibilidad | 2 | 48 campos sin etiqueta (grave); error sin anunciar; contraste bajo; cabeceras de tabla sin `scope` |
| 4 Contenido | 3 | Texto técnico visible (C-05); afirmación de datos de prueba a verificar (C-07) |
| 5 Jerarquía | 3 | Acción principal poco clara en Panel y Campañas; acceso claro |
| 6 Navegación | 2 | Menús distintos en cada pantalla; «Salir» apunta a `#` (sin confirmar) |
| 7 Estados | 3 | Estados vacíos bien; carga sin indicador; dato antiguo y de hoy juntos |
| 8 Formularios | 2 | Campos sin etiqueta en 6 pantallas; validación solo al enviar (acceso) |
| 9 Técnico | 3 | Campañas desborda 450 px a 1280 px; acceso desborda 510 px a 390 px (causa sin localizar) |

## Tabla priorizada

| Id | Problema | Área | Sev. | Esfuerzo | Propuesta |
|----|----------|------|------|----------|-----------|
| A-01 / A-06 / F-01 / F-03 | Campos sin etiqueta asociada (48 en seis pantallas) | 3, 8 | 3 Grave | 1 pequeño por pantalla | `<label for>` o `aria-label` en cada campo |
| U-03 / U-04 / C-06 / E-04 | Fechas contradictorias y datos simulados sin aviso arriba | 2, 4, 7 | 2 Moderado | 1 pequeño | Una fecha real y un aviso arriba |
| C-07 | Seguridad afirma «ningún dato real de clientes» | 4 | 2 Moderado (a verificar) | 1 pequeño | Verificar con Salvador y seguridad antes de cambiar el texto |
| C-05 | Instrucción técnica visible en Redes | 4 | 2 Moderado | 1 pequeño | Texto para quien usa; detalle a la documentación |
| U-01 / C-01 / E-01 / F-02 | Error genérico y envío sin validar (acceso) | 2, 4, 7, 8 | 2 Moderado | 1 pequeño | Validar vacíos y mensajes distintos |
| A-02 / E-02 | Error sin anuncio a lector de pantalla | 3, 7 | 2 Moderado | 1 pequeño | `role="alert"` en el error |
| A-04 / J-02 | Contraste bajo en textos pequeños | 3, 5 | 2 Moderado | 1 pequeño | Oscurecer color o subir tamaño |
| B-04 | Campañas desborda 450 px a 1280 px | 9 | 2 Moderado | 2 medio (causa por localizar) | Localizar el elemento y ajustar |
| B-01 | Acceso desborda a 390 px | 9 | 2 Moderado | 2 medio (causa por localizar) | Localizar el elemento y corregir |
| N-02 / U-06 | Menús distintos en cada pantalla | 2, 6 | 2 Moderado | 2 medio | Menú común |
| J-04 | Panel sin acción principal | 5 | 2 Moderado | 2 medio | Fila de «lo que hay que hacer hoy» |
| A-03 | Elección de usuario sin estado para lector (acceso) | 3 | 2 Moderado | 1 pequeño | `aria-pressed` en los botones |
| A-07 | Cabeceras de tabla sin `scope` (Panel) | 3 | 2 Moderado | 1 pequeño | `scope="col"` |
| A-08 | Filas que se abren con clic sin teclado (sin confirmar) | 3 | 2 Moderado (sin confirmar) | 1 pequeño | Hacerlas accesibles con teclado |
| N-04 | «Salir» apunta a `#` (sin confirmar) | 6 | 2 Moderado (sin confirmar) | 1 pequeño | Confirmar y dar dirección real |
| A-05 | Foco visible posiblemente eliminado (acceso) | 3 | 2 Moderado (sin confirmar) | 1 pequeño | Comprobar con Tab y definir `:focus-visible` |
| U-02 / C-02 / F-04 | Instrucción dentro del campo (placeholder) | 2, 4, 8 | 2 Moderado | 1 pequeño | Etiqueta visible y ayuda fija |
| E-03 / B-06 | Compradores: «Cargando…» sin indicador | 7, 9 | 1 Leve | 1 pequeño | Indicador o esqueleto |
| J-03 / J-05 / J-06 | Acciones con el mismo peso (Workspace, Campañas, Scouting) | 5 | 1 Leve | 1 pequeño | Una acción principal por pantalla |
| N-01 | Sin enlace de recuperar contraseña o ayuda (acceso) | 2, 6 | 1 Leve | 1 pequeño | Decisión de Salvador |
| N-03 | Menú del Workspace con botones, no enlaces | 6 | 1 Leve | 1 pequeño | Enlaces con dirección propia |
| J-01 | Botón «Dirección» con borde que parece «elegido» (acceso) | 5 | 1 Leve | 1 pequeño | Quitar el borde fijo |
| C-03 | Dos nombres de la app en la documentación | 4 | 1 Leve | 1 pequeño | Elegir un nombre (lo decide Salvador) |
| B-02 | 401 en consola sin sesión | 9 | 1 Leve | — | Ninguno: comportamiento esperado |
| B-03 | HTML de páginas protegidas servido sin sesión (app viva) | 9 (seguridad) | sin severidad UX | 2 medio | Pasar a revisión de seguridad |
| — | Registros con nombre, correo y teléfono visibles en Panel y Compradores | seguridad | sin severidad UX | — | Pasar a Salvador y seguridad para comprobar si son de prueba |

## Plan en tres tandas

**Arreglar ya** (severidad 3, o severidad 2 con esfuerzo pequeño):
- A-01 / A-06 / F-01 / F-03: etiquetas en los campos de acceso y de las seis pantallas.
- U-03 / U-04: una sola fecha real y el aviso de datos simulados arriba.
- C-05: quitar la instrucción técnica de Redes.
- C-07: verificar con Salvador la afirmación de datos de prueba (antes de cambiar el texto).
- U-01 / C-01 / F-02: validar vacíos y mensajes distintos en el acceso.
- A-02 / E-02: anunciar el error.
- A-03 y A-07: estado de los botones y `scope` en tablas.
- A-04: contraste de los textos pequeños.

**Siguiente versión** (severidad 2 restantes):
- B-04 y B-01: localizar y corregir los desbordamientos.
- N-02 / U-06: menú común.
- J-04: acción principal del Panel.
- A-08, N-04, A-05: confirmar con teclado y con Salvador.

**Cuando haya tiempo** (el resto):
- E-03, J-03, J-05, J-06, N-01, N-03, J-01, C-03, B-02.
- B-03 y los registros visibles: pasar a seguridad (no son de UX).

## No verificado (sección aparte)
- Acceso a la app viva con sesión: no verificado (credenciales rechazadas).
- Pantallas P2 a P9 **en la app viva**: no verificadas. Lo que se ha visto es la copia de prueba.
- Teclado completo, lector de pantalla real, zoom al 200 %: no probados.
- axe-core y Lighthouse: no ejecutados.
- Web Vitals, tamaños 360/768/1920 px, Firefox y WebKit: no medidos.
- Red lenta, sin conexión, errores de servidor, sesión caducada: no provocados.
- Consola de P2 a P9: no revisada.
- Dominio de Vercel: no auditado.
- Commit exacto auditado: sin comprobar.
- Si los registros de Panel y Compradores son de prueba: no se sabe desde la interfaz.

## Qué falta para completar la auditoría
- Confirmar con Salvador si los datos de la copia son de prueba (C-07).
- Repetir P2 a P9 en la **app viva** con una cuenta suya de prueba, para ver si los hallazgos se repiten allí.

## Capturas
Carpeta `capturas/` de esta auditoría:
- Acceso: `login-escritorio.png`, `login-movil-390.png`, `login-foco-entrar.png`.
- Copia de prueba: `copia-direccion-panel.png`, `copia-index-radar.png`, `copia-campanas.png`, `copia-compradores.png`, `copia-redes.png`, `copia-scouting.png`, `copia-seguridad.png`, `copia-video.png`.

Ofrecer: publicar este informe como documento y convertir la tanda «Arreglar ya» en tareas (no hecho; no se ha publicado nada).
