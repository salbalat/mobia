# Auditoría UX · 4. Contenido y lenguaje

Alcance: textos visibles de P1 (`login.html`) y nombres que aparecen en la documentación. Textos de P2 a P9: no verificado (falta sesión).

## Glosario de términos detectados (incoherencias marcadas)

| Término | Dónde aparece | Estado |
|---------|---------------|--------|
| Mobia | título de todas las pantallas, pie de P1 «Mobia · Valencia», `README.md` | nombre principal |
| Mediterra IA | `ESTADO.md` línea 22 («bajo el nombre Mediterra IA») | **dos nombres** (INCOHERENCIA C-03) |
| Casas del Mediterráneo | `README.md`, `ESTADO.md` (cliente) | cliente, no nombre de la app |
| mediterra | dirección de Tailscale (`mediterra.tailf13d1b.ts.net`) | nombre técnico, no visible al usuario |
| Acceso a la plataforma | título de P1 | correcto |
| Workspace del agente | título de P2 | sin comprobar en pantalla |

## Hallazgos

| Id | Pantalla | Texto actual | Problema | Sev. | Texto propuesto |
|----|----------|--------------|----------|------|-----------------|
| C-01 | P1 | «Usuario o contraseña incorrectos» (al enviar vacío) | El texto habla de un fallo de acceso cuando lo que falta es un campo | 2 Moderado | «Escribe tu usuario y tu contraseña» si faltan datos; «Usuario o contraseña no válidos» si se han escrito |
| C-02 | P1 | Placeholder «elige arriba o escribe» | Es una instrucción dentro del campo, que desaparece al escribir | 1 Leve | Etiqueta visible «Usuario» + ayuda fija: «Elige tu nombre de la lista o escríbelo» |
| C-03 | Documentación (`ESTADO.md` línea 22 vs `README.md`) | «Mediterra IA» / «Mobia» | Dos nombres para la misma app; no se ve en la pantalla de acceso, pero sí en los documentos que leen los equipos | 1 Leve | Elegir un nombre y usarlo en `ESTADO.md` (lo decide Salvador) |
| C-04 | P1 | «¿Quién entra?» | Sin dato para decidir si es el mejor texto; se deja como observación | 1 Leve | a decidir con Salvador |

## Observación (no es un fallo de contenido, es una decisión)
- La pantalla pública de acceso muestra nombres de personas («Ana M.», «Vicent R.», «Lucía S.», «Marta B.») como botones. Es decisión de Salvador si deben verse sin contraseña. No se clasifica como fallo.

## No verificado
- Hallazgos de contenido en la copia de prueba (P2 a P9; se aplican a la copia, no a la app viva):

| Id | Pantalla | Texto actual | Problema | Sev. | Texto propuesto |
|----|----------|--------------|----------|------|-----------------|
| C-05 | P6 Redes | «La IA no está activada en este servidor: los textos salen de una plantilla fija. Para que los redacte la IA hay que poner la clave ANTHROPIC_API_KEY en el servicio.» (`copia-redes.png`) | Instrucción técnica para quien administra, visible para quien usa la pantalla; incluye el nombre de una variable de entorno | 2 Moderado | «Hoy los textos se preparan con una plantilla. La redacción automática no está activada.» Los detalles técnicos, a la documentación del proyecto |
| C-06 | P2 Workspace, P7 Scouting | «modo simulado» al pie; «datos de hace 90 días» y «hoy» en la misma pantalla (ver U-03, U-04) | Lenguaje de estado que no coincide entre sí | 1 Leve | Un solo aviso, arriba, con la fecha real |
| C-07 | P8 Seguridad y RGPD | «Datos reales de clientes: Ninguno: los 78 registros (oportunidades, contactos, inmuebles) son los de prueba.» Mientras tanto, en P3 y P5 se ven registros con nombre, correo y teléfono | La pantalla afirma algo que no se puede comprobar desde la interfaz | 2 Moderado (a verificar) | No puedo confirmar si esos registros son de prueba. Se pasa a Salvador y a seguridad para que lo comprueben antes de cambiar el texto |

- Textos de los mensajes de error de las demás pantallas: no verificado (no se han provocado errores en la copia).
- Textos de estados vacíos y de éxito: no verificados.

Siguiente: área «jerarquía» (`05-jerarquia.md`).
