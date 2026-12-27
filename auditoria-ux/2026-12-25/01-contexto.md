# Auditoría UX · 1. Contexto y acceso

Fecha: 25-12-2026. Auditor: Claude (subagente), sin cambios en el código.

## Ficha del producto
- Nombre: Mobia (página de acceso: «Acceso · Mobia»; ver `04-contenido.md` sobre los otros nombres).
- Plataforma: web, usada en escritorio y móvil (la pantalla de acceso tiene `meta viewport`).
- URL auditada: https://mediterra.tailf13d1b.ts.net (solo por Tailscale). Comprobado: responde 200 en las 9 pantallas y en `/api/health`.
- Carpeta: `/home/perrix/Proyectos/Mobia`, app en `08_App-Acceso/public/`.
- Versión o commit: sin comprobar (no se miró `git log` para fijar el commit auditado).
- Otra dirección que figura en la documentación: `https://mediterra-app.vercel.app`. El `ESTADO.md` (línea 18) dice que responde 200 y que no se sabe si debe seguir encendida. No se ha auditado.

## Usuario principal y dispositivo
- Usuario principal: sin dato. Ningún documento revisado (`README.md`, `AGENTS.md`, `ESTADO.md`) define quién usa la app de acceso día a día.
- Dispositivo: sin dato sobre el uso real. La pantalla de acceso se ha probado a 390 px (móvil) y en escritorio.
- Contexto de negocio que sí consta: inmobiliaria en Valencia (`README.md`, `ESTADO.md`). Las pantallas hablan de scouting, campañas, compradores, redes, seguridad y RGPD.

## Acceso para la prueba
- Pantalla de acceso (`login.html`): accesible sin sesión.
- Resto de pantallas: sin usuario de prueba. Las 9 pantallas protegidas redirigen a `login.html` cuando no hay sesión (ver inventario).
- Primera pasada: el botón «Entrar» con los campos vacíos (ningún dato escrito). No se usó admin/admin ni se buscaron claves en la caja ni en `.env`.
- Segunda pasada (25-12, con el usuario de prueba que dio Salvador vía coordinador): se escribió el usuario «director» y la contraseña indicada, y se pulsó «Entrar». Resultado: «Usuario o contraseña incorrectos» (snapshot de `login.html` tras el intento). Hubo **un solo intento**; no se han probado variantes. La contraseña no se ha guardado en ningún fichero.
- Resultado de esa entrada: no entra con esas credenciales en la app viva.
- Tercera pasada (25-12, sobre la **copia de prueba** `http://100.89.139.18:8731`, aprobada por Salvador en el cuadro de opciones: «Sí, adelante»): se entra con la cuenta de dirección del código de desarrollo y se recorren P2 a P9 en modo solo lectura (sin crear, borrar, enviar ni tocar código). Esta pasada **no** es sobre la app viva. La app viva sigue sin sesión verificada.
- Nota: el navegador de Playwright ya tenía una sesión abierta en la copia (al ir a `login.html` cayó en `direccion.html`), creada antes por otra parte. Esta auditoría la usó tras la autorización de Salvador.

## Tareas clave
La documentación revisada no lista las tareas clave de la app. Solo se puede verificar una:

| Id | Tarea | Pantalla de inicio | Criterio de éxito | Estado |
|----|-------|--------------------|-------------------|--------|
| T1 | Entrar en la plataforma | P1 `login.html` | Tras usuario y contraseña válidos se llega al panel | Parcial: se ve la pantalla y el error, no el acceso correcto |
| T2 | Tarea principal por rol (por confirmar con Salvador) | P2 `index.html` | por confirmar | no verificado |

## Inventario de pantallas
Fuente: archivos de `08_App-Acceso/public/` y título de cada página. Comprobado en el navegador: sin sesión, todas redirigen a `login.html`, salvo la propia P1.

| Id | Pantalla | Archivo | Título de la página | Sin sesión | Estado |
|----|----------|---------|---------------------|------------|--------|
| P1 | Acceso | login.html | Acceso · Mobia | se muestra | auditada |
| P2 | Workspace del agente | index.html | Mobia · Workspace del agente | redirige a P1 | no verificado |
| P3 | Panel de dirección | direccion.html | Mobia · Panel de Dirección | redirige a P1 | no verificado |
| P4 | Campañas | campanas.html | Mobia · Campañas | redirige a P1 | no verificado |
| P5 | Compradores | compradores.html | Mobia · Compradores | redirige a P1 | no verificado |
| P6 | Redes | redes.html | Mobia · Redes | redirige a P1 | no verificado |
| P7 | Scouting | scouting.html | Mobia · Scouting | redirige a P1 | no verificado |
| P8 | Seguridad y RGPD | seguridad.html | Mobia · Seguridad y RGPD | redirige a P1 | no verificado |
| P9 | Vídeo Instagram | video.html | Mobia · Vídeo Instagram | redirige a P1 | no verificado |

Evidencia: navegación en Playwright a cada URL (la URL final fue `login.html` en todas), y `capturas/login-escritorio.png`.

## Pantallas con sesión (copia de prueba, 25-12)

| Id | Pantalla | Qué se ha visto | Capturas |
|----|----------|-----------------|----------|
| P2 | index.html (Workspace) | Menú de 12 secciones, Radar de captación, 15 oportunidades, filtros y Catastro | `copia-index-radar.png` |
| P3 | direccion.html (Panel) | Cifras, Scouting, equipo comercial, túnel, embudo, precio por barrio, actividad reciente | `copia-direccion-panel.png` |
| P4 | campanas.html | Canvas de clientes, «Sin campañas todavía», avisos de canales sin configurar | `copia-campanas.png` |
| P5 | compradores.html | Registrados, avisos, tabla con 2 compradores (estado «Cargando…» al principio) | `copia-compradores.png` |
| P6 | redes.html | Fichas para redes: elegir inmueble y texto de plantilla | `copia-redes.png` |
| P7 | scouting.html | Barrido, ciudades, filtros, «Rastrear ahora» y «Guardar» (no pulsados) | `copia-scouting.png` |
| P8 | seguridad.html | Comprobaciones en vivo y obligaciones RGPD | `copia-seguridad.png` |
| P9 | video.html | Selección de inmueble para vídeo vertical | `copia-video.png` |

Capturas guardadas en `auditoria-ux/2026-12-25/capturas/`. Ancho de las capturas: la de dirección y la del Workspace se tomaron a 390 px (el navegador seguía con el ajuste móvil de antes); las demás, a 1280 px. Se anota en `09-tecnico.md`.

Acciones NO pulsadas, por ser de escritura: «Rastrear ahora», «Guardar» y «Consultar» en Scouting y Catastro; «Enviar desde el portal», «He enviado el correo», «Importar» en Campañas; «Salir». Tampoco se han abierto formularios de alta.

## Alcance y lo que queda fuera
- Dentro: P1 completa; el resto de pantallas, solo la comprobación de redirección.
- Fuera: el backend (`api/`), las integraciones (Inmovilla, WhatsApp, Calendly, DocuSign), el dominio de Vercel y cualquier prueba con datos reales.

## Restricciones
- Datos personales: la app maneja clientes, inmuebles y RGPD (`seguridad.html`). No se ha usado ningún dato real.
- Idioma: castellano.

## Escala de severidad
- 4 Crítico: impide terminar una tarea clave.
- 3 Grave: la tarea se termina con mucho esfuerzo o errores.
- 2 Moderado: molesta o confunde, pero se sale adelante.
- 1 Leve: detalle estético o de pulido.

Siguiente: área «usabilidad» (`02-usabilidad.md`).
