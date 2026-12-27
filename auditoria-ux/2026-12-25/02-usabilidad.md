# Auditoría UX · 2. Fundamentos de usabilidad (Nielsen)

Alcance real: solo la pantalla de acceso (P1). Las demás pantallas no se han podido recorrer (falta usuario de prueba, ver `01-contexto.md`).

## Tabla resumen (nota 1-5; 5 = sin fallos vistos)

| Heurística | Nota | Problema principal |
|------------|------|--------------------|
| 1. Visibilidad del estado | 3 | El error aparece, pero no se anuncia a quien usa lector de pantalla (ver A-02) |
| 2. Lenguaje del usuario | 3 | «elige arriba o escribe» no dice qué hacer (U-02) |
| 3. Control y libertad | no verificado | Sin sesión no se pueden probar salidas ni deshacer |
| 4. Consistencia | no verificado | Solo hay una pantalla accesible |
| 5. Prevención de errores | 2 | Se puede enviar el formulario vacío (U-01) |
| 6. Reconocer antes que recordar | 3 | Los usuarios aparecen como botones, pero el campo de texto sigue pidiendo escribir |
| 7. Flexibilidad | no verificado | |
| 8. Diseño estético y minimalista | 4 | Pantalla limpia, una acción principal clara (Entrar) |
| 9. Ayudar a salir de errores | 2 | Mensaje genérico para cualquier fallo (U-01) |
| 10. Ayuda y documentación | 2 | No hay enlace de ayuda ni de recuperar contraseña en la pantalla (N-01) |

## Recorrido por tarea

### T1 · Entrar en la plataforma
1. Abrir `login.html`. 0 clics.
2. Elegir un usuario (botón) o escribirlo en el campo. 1 clic o escribir.
3. Escribir la contraseña. Campo sin etiqueta visible asociada (ver A-01).
4. Pulsar «Entrar». 1 clic.
- Pasos: 3 o 4. Ninguno sobra.
- Punto de atasco: **no verificado** con credenciales válidas. Con campos vacíos, el sistema responde «Usuario o contraseña incorrectos», que no dice qué falta (U-01).

## Hallazgos

| Id | Pantalla | Heurística | Sev. | Evidencia | Por qué importa | Propuesta |
|----|----------|------------|------|-----------|-----------------|-----------|
| U-01 | P1 | 5 y 9 | 2 Moderado | Snapshot de `login.html` tras pulsar «Entrar» sin datos: aparece «Usuario o contraseña incorrectos» (`capturas/login-foco-entrar.png` muestra el mensaje rojo) | El usuario no sabe si se ha olvidado de un campo o si la contraseña está mal | Validar antes de enviar: si falta algo, decir cuál («Escribe tu usuario») |
| U-02 | P1 | 2 y 6 | 2 Moderado | Placeholder del campo Usuario: «elige arriba o escribe» (`capturas/login-escritorio.png`) | La instrucción desaparece al escribir y no dice si la elección es obligatoria | Etiqueta visible «Usuario» y ayuda fija: «Elige tu nombre o escríbelo» |

### Hallazgos de las pantallas con sesión (copia de prueba, P2 a P9)

Se aplican a la copia de prueba; valen para la pantalla con sesión, no para la app viva.

| Id | Pantalla | Heurística | Sev. | Evidencia | Por qué importa | Propuesta |
|----|----------|------------|------|-----------|-----------------|-----------|
| U-03 | P7 Scouting | 1 Visibilidad del estado; 9 | 2 Moderado | Texto de la pantalla: «datos de hace 90 días · 26 sept · 08:28» y, en la misma pantalla, «Último barrido: hoy a las 07:09» (`copia-scouting.png`) | Dos fechas que se contradicen: el usuario no sabe si la información está al día | Mostrar una sola fecha, la del último barrido real, y un aviso de antigüedad coherente |
| U-04 | P2 Workspace (Radar) | 1; 2 | 2 Moderado | El título «Radar de captación» y las cifras no llevan aviso de simulado; el aviso «modo simulado» solo aparece al pie de la pantalla (`copia-index-radar.png`) | Con datos simulados a la vista, quien lo usa puede tomar cifras de prueba por reales | Poner el aviso arriba, junto al título, mientras los datos sean de prueba |
| U-05 | P5 Compradores | 1 | 1 Leve | Las cifras muestran «—» y el texto «Cargando…» durante unos 6 s; no hay esqueleto ni indicador (`copia-compradores.png`) | Parece una pantalla vacía o rota mientras carga | Indicador de carga o esqueleto en la tabla |
| U-06 | P3 Panel, P2 Workspace, P4, P6, P7 | 4 Consistencia | 2 Moderado | Menús distintos en cada pantalla: Panel tiene 5 enlaces; Campañas, 4; Redes, 6; Workspace, 12 secciones. Desde el Panel no hay enlace directo a Compradores, Redes ni Vídeo | Hay que volver al Workspace para llegar a varias pantallas | Un menú común en todas las pantallas |

Sí están bien (verificado en la copia): estados vacíos con texto y acción, p. ej. «Sin campañas todavía» (P4), «Sin recados todavía» (P3), «Todavía no se ha pasado ningún particular a una campaña» (P3).

Siguiente: área «accesibilidad» (`03-accesibilidad.md`).
