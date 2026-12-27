# Auditoría UX · 8. Formularios e interacción

Alcance: formulario de acceso de P1. Los formularios de P2 a P9 no se han podido rellenar (falta sesión).

## Ficha del formulario de acceso (P1)

| Campo | Tipo | Etiqueta visible | Etiqueta asociada | Autocompletar | Opcional | Observación |
|-------|------|------------------|-------------------|---------------|----------|-------------|
| Usuario (`#u`) | texto | «Usuario» (texto suelto) | no | `username` | no marcado | placeholder «elige arriba o escribe» |
| Contraseña (`#p`) | contraseña | «Contraseña» (texto suelto) | no | `current-password` | no marcado | placeholder «••••••••» |
| Botón «Entrar» | submit | — | — | — | — | — |

- Tiempo para rellenarlo: no medido.
- Errores encontrados: envío vacío → mensaje genérico (ver U-01 y E-01).
- Datos de prueba: ninguno escrito. Se ha elegido un usuario de la lista (campo quedó con «ana»), sin enviar.

## Hallazgos

| Id | Pantalla | Problema | Sev. | Evidencia | Propuesta |
|----|----------|----------|------|-----------|-----------|
| F-01 | P1 | Los campos no tienen etiqueta asociada: el nombre de cada campo solo está en el placeholder o en un texto suelto | 3 Grave | Evaluación de `login.html` (ver A-01 en `03-accesibilidad.md`) | `<label for>` en cada campo |
| F-02 | P1 | La validación es solo al enviar: con los campos vacíos el formulario se envía y devuelve el error de credenciales | 2 Moderado | Snapshot tras pulsar «Entrar» sin datos | Comprobar campos vacíos antes de enviar y marcar cuál falta |

## Interacción
- Elegir un usuario rellena el campo (verificado: campo = «ana»). No hay confirmación visual del texto escrito, pero es visible en el campo.
- Pruebas de abuso (texto muy largo, emojis, pegar): no verificado en esta auditoría.

## Pantallas con sesión (copia de prueba, P2 a P9)

Formularios y filtros vistos (no enviados):

| Pantalla | Campos | Con etiqueta asociada | Notas |
|----------|--------|-----------------------|-------|
| P2 Workspace | 11 (buscador, barrio, m², habitaciones, planta, estado, ascensor, exterior, Catastro: provincia, municipio, referencia) | 0 | Catastro usa «Ej.: 5719501YJ2751H0001RD» como ayuda: se pierde al escribir |
| P3 Panel | 4 (Catastro) | 0 | — |
| P4 Campañas | 17 | 0 | Incluye buscador y selectores de probabilidad, agente, etapa |
| P6 Redes | 5 | 0 | — |
| P7 Scouting | 6 | 3 | Guardar y Rastrear ahora (no pulsados) |
| P9 Vídeo | 8 | 0 | Selección de inmueble y fotos |
| P5 Compradores | 0 | — | Sin formulario: tabla de solo lectura |
| P8 Seguridad | 13 | 13 | — |

Hallazgos nuevos:

| Id | Pantalla | Problema | Sev. | Evidencia | Propuesta |
|----|----------|----------|------|-----------|-----------|
| F-03 | P2, P3, P4, P6, P7, P9 | Los campos no tienen etiqueta: 48 campos sin nombre en esas pantallas (ver A-06 en `03-accesibilidad.md`) | 3 Grave | Evaluación del DOM | Etiqueta visible o `aria-label` |
| F-04 | P2 Catastro | La ayuda «Ej.: 5719501…» está en el placeholder: desaparece al escribir | 1 Leve | Snapshot del Workspace | Ayuda fija debajo del campo |

Siguiente: área «técnico» (`09-tecnico.md`).
