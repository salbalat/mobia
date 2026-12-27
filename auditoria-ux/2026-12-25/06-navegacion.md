# Auditoría UX · 6. Navegación y arquitectura

Alcance: lo que se ha podido recorrer. Sin sesión, el menú de la app no se ve. El mapa completo queda como no verificado.

## Mapa verificado (Mermaid)

```mermaid
flowchart TD
  P1[login.html · Acceso]
  P2[index.html · Workspace]
  P3[direccion.html]
  P4[campanas.html]
  P5[compradores.html]
  P6[redes.html]
  P7[scouting.html]
  P8[seguridad.html]
  P9[video.html]
  P2 -->|sin sesión| P1
  P3 -->|sin sesión| P1
  P4 -->|sin sesión| P1
  P5 -->|sin sesión| P1
  P6 -->|sin sesión| P1
  P7 -->|sin sesión| P1
  P8 -->|sin sesión| P1
  P9 -->|sin sesión| P1
```

Fuente: navegación con Playwright a cada URL; la URL final fue `login.html` en las 8 pantallas protegidas. El menú interno de cada pantalla no se ha visto (no verificado).

## Profundidad por tarea
- T1 (Entrar): 1 pantalla (P1). Sin sesión no se puede pasar de ahí.
- Resto de tareas: no verificado.

## Hallazgos

| Id | Pantalla | Problema | Sev. | Evidencia | Propuesta |
|----|----------|----------|------|-----------|-----------|
| N-01 | P1 | No hay enlace para recuperar la contraseña ni de ayuda o contacto en la pantalla de acceso. | 1 Leve | Snapshot de `login.html`: solo el formulario y «Mobia · Valencia» | Añadir «¿Has olvidado la contraseña?» o un contacto, si Salvador lo quiere. Decisión suya |

## Positivo
- Sin sesión, las 8 pantallas protegidas llevan a la pantalla de acceso (no hay páginas en blanco ni error 404). Verificado en el navegador.

## No verificado
- Menú de la app, migas, botón «atrás» y búsqueda: sin sesión no se ven.
- Enlaces rotos internos: no recorridos.
- Navegación inferior en móvil: no verificada.

## Pantallas con sesión (copia de prueba, P2 a P9)

Menús vistos (texto de los enlaces, en la copia):

| Pantalla | Enlaces del menú |
|----------|------------------|
| P2 Workspace | 12 secciones (Radar, Leads, Valoración IA, Mi cartera, Firmas, Catastro, Compradores, Fichas para redes, Vídeo, Campañas, Scouting, Seguridad y RGPD, Panel dirección) |
| P3 Panel | Campañas, Scouting, Seguridad y RGPD, Workspace del agente, Salir |
| P4 Campañas | Workspace, Scouting, Seguridad y RGPD, Panel dirección |
| P5 Compradores | Workspace, Fichas para redes, Panel dirección |
| P6 Redes | Campañas, Workspace, Scouting, Seguridad y RGPD, Panel dirección |
| P7 Scouting | Workspace, Seguridad y RGPD, Panel dirección |
| P8 Seguridad | Workspace, Campañas, Scouting, Panel dirección |
| P9 Vídeo | Fichas para redes, Workspace |

| Id | Pantalla | Problema | Sev. | Evidencia | Propuesta |
|----|----------|----------|------|-----------|-----------|
| N-02 | Todas | Cada pantalla tiene un menú distinto; no hay un menú común. Compradores, Redes y Vídeo no se alcanzan desde el Panel | 2 Moderado | Lista de la tabla anterior | Un menú igual en todas las pantallas |
| N-03 | P2 | El menú del Workspace usa botones, no enlaces: no se puede abrir una sección en pestaña nueva ni copiar su dirección | 1 Leve | Snapshot del Workspace (`button` en la navegación) | Usar enlaces con dirección propia |
| N-04 | P3 | «Salir» apunta a `#`: no hay dirección real de cierre de sesión (sin confirmar si cierra sesión; no pulsado) | 2 Moderado (sin confirmar) | Evaluación de enlaces en `direccion.html` | Confirmar que cierra sesión y dar una dirección real |

Siguiente: área «estados» (`07-estados.md`).
