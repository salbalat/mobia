# Diario append-only

- 2026-09-14: Normalizado el contrato documental raíz de `CasasDelMediterraneo` desde el catálogo de HomeAI. No se movieron archivos, no se alteró el runtime y no se reabrieron decisiones arquitectónicas cerradas.
- 2026-09-25: 10_SuperAgente-Scouting: respaldo LLM (ScrapeGraphAI + Ollama local) para avisos de portal que el parser determinista no entiende. Solo procesa correos ya recibidos, no descarga nada; apagado salvo SCOUT_EXTRACTOR_LLM=1; red anti-invención en src/fuentes/extractor-llm.js; pruebas/alertas-llm.js en verde (simulada y real).
- 2026-09-26: barrido del scouting regenerado (1.072) y desplegado a mediterra-app; ESTADO.md actualizado.
- 2026-10-24: Fase 1 — precio oficial de zona del motor común (http://100.89.139.18:8495) como SEGUNDA OPINIÓN en la ficha de la oportunidad, sin tocar avm.js. Nuevo src/motor-inmobiliario.js (solo lectura), ruta GET /api/opportunities/:id/referencia-oficial (proxy del servidor), bloque en public/index.html, interruptor MOTOR_INMOBILIARIO_URL en arrancar-en-servidor.mjs y probar-motor.js (16/16). Referencias por separado (nunca promediadas), con fuente/ámbito/fecha; valor_estimado null → motivo_sin_cifra. No está en vivo hasta fusionar en master y reiniciar mediterra.service.
- 2026-12-12 · Claude (skill poner-al-dia, con OK de Salvador) · ESTADO.md ordenado: apartados cerrados archivados enteros en docs/archivo/ESTADO-2026-12-12.md y apartado «Dónde estás» arriba.

- 2026-12-17 · README raíz, `08_App-Acceso/README.md` y `ESTADO.md`: quitada la contraseña de demo escrita en claro y puesto al día dónde corre la app (servidor propio por Tailscale; Vercel/Supabase apagados). Solo documentación; la contraseña real del servidor no se ha tocado.

- 2026-12-18 · Claude (con OK de Salvador) · «Fichas para redes»: nueva pantalla public/redes.html (enlazada desde el workspace del agente), rutas GET /api/redes/estado y POST /api/redes/generar, y src/redes.js. Toma un inmueble de la cartera y prepara textos para Instagram, Facebook, TikTok/Reels y estado de WhatsApp. Sin ANTHROPIC_API_KEY usa plantillas fijas; con la clave (desde la caja) los redacta Claude, y si la IA falla vuelve a la plantilla. No publica en ninguna red. probar-redes.js 19/19. No está en vivo hasta fusionar en master y reiniciar mediterra.service.

- 2026-12-18 · Claude (con OK de Salvador) · Portal de compradores, fase 1 (registro y «qué busco»): por la puerta pública (api/_publico.js → api/_compradores.js) nueva página /comprar (publico/comprar.html) y rutas /api/compradores/{opciones,alta,entrar,salir,yo}. Cuenta con email y contraseña (scrypt), sesión propia firmada con otra clave y válida por cookie o «Authorization: Bearer» (para la futura app móvil); nunca abre la app de la agencia. Perfil: operación, barrios, tipos, precio máximo, m² y habitaciones mínimas, notas, y avisos solo si los marca (no se envía nada). Borrar cuenta con su contraseña. Topes: 5 altas por dirección y hora, 100 al día, 10 fallos de entrada por hora. Agencia: GET /api/compradores y public/compradores.html (enlace en el workspace). Cartera: las altas aceptan hab, baños, título, descripción y fotos; los datos de prueba llevan hab y baños. probar-compradores.js 47/47. No está en vivo hasta fusionar en master y reiniciar mediterra.service; para gente de fuera hace falta encender la puerta «valora».

- 2026-12-18 · Claude (con OK de Salvador) · Portal de compradores, fase 2 («Pisos para ti»): src/emparejar.js cruza el perfil del comprador con la cartera (filtros de operación, barrio, tipo, precio +5 %, metros −10 % y habitaciones; puntos 0–100 con motivos). Rutas GET /api/compradores/pisos y POST /api/compradores/interes («Me interesa»: crea un lead canal «Portal compradores» para el agente del inmueble, sin respuesta automática ni WhatsApp; sin duplicados; tope 20 al día). La ficha pública no lleva agente, días, visitas ni sugerencias. El panel de compradores muestra qué les encaja y de qué pidieron información. CSP de la puerta pública: img-src admite https para las fotos. probar-emparejar.js 30/30, probar-compradores.js 47/47.
- 2026-12-19 · Claude (con OK de Salvador) · arrancar-en-servidor.mjs lee como opcional `anthropic/casasdelmediterraneo/api_key` de la caja y la pasa como ANTHROPIC_API_KEY, para que «Fichas para redes» redacte con Claude. Sin esa clave en la caja todo sigue con plantillas.
- 2026-12-19 · Claude (con OK de Salvador) · Puerta pública «valora» encendida (Funnel); servidor/ts-valora.md: --dns en el contenedor y sin etiqueta.
- 2026-12-19 · Claude (con OK de Salvador) · Portal de compradores, fase 3: app móvil «Busco casa» en 11_App-Compradores (Expo 58): entrar/crear cuenta, «Lo que buscas», «Pisos para ti» con «Me interesa». Misma puerta pública con Bearer; sesión en el llavero. Sin publicar en tiendas.

- 2026-12-19 · Claude (pedido de Salvador) · Menú del Workspace: Compradores del portal, Fichas para redes, Vídeo para Instagram, Campañas, Scouting, Seguridad y Panel dirección ya no sacan a otra página; se abren dentro del Workspace (public/index.html, zona `#view-sub` con un marco), con el menú a la izquierda siempre a la vista, una barra «← Workspace / <pantalla>» para volver, dirección propia (`/#redes`, etc.) y el botón «Atrás» del navegador funcionando. Nuevo public/dentro.js en cada pantalla: dentro del Workspace oculta su menú propio y abre sus enlaces también dentro; abierta sola funciona como antes. Sin cambios en el servidor. No está en vivo hasta fusionar en master y desplegar.
- 2026-12-19 · Claude (pedido de Salvador) · Portal de compradores: zonas libres en vez de 14 barrios fijos (ciudad, barrio, pueblo, comarca o provincia; src/zonas.js con Marina Alta y alias Jávea/«Javia»→Xàbia, Moraira→Teulada…; GET /api/compradores/zonas?q=; fichas con «ciudad» opcional). Web y app móvil.
- 2026-12-19 · Claude (pedido de Salvador) · La app pasa a llamarse «Mobia»: cambiado «Mediterra IA»/«Mediterra» por «Mobia» en títulos, cabeceras, mensajes y documentación de 08_App-Acceso. Nuevo logo de barras (public/mobia-icono.svg y public/mobia-logo.svg, reconstruido a partir de su imagen) como icono de pestaña en todas las pantallas, junto al nombre en las barras laterales y en la entrada. No se han tocado nombres técnicos (mediterra.service, rutas, carpetas, variables), para no romper el servidor. No está en vivo hasta fusionar en master y reiniciar mediterra.service.

- 2026-12-19 · Claude (pedido de Salvador) · Diseño de Mobia en todo: colores del logo (azul marino #1c2b36, azul #0b78a8, verde azulado #0f8a8f, crema de las barras) en las 9 pantallas del equipo, la web pública (comprar.html y valoracion.html) y la app móvil 11_App-Compradores. El logo Mobia sustituye al de Casas del Mediterráneo en la barra lateral, la entrada, el panel de dirección, la cabecera y el pie de la web pública y la cabecera de la app; debajo pone «de Casas del Mediterráneo». App móvil: nombre «Mobia», iconos nuevos generados del SVG; el identificador de tienda (com.casasdelmediterraneo.buscocasa) no cambia.

- 2026-12-19 · Claude (pedido de Salvador) · Quitado «Casas del Mediterráneo» de títulos de pestaña, cabeceras, entrada, panel de dirección, web pública y app móvil (subtítulo bajo el logo). Se mantiene en los textos legales de privacidad (empresa responsable) y en los mensajes que los agentes mandan a clientes.

- 2026-12-19 · Claude (pedido de Salvador) · Logo de Mobia cambiado por el elegido de verdad: mobia-barras-4-anchas.svg del repo salbalat/mobia (4 edificios crema anchos en el cuadro degradado #232323→#0690C3). Rehechos public/ y publico/ mobia-icono.svg, mobia-logo.svg y mobia-logo-blanco.svg, y los iconos de 11_App-Compradores.

- 2026-12-19 · Claude (pedido de Salvador: «el proyecto se llama Mobia, actualízalo todo») · «Casas del Mediterráneo» → «Mobia» también en fichas para redes (pie, hashtag #Mobia, instrucciones a la IA), vídeo de Instagram, mensajes de WhatsApp/correo de agentes y remitente, campañas, textos de privacidad («GARPE GESTIÓN S.L.U. (Mobia)»), aviso diario del scouting y la telefonista de Vapi (solo el fichero; no se ha subido a Vapi). Sin tocar correos, dominios, rutas de la caja ni identificadores de tienda.

## 2026-12-19 — Nace el proyecto Mobia
- Salva: «crea el proyecto Movia de inmobiliaria, que es una copia de Casas del Mediterráneo con las mejoras que hemos hecho. Crea el proyecto propio.»
- Copia de `salbalat/CasasDelMediterraneo` en master (7bc4420) dentro del repo `salbalat/mobia`. Los borradores del logo siguen en `logo/` (su antiguo README pasa a `logo/LEEME.md`).
- Casas del Mediterráneo no se toca. Nombres técnicos (mediterra.service, rutas de la caja, puerto 8330) iguales por ahora: esta copia no está arrancada como servicio propio.

## 2026-12-20 — La app arranca desde Mobia
- Salva eligió «Que la app salga de Mobia». Los servicios `mediterra`, `mediterra-copia` y `scouting-diario` apuntan ahora a `~/HomeAI-Consolidado/core/proyectos/Mobia` (misma carpeta que `~/Proyectos/Mobia`).
- Los datos no se mueven: siguen en `~/datos/casasdelmediterraneo/`, los enchufes en `~/datos/mediterra-enchufe/` y las claves en la caja. Casas del Mediterráneo queda guardada como estaba, sin servicio.
- 2026-12-20: `08_App-Acceso/servidor/pasar-a-mobia.sh` hace el cambio de arranque (copia, cambia carpeta, reinicia, vuelve atrás si falla). Salva lo lanza desde el iPad por SSH.

## 2026-12-20 — Todo el trabajo dentro de Mobia
- Salva: «Quiero que integres todo en Movía lo que hemos hecho. Tanto la app como lo que ya había. Sin inventar nada.»
- `casas-mediterraneo-ia/`: copia tal cual del repo `salbalat/casas-mediterraneo-ia` (master a153997): maquetas, presentaciones, dashboard y documentos.
- `docs/capturas/`: capturas de lo hecho en el proyecto (Mobia, portal y app de compradores, fichas dentro del Workspace).
- La app (08_App-Acceso), la app móvil (11_App-Compradores), scouting, telefonista y el resto ya venían de CasasDelMediterraneo 7bc4420.

## 2026-12-21 — Arranque pasado a Mobia
- Salva eligió «Sí, pásalo a Mobia» tras ver la prueba de la copia. `pasar-a-mobia.sh` lanzado a las 11:33: «TODO BIEN». Detalle y vuelta atrás en `ESTADO.md` (apartado del 21-12).
- Antes, commit `d5a336c`: «Mediterra IA» → «Mobia» en 25 ficheros de demos, documentos y el asunto del aviso diario.
- 2026-12-21 · Claude (skill poner-al-dia, con OK de Salvador: «Aplica todo») · ESTADO.md puesto al día para Mobia: título, fecha y «Dónde estás» nuevos; 10 apartados cerrados y las líneas cambiadas, enteros en `docs/archivo/ESTADO-2026-12-21.md`. ARCHITECTURE.md (nombre y ciclo de vida) y README.md (`.env` y pie) corregidos. No se ha borrado nada.
- 2026-12-21 · Claude (con OK de Salvador: «Sí, hazlo entero») · Scouting: Jávea añadida a los nombres en castellano y direcciones con los dos nombres juntos para municipios bilingües; prueba nueva en probar-ciudades.js. Barrido de prueba de Jávea: 282 anuncios.
- 2026-12-21 · Claude (con el «sí» de Salvador) · ESTADO: excepción de Salvador para ver la app entera desde internet; pendiente de activar en el nodo mediterra.
- 27-12-2026 · Scouting en Vercel: se publica solo tras el barrido de las 7:00 y queda de solo lectura (detalle en ESTADO.md).
- 27-12-2026 · Scouting: botones para elegir ciudad y recuadros por ciudad (detalle en ESTADO.md).
- 27-12-2026 · Panel de Dirección y Workspace: elegir ciudad, con precios por barrio del barrido (detalle en ESTADO.md).
- 27-12-2026 · Radar de captación: particulares reales del barrido con motivo para llamar, por ciudad (detalle en ESTADO.md).
- 27-12-2026 · Vercel: sin «Pasar a campaña» en Radar y Scouting; en el servidor sigue (detalle en ESTADO.md).
- 27-12-2026 · Panel de Dirección: solo datos reales, fuera las cifras de ejemplo (detalle en ESTADO.md).
- 27-12-2026 · Panel de Dirección: el menú de arriba cabe en el móvil (detalle en ESTADO.md).
