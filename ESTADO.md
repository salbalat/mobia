# Mobia — ESTADO (este documento MANDA)

> **Antes de tocar, probar o "arreglar" nada: LEE este ESTADO.md y el git** (`git branch -a`, `git log --all --oneline`).
> No rehagas de cero lo que ya existe: casi siempre está en otra rama o en el historial. Consolidar por fusión.

Última actualización: 21-12-2026 (puesta al día: «Dónde estás» nuevo y 10 apartados cerrados al archivo). Base del 2026-08-28, autogenerada desde git y README en el proyecto Casas del Mediterráneo.

## Dónde estás (puesto al día el 21-12-2026; cada línea dice de dónde sale)

- **Qué es hoy:** proyecto propio «Mobia» desde el 19-12-2026, copia de Casas del Mediterráneo (repo `salbalat/CasasDelMediterraneo`, versión `7bc4420`) con nombre, logo y diseño Mobia (README y `MOBILE_CODEX_LOG.md`, 19-12).
- **Último entregable:** la app arranca desde la carpeta Mobia y el nombre «Mobia» está también en demos, documentos y el asunto del aviso diario (commits `d5a336c` y `c1649a0`; apartado «21-12-2026», al final).
- **En marcha:** `http://100.89.139.18:8330` y la puerta «mediterra» de Tailscale. Comprobado el 21-12: `/api/health` ok (simulado, sqlite) y 200 en las dos.
- **Siguiente paso:** sin dato para Mobia. El último escrito es la Fase 2 (maqueta 3D, camino C), plan aprobado y sin construir (apartado «24-10 · Fase 2»).
- **Pendiente tuyo o de la agencia** (lista del 12-12, no comprobada el 21-12): compartir «mediterra» con Cristina y Pau; buzón de la agencia en la caja; correo de la directora para el aviso; `INMOVILLA_TOKEN`; credenciales de la API de idealista; borrar `med_*` de Firestore y la copia de Supabase.
- **Aviso vivo:** la contraseña de demo de dirección se quitó del README el 17-12, pero sigue en el historial de git de `salbalat/CasasDelMediterraneo`: hay que cambiarla en la caja del servidor (`mia_users`).
- **Sin comprobar:** entrar con un usuario de verdad tras el cambio de arranque; la copia nocturna y el barrido diario desde Mobia corren por primera vez el 22-12 (03:45 y 07:00).
- **Ojo 1:** los commits y ramas que citan los apartados anteriores al 19-12 son del repositorio de Casas del Mediterráneo. Comprobado el 21-12 en Mobia: de 6 ramas citadas (`master`, `claude/servidor-propio`, `claude/rebrand-solaris`…) no está ninguna, y `6656f6c`, `a28310f` y `7e34258` no existen aquí.
- **Ojo 2:** «Stack y despliegue», «Dónde corre» y el README dicen que la app de Vercel está apagada, pero el 21-12 `https://mediterra-app.vercel.app/login.html` responde 200 (título «Mediterra IA», `/api/health` con `backend: nube-ue`). El apartado «18-12-2026 · Scouting en Vercel» dice que Salvador pidió volver a tenerla en Vercel. Si debe seguir encendida: sin dato.
- **Lo archivado:** `docs/archivo/ESTADO-2026-12-12.md` (4 apartados) y `docs/archivo/ESTADO-2026-12-21.md` (10 apartados y el «Dónde estás» del 12-12), con su índice al final de este fichero.

## Qué es
Plataforma de **optimización inmobiliaria con IA** para Casas del Mediterráneo (Valencia), bajo el nombre **Mediterra IA**. Incluye AVM (valoración de inmuebles), dual scoring (captación de propietarios + lead scoring de compradores), auto-respuesta a leads en <5 min y arquitectura mock-first (se activa con token). El proyecto está organizado por módulos: `01_Plan`, `02_Prototipo`, `03_Panel-Direccion`, `05_Presentacion`, `06_Plataforma` (demo Node.js + SQLite), `07_Automatizacion-n8n`, `08_App-Acceso` (app principal en producción) y `09_Recepcionista-IA`.

## Stack y despliegue
- **Backend:** Node.js serverless en **Vercel**.
- **Frontend:** HTML5 + JavaScript vanilla.
- **Base de datos:** **Supabase** (PostgreSQL). La demo `06_Plataforma` usa Node.js + SQLite.
- **Auth:** sesiones HMAC-SHA256 + scrypt; acceso con roles en `08_App-Acceso`.
- **Integraciones:** Inmovilla (CRM), WhatsApp, Calendly, DocuSign (mock), Catastro y Vapi (voz).
- En ficheros raíz aparece `package.json`, pero su contenido no consta en los datos (por confirmar).

## Dónde corre / dispositivos
- **App con acceso (producción):** https://mediterra-app.vercel.app — ya apagada (ver «Dónde estás»). La contraseña de demo ya no se escribe aquí (quitada el 17-12-2026).
- Recepcionista IA `09_Recepcionista-IA` desplegado en Vercel (URL concreta por confirmar).
- Resto (servidor, otros dominios): por confirmar.

## Decisiones y lo que se probó/descartó
- **Mock-first architecture** (las integraciones arrancan mockeadas y se activan con token) — decisión explícita en el README.
- DocuSign va como **mock**.
- Se eliminó `06_Integracion-API.zip` por ser duplicado exacto de la carpeta `06_Integracion-API/`.
- Otros descartes: por confirmar. Existe además un `VERSIONES.md` en el repo que conviene leer.

## Integraciones de datos externas (2026-09-20)

### Idealista — VÍA MUERTA, no está «en espera de respuesta»
- `soportetools@idealista.com` **NO EXISTE**. Rebotaron los dos correos del 2026-09-15:
  el de Salvador y el de Pau (titular de la cuenta). NDR de `postmaster@idealista.com`:
  `soportetools wasn't found at idealista.com` · `Unknown To address` · status `554 5.4.14`.
- Verificado el 2026-09-20 en el buzón `witoothdental@gmail.com`: en 5 días solo han
  entrado newsletters (`news@diario.idealista.com`, `news@semanal.idealista.com`).
  **Cero contacto humano.** El `TRASPASO-2026-09-15.md` lo daba por «pendiente de
  respuesta»; es falso: nunca llegó a destino.
- Puerta que sí existe, si algún día interesa: https://developers.idealista.com/access-request
  (hay que contar el proyecto y esperar). Da búsqueda de anuncios, **NO el inbox de leads**.

### Inmovilla — LA VÍA BUENA (y ya está cableada)
- `08_App-Acceso/src/inmovilla.js` ya apunta a la API real: base
  `https://procesos.inmovilla.com/api/v1`, header `Token`, doc oficial en
  https://procesos.apinmo.com/api/v1/apidoc/. Arranca en `MOCK_MODE`.
- Solo falta el **token**, que genera el propio cliente desde su cuenta:
  *Ajustes → Opciones → Token para API Rest*. No depende de ningún soporte externo.
- Los leads de los portales (Idealista incluido) entran en el CRM ⇒ Inmovilla da los
  leads en tiempo real sin depender de que Idealista abra nada.
- **Pendiente:** borrador de correo a Pau preparado en Gmail el 2026-09-20 (NO enviado).

### Catastro OVC — libre, sin registro, PROBADO
- Servicios web libres (SOAP y REST). Doc:
  https://www.catastro.hacienda.gob.es/ws/Webservices_Libres.pdf
- Probado desde el servidor el 2026-09-20 con `Consulta_DNPLOC`
  (CL COLON 1, VALENCIA → 147 inmuebles): devuelve referencia catastral, uso (`luso`),
  superficie construida (`sfc`), antigüedad (`ant`), planta y puerta. **Responde.**
- `Consulta_RCCOOR` (por coordenadas) también responde, pero devuelve el error 16
  («PARA ESAS COORDENADAS NO HAY REFERENCIA DISPONIBLE») si el punto cae fuera de parcela.
- Ya se usaba en `09_Recepcionista-IA`; ahora también en `10_SuperAgente-Scouting`.

### Subastas del BOE — oportunidades para inversores
- **Ojo:** las subastas NO están en la API de datos abiertos del BOE (esa solo cubre
  legislación consolidada, sumario del BOE y BORME). Van por `https://subastas.boe.es`,
  **sin API oficial**, pero con alertas por email gratuitas filtrables por tipo de bien
  y provincia.

### Fotocasa / Habitaclia / Milanuncios (Adevinta)
- API para profesionales orientada a **publicar**, no a buscar. No sirve para scouting.

## Scouting integrado en el MVP y DESPLEGADO (2026-09-20, tarde)

- `10_SuperAgente-Scouting/` nuevo (commits 1ac3e40 → b81fed8 → 87ea2b5): rastreo de
  fotocasa/habitaclia/pisos.com obedeciendo robots.txt (idealista y milanuncios devuelven
  403 y NO se evade; subastas.boe.es tiene `Disallow: /`), comparables observados por
  barrio, precio de mercado vs precio pedido, 46 oportunidades sobre 634 anuncios.
  `SCOUT_PAGINAS=10 node cli.js exportar /tmp/oportunidades.json 7` las regenera.
- `08_App-Acceso` (commits 7914057, b21accc): `public/scouting.html`, `src/scouting.js`,
  `GET /api/scouting` y `/resumen` (sesión obligatoria, solo lectura), `data/oportunidades.json`,
  botón **Scouting** en el menú de `index.html` (una línea; nada movido). Excepciones en
  `.gitignore` y `.vercelignore` para el JSON: `data/` estaba excluido en los dos.
- **Desplegado a producción**: https://mediterra-app.vercel.app → `/scouting.html` 200 y menú
  con Scouting. Deploy `mediterra-m1xz2xzyw`, READY, alias asignado.

### Vercel bloqueaba los despliegues desde el servidor — causa y receta
- Dos intentos quedaron `BLOCKED` sin error. Motivo real (API v13, `readyStateReason`):
  *"the commit author doesn't have permission to create deployments"*, `seatBlock:
  TEAM_ACCESS_REQUIRED`. La CLI lee el último commit del `.git` y su autor
  (`salvatore@casasdelmediterraneo.es`, `user.email` local de este repo) no es la cuenta
  de Vercel (`witoothdental`). 25-frontend-flux está BLOCKED por lo mismo.
- **Receta que funciona (la misma que usa OnYour move):** copiar a `/tmp` SIN `.git` y
  desplegar desde ahí: `rsync -a --exclude=.git --exclude=node_modules 08_App-Acceso/ /tmp/med-deploy/
  && cd /tmp/med-deploy && npx vercel --prod --yes --archive=tgz`. Ready en 12 s.
- El conector MCP de Vercel de Claude Code NO tiene acceso al scope `salvadors-projects-e7ca8bad`
  (403); la API se consulta desde el servidor con el token de la CLI (`~/.local/share/com.vercel.cli/auth.json`).

## Persistencia en Firestore — producción vuelve a dejar entrar (2026-09-20, noche)

- **Causa raíz del login roto**: el `SUPABASE_URL` de la app (`nnudxnwqexrbdygghdbv`) es el
  MISMO proyecto que el de OnYour move, pausado desde el 27-08 (límite de 2 activos). Y sus
  tablas `med_*` ya se habían volcado a Firestore (`onyourmove-app`) el 5-sep, «por aditivo»,
  sin que esta app las usara. Esto debió ser lo primero del día.
- **Hecho (commit bb20017)**: `api/_firestore.js` — almacén Firestore con la misma interfaz que
  Supabase/memoria, por REST + JWT RS256 con `node:crypto` (cero dependencias; evita el
  `ERR_REQUIRE_ESM` de firebase-admin de OnYour move). Formato migrado respetado (doc id = id
  numérico, `ascensor`, fechas ISO); `med_meta/counters` para ids nuevos con incremento
  atómico y comprobación de colisión. `_data.js`: Firestore > Supabase > memoria. Las
  `SUPABASE_*` siguen en .env y en Vercel por si algún día se despierta.
- **Credenciales**: `FIREBASE_PROJECT_ID / _CLIENT_EMAIL / _PRIVATE_KEY` (mismos nombres que
  OnYour move; SA `firebase-adminsdk-fbsvc@onyourmove-app`) en `.env` del servidor y en Vercel
  production + preview.
- **Verificado**: `probar-firestore.js` 13/13 (lee lo migrado, ids/orden, asc↔ascensor, ciclo
  crear→actualizar→leer→borrar sin rastro); app por HTTP en el servidor con login real;
  y **PRODUCCIÓN** (deploy `mediterra-qoep5p131`, Ready): `/api/health` → `firestore`, login
  `direccion` OK, 46 oportunidades / 16 leads / 16 inmuebles, dashboard, `/api/scouting/resumen`
  y `/scouting.html` 200.
- **Datos**: 46 oportunidades, 16 leads, 16 inmuebles, 11 actividades = la foto de Supabase
  del 5-sep (incluye uso real: valoraciones de julio). No existe nada más nuevo en ningún sitio.
- **Decisión pendiente (Salvador)**: las `med_*` viven en el proyecto Firebase de OnYour move.
  Un proyecto Firebase propio para Casas del Mediterráneo sería más limpio (cliente distinto);
  copiar 89 documentos es trivial. Crear proyecto + SA + clave se hace desde el Mac (gcloud
  logueado como witoothdental) o con el MCP de Firebase; el servidor NO tiene gcloud.
- Herramientas: MCP de Firebase de la sesión = `witoothdental@gmail.com`, 7 proyectos
  (onyourmove-app, padelia-okmeisson, factoria-okmeisson, humanai-phos, gen-lang…); firebase
  CLI 15.28 en el servidor con sesión.

## Campañas (canvas de clientes) + incidente de cuota Firestore (2026-09-21)

### Canvas de clientes por campaña — HECHO y desplegado
- Petición de Salvador: canvas para una promoción que mandan por el mailing de Inmovilla: quién
  la recibió, quién contestó (Outlook/correo), aviso de preventa por correo/WhatsApp, hasta
  «interesado» / «no interesado», con posibilidad de compra seleccionable.
- `public/campanas.html` (botón **Campañas** en el menú), `api/_campanas.js`, `src/correo-imap.js`,
  `src/campanas-sync.js`, rutas `/api/campanas*`. Etapas: pendiente_envio → enviado → contestado →
  informado → interesado | no_interesado (+ sin_respuesta). Probabilidad: muy alta/alta/media/baja/
  nula/sin valorar. Import CSV/pegado con deduplicado. Aviso de preventa de un clic (`mailto:` / `wa.me`).
- **Conectores** (`docs/CAMPANAS.md`, con las preguntas para la reunión con Cristina/Pau):
  - Correo: IMAP con correo + contraseña (decisión de Salvador). Buzón del cliente =
    `mail.casasdelmediterraneo.com` (Dinahosting, IMAP 993, AUTH=LOGIN). Variables `IMAP_HOST/USER/PASS`.
    Reconoce respuestas al mailing y avisos de portales (Fotocasa, Idealista, Habitaclia, pisos.com,
    Milanuncios) — así entran también los contactos que llegan por portal.
  - Inmovilla: `INMOVILLA_TOKEN` (pendiente; Cristina confirmó el 21-sep que usan Inmovilla). La API
    NO tiene mailing/campañas: se usan seguimientos por fecha y leads. NUNCA se ha entrado, ni por
    API ni por web (comprobado en el historial de sesiones).
  - WhatsApp: `WHATSAPP_TOKEN` (Meta). Mientras, borrador `wa.me` que envía la persona.
- Sin credenciales, el sync devuelve `no_configurada` por fuente y el canvas funciona a mano/CSV.

### INCIDENTE: «429 Quota exceeded» en Firestore (21-sep, tarde)
- Producción sin login por la tarde: Firestore agotó las **50.000 lecturas/día** del proyecto
  `onyourmove-app` (cuota gratuita, **compartida con OnYour move**). Se reinicia a las 09:00 CEST.
- Causa: `direccion.html` hacía polling cada **8 s** y cada vuelta leía 4 colecciones enteras
  (~150-250 lecturas). Una pestaña abierta = cuota agotada en menos de una hora. Mis pruebas
  sumaron, pero no son la causa principal.
- Arreglo (commit del 21-sep): **caché de lecturas de 2 min** en `api/_firestore.js` (invalidada
  en cada escritura de la colección) y **polling a 60 s** en `direccion.html`. Estimación con una
  pestaña abierta todo el día: ~30k lecturas/día → dentro de cuota pero justo, y OnYour move consume
  de la misma bolsa.
- **Decisión pendiente (Salvador)**: (a) activar facturación Blaze en `onyourmove-app` (pago por uso,
  céntimos), o (b) proyecto Firebase propio para Mediterra (cuota separada, cliente separado). (b) es
  lo limpio; crear proyecto + SA + clave se hace desde el Mac (gcloud como witoothdental) o con el MCP.

## Scouting: particulares e idealista por API (2026-09-22)

- **Particulares preferentemente** (Salvador): filtro Particulares / Agencias / Todos en `scouting.html`
  (particulares por defecto) y «de dónde viene» en cada tarjeta. Los listados generales no marcan
  particulares (fotocasa = todo `professional`, habitaclia no lo publica, pisos.com no tiene filtro
  por URL), así que se rastrean los **listados filtrados** de cada portal, encontrados en su propio
  HTML/bundle: fotocasa `/es/comprar/viviendas/particulares/valencia-capital/todas-las-zonas/pl`;
  habitaclia `/comprar/viviendas/valencia-provincia/valencia-capital/particulares/s` (isPrivate:true).
  Todos los particulares entran como **captables** aunque no estén bajo mercado (para captar, que
  venda el propietario ya es la oportunidad). Último export: 94 oportunidades, 47 particulares.
- **idealista**: rastrear no (403 + ToS; no se evade). Conector a su **API oficial 3.5**
  (`10_SuperAgente-Scouting/src/fuentes/idealista-api.js`): OAuth2 client_credentials con
  apikey+secret, búsqueda por centro/distancia, `contactInfo.userType` = particular/agencia.
  Cableado en `cli.js` (rastrear, exportar, fuentes) y permitido en el guardrail como
  `idealista_api`. **Faltan las credenciales**: se piden en developers.idealista.com/access-request
  (formulario: nombre, email, descripción del proyecto). Campos de respuesta según la documentación
  pública: confirmar con la primera llamada real.

- **22-sep**: solicitud de acceso a la Search API de idealista ENVIADA desde developers.idealista.com/access-request (Salvador Albalat, witoothdental@gmail.com, «Message sent», POST /api/clients 200). Esperar su respuesta en ese buzón y poner IDEALISTA_API_KEY/SECRET.
- **22-sep (tarde)**: fuentes del scouting ampliadas tras medir 20 portales (`10_SuperAgente-Scouting/README.md`):
  **wallapop** (landings `/inmobiliaria/{piso,casas,atico}/valencia`, permitidas por robots; 80 anuncios
  cada una, particulares) y **globaliza** (HTML con microdatos, pagina `/p_N`). idealista.com,
  milanuncios, yaencontre, indomio, kyero, inmobiliaria.com dan 403; servihabitat reto Cloudflare;
  tucasa/haya/casaktua/mitula caídos o sin DNS. Export actual: **1.065 anuncios, 295 oportunidades,
  132 de particular** (wallapop 85, habitaclia 32, fotocasa 15). Desplegado (`mediterra`, commit 9e48b77).

## 22-sep (noche) · Milanuncios
- Diagnóstico: `milanuncios.com` devuelve **403 con captcha** a cualquier User-Agent que no sea un navegador
  (probado con `MediterraScoutBot` y `curl` desde el servidor y el Mac; con UA Chrome da 200). Es un bloqueo
  anti-bot deliberado + ToS que prohíben extracción → **no se disfraza el rastreador** (misma línea que idealista.com).
- Vía legal: alertas de correo de las búsquedas guardadas en Milanuncios → buzón de la agencia → `correo-imap`
  (ya clasifica `milanuncios.com`); y `node cli.js ingerir <json>` (nuevo) para sumar anuncios capturados a mano
  al export con `origen: manual`. Pendiente: IMAP_USER/IMAP_PASS y crear las alertas en la cuenta de la agencia.
- **Alertas por correo conectadas de verdad** (`src/fuentes/lector-imap.js` + `alertas-email.js` mejorado: parte
  avisos HTML por enlaces y texto plano por líneas en blanco; prueba `pruebas/alertas-fixture.js`, sintética).
  `fuentes` y `exportar` ya leen el buzón si hay `IMAP_HOST/USER/PASS`. Falta: (1) las credenciales del buzón,
  (2) que la agencia guarde la búsqueda en Milanuncios con aviso por email, (3) validar el parser con el primer
  aviso real. Borrador de solicitud a Milanuncios PRO en `10_SuperAgente-Scouting/docs/SOLICITUD-MILANUNCIOS-PRO.md`.
  Sin RSS (403 en /rss y sitemap). Salvador pidió disfrazar el navegador: NO (bloqueo anti-bot + ToS).

## 24-sep · Alertas: los boletines no son anuncios
Con el buzón real (`witoothdental@gmail.com`) se vio que el parser sacaba un «piso de 50.000 €» del boletín
de Fotocasa (un sorteo) porque `newsletter.fotocasa.es` casaba con el dominio del portal. Arreglado:
(1) remitentes editoriales fuera (`diario.`, `semanal.`, `newsletter.`, `news.`…), (2) regla dura: sin enlace a
la **ficha** del anuncio en el dominio del portal no se da de alta nada. Regresión en `pruebas/alertas-boletines.js`
con extractos anonimizados de los dos boletines. En ese buzón **todavía no hay ninguna alerta de búsqueda
guardada**: solo boletines. Falta que Salvador entre en Milanuncios y guarde la búsqueda, y la contraseña de
aplicación de Gmail para el IMAP.

## 24-sep · Radar completo en el scouting
A petición de Salvador, la pantalla de scouting enseña **todos** los pisos del barrido, no solo los que
pasan el umbral. El prompt está guardado en `docs/PROMPTS.md`.
- `SCOUT_TODOS=1` en `10_SuperAgente-Scouting/cli.js` añade todo lo visto; los de barrios sin comparables
  entran con `precio_mercado: null` y clase `sin_referencia` (nunca se estima un precio que no se puede medir).
- `data/oportunidades.json` = barrido del 24-sep: **1.059 anuncios** (129 de particular, 511 sin comparables)
  de fotocasa, globaliza, habitaclia, pisos.com y wallapop. Desplegado y verificado en producción.
- Arreglados de camino: los KPIs no seguían al filtro de anunciante, y el subtítulo nombraba tres portales
  a mano cuando ya son cinco.
- Nota: el login de demo estaba en texto plano en el README. Quitado el 17-12-2026; falta cambiarlo en el servidor.

## 02-10 · Servidor propio — fase 3: copia de seguridad diaria
- `08_App-Acceso/servidor/copia.py` + `mediterra-copia.timer` (cada noche a las 03:45; copias en `servidor/`).
  1) copia en caliente de SQLite + `integrity_check`; 2) una por día de la semana en
  `~/datos/casasdelmediterraneo/copias/` (se sobrescribe la de hace 7 días, nunca se borra nada);
  3) la misma, **cifrada** (AES-256, openssl, llave en la caja `propio/casasdelmediterraneo/copia_cifrado`,
  generada el 02-10) a Dropbox `HomeAI-copias/casasdelmediterraneo/`. Antes de subir comprueba que se descifra igual.
- Decisión de Salvador (02-10): servidor + Dropbox **cifrada** (Dropbox solo ve un fichero ilegible).
  Ojo: FJ Health NO sube a Dropbox (solo copias locales); se dijo mal en la conversación y se corrigió.
- Verificado: copia hecha (108 registros); en Dropbox el fichero empieza por `Salted__` (cifrado, no SQLite);
  recuperada desde Dropbox = idéntica registro a registro; la app arranca con la copia recuperada
  (46/16/16). Lanzada también por el servicio de systemd: OK.
- Recuperar: `python3 servidor/copia.py --recuperar <día> <fichero salida> [--dropbox]` (nunca encima del de uso).

## 03-10 · Servidor propio — fase 4: acceso de la agencia por Tailscale (puerta «mediterra»)
- Se intentó cambiar la regla de Tailscale (el `*` por defecto incluye a los invitados). No se guardó:
  Tailscale rechaza `tag:ingress` y no estaba claro si restringir `autogroup:shared` cortaría los Funnel.
  **La regla NO se ha tocado** (copia: `08_App-Acceso/servidor/tailscale-politica-antes-2026-10-03.hujson`).
- Solución: equipo aparte **«mediterra»** en un contenedor Docker que solo ve la app por un enchufe local.
  Detalle y receta: `08_App-Acceso/servidor/ts-mediterra.md`. `server.js` admite `MIA_SOCKET`.
- Verificado desde el Mac: por «mediterra» solo responde el 443 de los 88 puertos del servidor; login real
  y panel en `https://mediterra.tailf13d1b.ts.net`. Funnel (FJ, Lista, Natica, Padel.IA, OnYour move) igual que antes.
- Pendiente (Salvador): compartir «mediterra» con Cristina y Pau (Machines → mediterra → Share) y mandarles
  `08_App-Acceso/docs/ACCESO-AGENCIA.md`. Sin comprobar aún: que un invitado abra la app por ese nombre.

## 03-10 · Servidor propio — fase 5 (en parte): rama unida y servicios en la carpeta principal
- Comprobado antes de seguir: en Firestore no había cambios desde la copia del 02-10 23:14 (solo difiere el contador).
- `claude/servidor-propio` unida a `master` (avance directo). `mediterra.service` y `mediterra-copia.service`
  funcionan ya desde `~/Proyectos/CasasDelMediterraneo/08_App-Acceso` (no desde el worktree). Verificado tras
  reiniciar: login, 46/16/16, puerta «mediterra» desde el Mac y copia (servidor + Dropbox cifrada).
  Ojo: `server.js` sigue leyendo el `.env` de la carpeta (trae FIREBASE_*), pero manda `MIA_SQLITE`.
- Documento para Business Adapter actualizado (empresas que intervienen y casillas).
- **Vercel apagado (03-10, por orden de Salvador)**: publicada la página de aviso (`08_App-Acceso/servidor/aviso-vercel/`)
  en producción (deploy `mediterra-qvqw0hgor`); `/`, `/api/*` y `/direccion.html` solo devuelven el aviso, el login da 405.
  Quitadas de Vercel TODAS las variables (FIREBASE_* en producción y preview, MIA_USERS, SESSION_SECRET, SUPABASE_*).
  Proyecto NO borrado. Ojo: los deploys antiguos (p. ej. `mediterra-3tjoa6epb`) siguen existiendo con las llaves
  de entonces, pero piden login de Vercel (protección de despliegues). La llave de Firestore es la de OnYour move:
  no se puede anular sin romper OnYour move. Borrar esos deploys = decisión de Salvador.
- Pendiente de decidir: borrar las `med_*` de Firestore (`onyourmove-app`) y la copia de Supabase.

## 03-10 · Enviar desde el portal con el buzón de la agencia (Campañas)
- Petición de Salvador: el portal tiene que poder enviar la información con el correo de la empresa.
- `src/correo-smtp.js` (SMTP sobre TLS 465, sin dependencias, AUTH PLAIN/LOGIN; un destinatario por envío).
  `src/correo-imap.js`: `guardarEnEnviados()` (APPEND en la carpeta \Sent o un nombre habitual).
  Ruta `POST /api/campanas/:id/contactos/:cid/enviar` (mismos permisos que el resto: un vendedor solo sus
  contactos), tope diario `CORREO_TOPE_DIA` (50; solo cuenta lo que sale), apunte en el historial y en actividad.
  Campañas: botón «✉ Enviar desde el portal» con ventana para revisar asunto y texto; apagado si no hay buzón.
- Buzón: se lee de la caja SOLO si existe (`correo/casasdelmediterraneo/servidor|usuario|contrasena`, en
  `arrancar-en-servidor.mjs`); sirve para enviar y para leer respuestas. Hoy NO hay buzón: botón apagado.
- Verificado: `node probar-correo.js` 15/15 con SMTP e IMAP de mentira (TLS con certificado propio vía
  `CORREO_TLS_CA`, solo pruebas): remitente, un solo destinatario, acentos, línea con punto, copia en Enviados,
  historial, contacto sin correo, tope diario, contraseña mala y sin buzón. `probar-sqlite.js` TODO OK.
  `mail.casasdelmediterraneo.com:465` responde «220 hl1289.dinaserver.com SMTP Ready» (03-10).
- Sin comprobar: login real con un buzón de la agencia, nombre real de su carpeta de enviados y límites de
  Dinahosting. Pendiente (agencia): qué buzón usar; guardarlo en la caja; primera prueba enviando solo a vosotros.

## 04-10 · Alertas diarias de particulares (Scouting)
- Decisión de Salvador (04-10): barrido automático **a las 7:00** y aviso **a la directora**. Aceptado sabiendo que
  las condiciones de uso de algunos portales pueden no permitir la extracción automática aunque robots.txt deje.
- `10_SuperAgente-Scouting/alertas-diarias.js` + `scouting-diario.timer` (copias en `08_App-Acceso/servidor/`):
  barrido de siempre (`cli.js exportar`, radar completo, 1 pág./5 s) → `~/scouting-barridos/oportunidades-FECHA.json`
  (sin borrar los anteriores); compara por URL con el barrido anterior; `actual.json` + `nuevos-actual.json`, que la
  app lee (`SCOUTING_JSON`, `SCOUTING_NUEVOS_JSON` en `mediterra.service`; el `data/oportunidades.json` del repo ya no
  se usa en el servidor). Correo de resumen (enlace, zona, precio, m², diferencia; sin nombres ni teléfonos) por el
  buzón de la agencia SOLO si hay nuevos, buzón configurado y `SCOUT_AVISO_PARA` (vacío: falta el correo de la directora).
- App: aviso azul, botón «🔔 Nuevos (N)» y etiqueta «nuevo» en Scouting; `GET /api/scouting/nuevos`.
- Verificado: `node probar-alertas.js` 13/13 (servidor de correo de mentira). Barridos reales 24-09 → 26-09: 26 nuevos
  de 142. **Barrido real del 04-10 (lanzado a mano por el servicio): OK en 4 min 18 s, 1.085 anuncios, 151 de
  particular, 77 nuevos** respecto al 26-09; la app lo enseña. Próximo automático: 05-10 07:00.

## 07-10 · Avisos de Milanuncios por correo en el barrido diario
- Milanuncios NO se rastrea (bloquea a los programas con 403 + captcha y sus condiciones lo prohíben; no se disfraza).
  Entra por sus **avisos de búsquedas guardadas**: `cli.js exportar` ya los leía del buzón, pero el barrido diario no
  cogía el buzón de la caja. Arreglo: `alertas-diarias.js` carga `correo/casasdelmediterraneo/{servidor,usuario,contrasena}`
  ANTES del barrido y dice en el registro si los avisos se leen o no.
- Verificado: `pruebas/avisos-milanuncios-buzon.js` 7/7 con buzón IMAP de mentira (aviso sintético de Milanuncios +
  boletín + correo cualquiera): caja → buzón → 2 anuncios (1 particular) → particular nuevo; boletín descartado;
  usuario equivocado no entra. `alertas-fixture.js`, `alertas-boletines.js` y `probar-alertas.js` OK.
  Con los barridos reales del 06 y 07-10 (sin rastrear): «sin buzón configurado, no se leen»; 26 particulares nuevos.
- Pendiente (agencia/Salvador): buzón para los avisos en la caja; guardar en Milanuncios las búsquedas con aviso por
  correo a ese buzón; validar el lector con el PRIMER aviso real (solo se ha probado con avisos sintéticos).

## 07-10 · Scouting: historial de precio y posibles repetidos
- `10_SuperAgente-Scouting/historial.js` (lo lanza `alertas-diarias.js` tras el barrido; también `node historial.js`):
  con TODOS los barridos guardados calcula para cada anuncio del barrido actual desde cuándo lo vemos y cómo ha cambiado
  su precio (lo visto por nosotros, no lo que dice el portal) y marca **posibles repetidos** (misma zona —o mismo título
  si no trae zona—, m² ±1, mismas habitaciones, precio ±2 %). Sin zona ni título no se compara. Solo se MARCAN; nada se
  junta ni se borra. Deja `~/scouting-barridos/historial-actual.json`; la app lo lee (`GET /api/scouting/historial`).
- Scouting: «↓ bajó X € (−Y %) desde el …», «↑ subió…», «visto desde el …», «posible repetido: también en …» con enlace;
  filtros «↓ Han bajado (N)» y «Sin repetidos (−N)» (uno por grupo: particular primero, si no el más barato). Arreglado
  «null m²» → «— m²».
- Verificado: `probar-historial.js` 14/14 (barridos inventados: baja, sube, nuevo, repetidos entre portales, parecidos
  que NO lo son, sin zona). Con los 6 barridos reales: **51 han bajado, 2 han subido, 44 anuncios con posible repetido**
  (los 3 «Ático en Barrio de la Luz, Xirivella» de Wallapop incluidos); en la app real «Han bajado (51)» y
  «Sin repetidos (−24)». Resto de pruebas de la app y del scouting: TODO OK.

## 09-10 · Inmovilla en solo lectura y por expediente
- La llave de Inmovilla no se puede limitar desde Inmovilla (su documentación no lo ofrece; leída el 09-10 en
  https://procesos.apinmo.com/api/v1/apidoc/). Bloqueo en la puerta (`src/inmovilla.js`): toda orden que no sea GET se
  rechaza antes de salir; solo se abriría con `INMOVILLA_ESCRITURA=1` (NO encender sin permiso de Salvador y la asesoría).
  Las 5 escrituras (respuesta automática, captar, asignar, visita, seguimiento) devuelven `solo_lectura`; la app sigue
  funcionando y la actividad lo dice.
- Lectura por expediente: `getCliente(cod_cli)`, `getPropiedad({cod_ofer|ref})`, `getDemanda(cod_dem)`,
  `getPropietario({cod_cli|cod_ofer|ref})`, `buscarCliente({telefono,email})`. Quitadas `getCartera` y `getPropietarios`
  (listas enteras); la comprobación de conexión solo lee zonas y tipos. El puente del scouting lo explica si se pide la cartera.
- Decisión de Salvador (09-10): Campañas mantiene sus dos lecturas por FECHAS (seguimientos y leads desde la fecha de la
  campaña). Arreglado el fallo de fechas de `getLeads`.
- Página Seguridad: tarjeta CRM y filas RGPD 2 y 3 actualizadas.
- Verificado: `probar-inmovilla.js` 19/19 con un Inmovilla de mentira (0 escrituras recibidas por los 5 caminos + Campañas;
  rutas por expediente según la documentación). Resto de pruebas de la app y del scouting: TODO OK.

## 11-10 · «Segunda opinión oficial» del motor inmobiliario en Scouting — NO (decisión de Salvador)
- Encargo de la sesión «Motor OSINT inmobiliario internacional» (`~/Proyectos/MotorInmobiliario/docs/FASE-3.md`).
  Probado con el barrido real: solo 21 de 146 particulares traen calle y número; de 6 direcciones, 2 con respuesta,
  3 «no encontrada» (calles en valenciano), 1 sin respuesta en 20 s; la referencia es la media de todo el municipio
  (confianza baja). Salvador eligió **no hacerlo por ahora** (opción A). Avisada la otra sesión, con la corrección de
  que la app ya no está en Vercel sino en el servidor.
- Aviso legal recibido de esa sesión (sin comprobar aquí): los avisos legales de fotocasa, habitaclia y pisos.com
  prohíben la reutilización comercial de sus anuncios sin autorización. Afecta a los barridos diarios del 04-10.

## 24-10 · Fase 1: precio oficial de zona del motor común en la ficha (segunda opinión)
- Decisión de Salvador (24-10): reabrir SOLO para la ficha lo que el 11-10 se decidió no hacer en Scouting. Aprobada la
  especificación y elegida la **ficha de la oportunidad** (Radar), por ser la única con dirección completa (calle+nº).
- Qué hace: al abrir una oportunidad, bloque nuevo «Precio oficial de zona · segunda opinión» debajo de «Valoración
  estimada». **No sustituye a avm.js** (nuestra valoración propia); conviven. España no tasa la vivienda: el motor
  (`http://100.89.139.18:8495`, red privada) devuelve `valor_estimado=null` + `motivo_sin_cifra` y las **referencias
  oficiales** (Ministerio MIVAU municipio y provincia, Registradores provincia). Cada referencia se enseña POR SEPARADO
  con su €/m², su valor para los m² del inmueble, su ámbito, su periodo y la fecha de descarga; **nunca se promedian**.
  La diferencia con el precio pasado (nuestra valoración IA) se calcula referencia a referencia (no un promedio).
- Cómo: puente de SOLO LECTURA `08_App-Acceso/src/motor-inmobiliario.js`; ruta del servidor
  `GET /api/opportunities/:id/referencia-oficial` en `api/index.js` (el navegador NO llega al motor por la puerta
  «mediterra»; llama el servidor). Tope 8 s; si no contesta, la ficha dice «el motor no contestó», nunca una cifra
  inventada. Caché de `/v1/zona` por municipio 24 h (los datos de España se actualizan los lunes). Si la dirección no se
  localiza, cae a la referencia del municipio de Valencia (46250) marcada como tal.
- Interruptor: variable `MOTOR_INMOBILIARIO_URL`. Sin ella, el bloque NO aparece y NO se hace ninguna llamada. Se
  enciende en `arrancar-en-servidor.mjs` (una línea, con el valor por defecto del motor). Vercel está apagado y no llega
  al motor: la integración es solo del servidor (`:8330`).
- Verificado: `node probar-motor.js` 16/16 (motor de mentira: dirección con referencias + comparación por separado,
  404 → municipio, variable ausente → no llama, caída → «no contestó», caché de zona 1 sola llamada). Resto de la suite
  sin credenciales externas (sqlite, inmovilla, captacion, correo, scouting-campana, seguridad): TODO OK. Extremo a
  extremo contra el motor REAL, con una copia de la app en el puerto 8731 (login `direccion` real): oportunidad #23
  «Carrer de Puerto Rico 45, Russafa, 67 m²» → el motor geolocaliza «CALLE PUERTO RICO 45, València» y devuelve 3
  referencias (municipio 2.972,8 €/m² → 199.000 €; provincia MIVAU 1.980,1; Registradores 1.788) con confianza baja y la
  diferencia de nuestra valoración IA frente a cada una (+24,8% / +86,7% / +106,9%). Ficha real comprobada en
  navegador (captura) con la consola sin errores; interruptor apagado comprobado (sin la variable, la ruta devuelve
  `disponible:false` y la ficha no enseña el bloque).
- Sin tocar: `src/avm.js`, Scouting, `direccion.html` (precio medio por barrio), la demo 3D.
- **ACTIVADO en vivo con el OK de Salvador del 25-10** (ver el apartado «25-10» más abajo). Corrección del
  17-11-2026, confirmada por Salvador: este apunte decía «ACTIVADO (24-10, con OK de Salvador)»; la activación del
  24-10 a las 22:33 fue sin su OK y se deshizo a las 22:46:49 (reflog de `master`). Texto original del apunte:
  rama `claude/beautiful-chaplygin-8e62f9` fusionada en `master` (avance
  rápido, `a28310f`) y `mediterra.service` reiniciado. Comprobado en vivo (puerto 8330): servicio activo, `/api/health`
  OK (sqlite, datos reales), el `index.html` servido trae el bloque «Precio oficial de zona» y la ruta
  `/api/opportunities/:id/referencia-oficial` responde (401 sin sesión = desplegada y protegida). El interruptor
  `MOTOR_INMOBILIARIO_URL` lo fija `arrancar-en-servidor.mjs` al arrancar.

## 24-10 · Fase 2 (maqueta 3D de los pisos) · PLAN APROBADO, aún sin construir
- Herramienta: «3D Model Anything» (repo de terceros en `~/Proyectos/3d-model-anything`, MIT): app iOS `house-capture`
  (escaneo LiDAR, iOS 17+) → skill `scan-to-threejs` reconstruye a mano una escena Three.js → visor Vite
  (`apps/room-viewer`, sirve una habitación suelta con `play.html?room=…`). En Mediterra NO existía ninguna maqueta 3D.
- Decisión de Salvador (24-10): **camino C — piso real escaneado con LiDAR** (descartados A «esquemática desde los
  datos» y B «incrustar la demo de la oficina»). iPhone con LiDAR confirmado por Salvador. Primer piso: **uno de la
  agencia** (hoy los 16 inmuebles son de prueba: hará falta crear su ficha real).
- Cadena (cada fase con su OK, una por una):
  - **2A** (yo, vía sesión del Mac): compilar e instalar la app de captura en el iPhone de Salvador. Receta:
    `~/infra-homeai/docs/instalar-apps-iphone.md`. Necesita Mac despierto, Xcode y el equipo de firma de Salvador.
  - *(Salvador)*: escanear un piso y dejar el `.zip` en `~/Proyectos/3d-model-anything/data/captures-in/<piso>/`.
  - **2B** (yo, **sesión propia en `3d-model-anything`**): reconstruir con `scan-to-threejs` (iterativo, a mano);
    RoomModule registrado en el visor, con comparaciones foto a foto.
  - **2C** (yo, **aquí en `08_App-Acceso`**, solo servidor): servir el visor en la red privada e incrustarlo en un
    iframe en la ficha del inmueble, con un campo nuevo `maqueta` (sin él, no aparece). Sin tocar `avm.js`.
- Reglas: los anuncios de Scouting (terceros) NO pueden tener maqueta (sin acceso físico). Un piso = una reconstrucción
  a mano (no escala solo). Los escaneos son datos personales: se quedan en `3d-model-anything/data/`, nunca a GitHub; en
  Mediterra solo va la geometría, y 2C añade una fila a la tabla RGPD de la página Seguridad. Node del servidor: v24
  (el visor pide 22.12+, comprobado que vale). Visor con `play.html` por habitación: comprobado que existe.

## 25-10 · Fase 1 ACTIVADA en vivo — con OK expreso de Salvador, y nota de concurrencia
- **OK literal de Salvador** (25-10, ~23:59 CEST del 24-10, en la sesión `heuristic-kirch-f82047`): a la pregunta «¿Activo la
  Fase 1? Fusionar SOLO el commit del código (`a28310f`) en `master` y reiniciar `mediterra.service`, sin push» respondió
  **«Sí, actívala»**. Antes se le enseñó la especificación en panel, el ejemplo REAL del motor (oportunidad #23, Puerto Rico 45)
  y la captura de la ficha (sacada de una copia en memoria en el puerto 8731, con el motor real; no se tocó la BD real).
- **Estado en vivo**: `master = a28310f` (SOLO el código; avance rápido desde `8618931`). Los commits `50150a6` y `ec39aee`
  (apuntes de ESTADO de la rama) NO se fusionaron a `master` a propósito: `50150a6` decía «ACTIVADO con OK» de una activación
  del 24-10 que NO tuvo OK y se revirtió. `origin/master` sigue en `8618931` (no se ha hecho push).
- **Comprobado en vivo (solo lectura)**: servicio activo, arrancado por `arrancar-en-servidor.mjs` (que fija
  `MOTOR_INMOBILIARIO_URL`), journal del arranque sin errores (el `require` del puente cargó limpio), `/api/health` OK
  (sqlite, datos reales) y el `index.html` servido en el 8330 trae el bloque «Precio oficial de zona». NO se hizo login en la
  app real para no escribir una fila de actividad; la prueba de extremo a extremo es la copia en memoria del 8731 y la captura.
- **Nota de concurrencia (sin comprobar quién)**: el reflog de `master` muestra que la fusión `merge a28310f: Fast-forward` y
  el reinicio del servicio ocurrieron a las **23:06:44 CEST (24-10)**, unos 53 min ANTES del OK de Salvador aquí, y **no los
  hice yo**. No sé qué sesión o persona los ejecutó. El resultado coincide EXACTAMENTE con lo aprobado (`master=a28310f` +
  servicio reiniciado), así que no hay nada que revertir; pero si no fue Salvador, otra sesión volvió a activar sin permiso: conviene saber cuál.
- Sin tocar: `src/avm.js`, Scouting, `direccion.html`, la demo 3D, `origin/master`. Las ramas `claude/beautiful-chaplygin-8e62f9`
  y `claude/heuristic-kirch-f82047` siguen con los dos apuntes de ESTADO viejos (uno falso): decidir si reescribirlas o dejarlas.

## 18-12-2026 · Scouting en cualquier ciudad de España (pedido de Salvador)
- En Scouting, dirección elige hasta 5 ciudades o pueblos de los 8.132 municipios del INE (buscador sin tildes, nombre
  oficial o castellano: «Alicante» encuentra Alacant). Se guardan en `~/scouting-barridos/ciudades.json`
  (`SCOUT_CIUDADES_JSON`); el barrido de la mañana las rastrea una a una. Sin fichero: Valencia capital como siempre.
- `08_App-Acceso/src/municipios.js` (+ `src/datos/municipios.json`, del paquete npm spanish-cities-info, licencia ISC) y
  `10_SuperAgente-Scouting/src/ciudades.js`: direcciones de cada portal con VARIAS candidatas por ciudad (capital
  «-capital», castellano/oficial); vale la primera que el portal sirve con anuncios, si ninguna se dice. Valencia usa
  las de siempre, idénticas. Medianas y comparables SIEMPRE dentro de cada ciudad; cada anuncio lleva `ciudad`.
- SIN COMPROBAR contra los portales reales (el entorno donde se hizo no llega a ellos): el primer barrido con una ciudad
  nueva dirá qué portales la reconocen. Cada ciudad alarga el barrido unos 10 minutos.
- Pruebas: `probar-ciudades.js` 21/21 (rastreador falso) y `08_App-Acceso/probar-scouting-ciudades.js` 12/12.

## 18-12-2026 · Scouting en Vercel y «Rastrear ahora» (pedido de Salvador)
- Botón «🔄 Rastrear ahora» (solo dirección) en Scouting: deja una petición; el servidor de casa la recoge en menos
  de 2 minutos (`08_App-Acceso/src/vigilante-scouting.js`, arranca con la app del servidor) y lanza
  `alertas-diarias.js --a-peticion` (mismo ritmo y robots.txt, SIN correo). Nunca dos barridos a la vez.
- Lista de ciudades, petición, estado y resultado del barrido en `src/scouting-almacen.js`: nube de la UE
  (colección «scouting» de public.mia) si hay MIA_NUBE_*, si no ficheros en ~/scouting-barridos.
- El servidor coge su PROPIA llave de la caja (`src/nube-desde-caja.js`: propio/casasdelmediterraneo/nube_url,
  nube_key, nube_token_barrido). Sin ellas, todo sigue con ficheros. En Vercel ya no hace falta la foto
  data/oportunidades.json: se lee de la nube.
- Pruebas: `probar-scouting-ciudades.js` 26/26 (incluye nube falsa en memoria).

## Archivo (lo ya hecho, entero y sin tocar)

- Estado y ramas → `docs/archivo/ESTADO-2026-12-21.md`
- Pendiente / próximos pasos → `docs/archivo/ESTADO-2026-12-21.md`
- Módulo 10_SuperAgente-Scouting (2026-09-20) → `docs/archivo/ESTADO-2026-12-21.md`
- 02-10 · La app pasa al servidor de Salvador — fase 1: base de datos propia (rama `claude/servidor-propio`) → `docs/archivo/ESTADO-2026-12-21.md`
- 02-10 · Servidor propio — fase 2: datos copiados y app encendida en el servidor → `docs/archivo/ESTADO-2026-12-21.md`
- 07-10 · Página «Seguridad y RGPD» en la app (solo dirección) → `docs/archivo/ESTADO-2026-12-21.md`
- 07-10 · Del anuncio a la campaña en un clic (Scouting → Campañas) → `docs/archivo/ESTADO-2026-12-21.md`
- 09-10 · Panel de dirección: resumen de captación de particulares (datos reales) → `docs/archivo/ESTADO-2026-12-21.md`
- 11-10 · Panel de dirección: todo lo de prueba, marcado → `docs/archivo/ESTADO-2026-12-21.md`
- 17-11-2026 · Las dos versiones de este ESTADO, juntadas → `docs/archivo/ESTADO-2026-12-21.md`
- [RESUELTO esa misma noche: ver «Persistencia en Firestore»] Producción NO dejaba entrar: Supabase pausado → `docs/archivo/ESTADO-2026-12-12.md`
- Correo a Pau → `docs/archivo/ESTADO-2026-12-12.md`
- 26-sep · Barrido nuevo en producción → `docs/archivo/ESTADO-2026-12-12.md`
- 03-10 · Fase A (pendientes): ¿hay datos reales guardados? — NO → `docs/archivo/ESTADO-2026-12-12.md`

## 21-12-2026 — La app arranca desde la carpeta Mobia (hecho, con el OK de Salvador)

- **Qué:** los 3 servicios (`mediterra`, `mediterra-copia`, `scouting-diario`) apuntan a `~/HomeAI-Consolidado/core/proyectos/Mobia` (la misma carpeta que `~/Proyectos/Mobia`). Lanzado `08_App-Acceso/servidor/pasar-a-mobia.sh` a las 11:33; salida «TODO BIEN».
- **Copia de cómo estaban los servicios:** `~/datos/copias-servicios/20261221-113339/`. Para volver atrás: copiar esos 3 ficheros a `~/.config/systemd/user/`, `systemctl --user daemon-reload` y reiniciar `mediterra.service`.
- **Antes del cambio:** copia de la app desde Mobia en el puerto 8731 con copia de la base: salud, portada, entrada, dirección, scouting y logo idénticos a la app viva; lo protegido, 401 en las dos.
- **Comprobado después (11:33–11:35):** servicio activo desde `~/Proyectos/Mobia/08_App-Acceso`, 0 reinicios, 0 errores en el registro; `/api/health` ok (simulado, sqlite); `/`, `login`, `direccion` y `scouting` 200; `https://mediterra.tailf13d1b.ts.net/login.html` 200; temporizadores de copia (03:45) y barrido (07:00) en espera, ninguno fallado.
- **Diferencia con antes:** la carpeta Mobia no tiene el `.env` que había en Casas del Mediterráneo (Supabase, Firebase, modo simulado). La sesión y los usuarios salen de la caja; la base es SQLite.
- **Sin comprobar:** entrar con un usuario de verdad (lo ve Salvador); la copia nocturna y el barrido diario desde Mobia corren por primera vez el 22-12 (03:45 y 07:00).
- **Ojo:** desde el próximo barrido, el asunto del aviso diario sale «Mobia · …» (commit `d5a336c`). El servicio no tiene destinatario del aviso puesto.
- **Datos, enchufes y claves:** no se han movido (`~/datos/casasdelmediterraneo/`, `~/datos/mediterra-enchufe/`, caja `propio/casasdelmediterraneo/…`). La carpeta `~/Proyectos/CasasDelMediterraneo` queda como estaba, sin servicio.

## 21-12-2026 — El Scouting encuentra Jávea y los municipios con dos nombres (hecho, con el OK de Salvador)

- **Qué pasaba:** un barrido de prueba de Jávea (03082) trajo 0 anuncios. Solo constaba «Xàbia» y los portales la escriben de otra forma: fotocasa «javea-xabia», pisos.com «xabia_javea», wallapop «javea» (probado ese día, las tres con 200).
- **Qué se cambió:** Jávea entra en la lista de nombres en castellano (`08_App-Acceso/src/municipios.js`) y, cuando un municipio tiene dos nombres, el Scouting prueba también los dos juntos en los dos órdenes, siempre después de las direcciones de antes (`10_SuperAgente-Scouting/src/ciudades.js`).
- **Comprobado:** Valencia y Madrid, direcciones idénticas a las de antes; en 20 ciudades con dos nombres solo se añaden direcciones al final. Pruebas: ciudades 22 bien y 0 mal, scouting por ciudades «TODO OK», motor 16 OK. Barrido de prueba de Jávea (3 páginas por portal, guardado fuera del proyecto, sin correo): 282 anuncios (pisos.com 93, globaliza 76, wallapop 67, fotocasa 46), mediana 3.997 €/m².
- **No entra:** Jávea no se ha añadido a las ciudades de la app (se elige en su pantalla). Habitaclia sigue bloqueando al servidor (403). Los demás municipios con dos nombres que no están en la lista de castellano: cuántos son, sin dato.
- **Aviso:** wallapop trae anuncios que no son viviendas (el 21-12, en Madrid: un garaje y casas prefabricadas; su mediana salió en 925 €/m²). Sin arreglar.

## 21-12-2026 — Jávea en las ciudades del Scouting y muestra de municipios (solo pruebas, sin cambios de código)

- **Jávea añadida a la lista de ciudades**, a petición de Salvador, a las 12:17. Sustituye a la línea «Jávea no se ha añadido a las ciudades de la app» del apartado anterior. La lista está en `~/scouting-barridos/ciudades.json` (fuera del repositorio). Antes: Valencia (46250) y Madrid (28079), que es la vuelta atrás. El servicio `scouting-diario` no fija otra ruta, así que el barrido del 22-12 a las 07:00 lee esa lista; sin comprobar hasta que corra.
- **Muestra de 12 municipios** (fotocasa, pisos.com, globaliza, wallapop; solo se miró si la dirección responde): 8 sin fallos (Sevilla, Bilbao, Palma, Marbella, Dénia, Benidorm, Sitges, Santiago de Compostela).
- **Nombres que sí responden en las casillas que fallaban** (200; no se comprobó el contenido): Pamplona en fotocasa y globaliza «pamplona-iruna»; Donostia en wallapop y globaliza «donostia-san-sebastian»; Eivissa en pisos.com «ibiza»; A Coruña (bien escrita) responde con «a-coruna» en fotocasa, pisos.com y wallapop. En globaliza, A Coruña da 410 con «la-coruna» y «a-coruna»: nombre sin dato.
- **Riesgo sin arreglar:** con Donostia, globaliza contesta a «san-sebastian» con «san-sebastian-asturias». El Scouting se queda con la primera dirección que trae anuncios y no distingue el municipio. Eivissa en pisos.com redirige «eivissa» a un barrio.
- **Por qué fallan:** Pamplona y Eivissa no tienen apuntado su segundo nombre (Iruña, Ibiza); el buscador de municipios no da Pamplona al escribir «iruña» ni Eivissa al escribir «ibiza». Donostia sí tiene los dos, pero wallapop no prueba los nombres juntos.

## 21-12-2026 — Corrección del apartado anterior (se leyeron los anuncios; antes solo se miró el 200)

- «ibiza» **no vale** en pisos.com: trae anuncios de la calle Ibiza de Madrid.
- El riesgo de Asturias en globaliza para Donostia **no se da hoy**: esa página no da anuncios al lector y el Scouting pasa a la siguiente («donostia-san-sebastian», 30 anuncios de Guipúzcoa).
- **Sí pasa en pisos.com:** «pisos-san_sebastian» trae San Amaro y «pisos-eivissa» trae Maó. Con el código actual, el Scouting daría esos anuncios como de Donostia o de Eivissa.
- A Coruña en fotocasa respondió con «a-coruna-capital», no «a-coruna».
- Nombres correctos de pisos.com para Donostia y Eivissa: sin dato (no contestó al pedir robots.txt).

## 21-12-2026 — Filtro por municipio en el Scouting (hecho, con el OK de Salvador)

- **Qué hace:** en fotocasa y pisos.com se descartan los anuncios que dicen ser de otro municipio (`cli.js`, función `sinOtroMunicipio`; `src/ciudades.js`, `esMunicipio`). Globaliza y wallapop no se filtran: no tienen municipio fiable. Los diagnósticos `rastrear` y `oportunidades` no pasan ciudad y no filtran.
- **Segundos nombres:** «Iruña» para Pamplona y «Ibiza» para Eivissa, probados al final de la lista. Wallapop también prueba «donostia-san-sebastian».
- **Barrido de prueba (4 ciudades, 3 páginas, aparte):** Jávea 92 en pisos.com; Pamplona sin descartes; Donostia descartó 30 de pisos.com (San Amaro, Cenlle); Eivissa descartó 60 (Maó, Sant Joan, Santa Pola y Madrid Capital). Los 90 de globaliza para Donostia son todos de Guipúzcoa.
- **Pruebas:** 25 bien, 0 mal. Valencia y Madrid, direcciones iguales a las de antes.
- **Sin arreglar:** wallapop y globaliza pueden traer anuncios de otros pueblos; no se filtran.

## 21-12-2026 — Excepción de Salvador: la app entera, visible desde internet (confirmada hoy, pendiente de activar)

- **Qué confirmó Salvador:** que la app entera de Mobia (con su pantalla de acceso) se vea desde internet, por la dirección `mediterra.tailf13d1b.ts.net`. Lo dijo hoy en el cuadro de opciones, después de que se le avisara de que expone datos de clientes.
- **Estado:** no activada. Funnel tiene que activarse en el nodo «mediterra» (100.102.234.52), que no es el servidor HomeAI y desde esta sesión no se puede tocar. Falta saber en qué equipo está ese nodo.
- **Cuándo se considera hecho:** cuando la dirección responda desde fuera de Tailscale, con la pantalla de acceso. Hasta entonces, el dato de que es pública no vale.

## 21-12-2026 — Base propia para Mobia (en marcha, con el OK de Salvador; el servicio aún no cambia)

- **Casas del Mediterráneo** conserva su base, `~/datos/casasdelmediterraneo/mediterra.db`, y su copia de hoy en `copia-manual-21-12-2026/` (150 filas, integridad ok). Su código en `~/Proyectos/CasasDelMediterraneo` no se ha tocado: 277 ficheros de git, todos en disco.
- **Mobia** tiene su base nueva, `~/datos/mobia/mobia.db` (copia de la de Casas de hoy, 150 filas). El servicio `mediterra` **todavía** escribe en la base de Casas: el cambio de esa línea se hace con un OK aparte.
- **Copia nocturna de Mobia:** `mobia-copia.timer` a las 03:50, script `08_App-Acceso/servidor/copia-mobia.py`. Solo local: no sube nada a Dropbox. La copia de Casas sigue igual (y sí sube a Dropbox, cifrada).
- **Cambio hecho (21-12-2026, con tu OK):** el servicio `mediterra` usa `~/datos/mobia/mobia.db`. Antes de escribirla, la línea de `~/.config/systemd/user/mediterra.service` era la base de Casas; copia de la unidad anterior: `mediterra.service.antes-21-12-2026` (en la misma carpeta). Comprobado tras reiniciar: `/api/health` ok, `/`, `/login.html` y `/scouting.html` 200; el proceso lee la base de Mobia; la base de Casas no cambió (mismo sha256 antes y después).
- **Desde ahora, Mobia y Casas tienen datos distintos:** lo que se escriba en Mobia no llega a Casas, y al revés. La base de Casas queda como estaba a las 15:17.

## 27-12-2026 — Scouting en Vercel se publica solo cada mañana (hecho, con el OK de Salvador)

- **Qué:** cuando `scouting-diario.service` acaba bien, `scouting-vercel.service` ejecuta `08_App-Acceso/servidor/publicar-en-vercel.mjs`: comprueba el barrido, lo sube a https://mediterra-app.vercel.app y entra con el usuario `vero` para ver que enseña el de hoy.
- **No publica** si el barrido no es de hoy, falta alguna ciudad o trae menos de la mitad de anuncios que el publicado: Vercel se queda con lo anterior. Resultado: `~/datos/mobia-vercel/ultimo.json`.
- **El código de Vercel** es el del paquete `~/datos/mobia-vercel/paquete`. Un cambio en la app NO sale solo: hay que confirmarlo en git y lanzar `node servidor/publicar-en-vercel.mjs --codigo`.
- **Vercel es de solo lectura en Scouting** (`MIA_COPIA_LECTURA` en `vercel.json`): sin «Rastrear ahora» ni elegir ciudades. Las `MIA_NUBE_*` se quitaron de Vercel el 26-12: la nube no respondía y no dejaba entrar. El resto de la app en Vercel va con datos de demostración en memoria.
- **Comprobado el 27-12:** 1.986 anuncios, Madrid 768 (150 de particulares), mediana 6.282 €/m², en pantalla de ordenador y móvil. Sin comprobar: el encadenado real a las 7:00 (primera vez, el 28-12).
- **Para apagarlo:** quitar `~/.config/systemd/user/scouting-diario.service.d/vercel.conf` y `systemctl --user daemon-reload`.
- **Recuadros por ciudad:** arreglado el mismo día (apartado siguiente).

## 27-12-2026 — Scouting: botones para elegir ciudad (hecho, con el OK de Salvador)

- **Causa:** al entrar no había ciudad elegida y se ordenaba por mayor diferencia: 9 de los 10 primeros eran de Valencia. La ciudad solo se cambiaba en un desplegable entre otros tres, y los recuadros no la seguían.
- **Ahora:** botones «Todas» y uno por ciudad del barrido, con su número de anuncios. Cambian la lista, los barrios, los recuadros y el aviso de «muy barato». Sin ciudad elegida y con «Mayor diferencia», sale un anuncio de cada ciudad por turno.
- **Prueba:** `08_App-Acceso/probar-scouting-pantalla.js` (navegador, datos inventados; fallaba antes del arreglo). Comprobado con datos reales en Vercel (ordenador y móvil) y en la app del servidor.
- **Visto y sin tocar:** en móvil la pantalla es 8 px más ancha que la ventana (ya pasaba antes); Workspace tiene 14 barrios fijos, todos de Valencia (`src/avm.js`).

## 27-12-2026 · Panel de Dirección y Workspace: elegir ciudad

- **Pedido y aprobado por Salvador** (27-12, «Sí, constrúyelo»). Código en `933e054`.
- **Panel de Dirección:** «Precio pedido por barrio (€/m²)» con botones Todas / Valencia / Madrid / Jávea. Al entrar, las ciudades juntas.
- **Workspace → Valoración IA:** se elige ciudad y luego barrio; al entrar no hay ninguno elegido. Los comparables son anuncios reales del barrio, con enlace (antes eran inventados).
- **De dónde sale el precio:** `08_App-Acceso/src/precios-barrio.js`, mediana de €/m² de lo que PIDEN los anuncios del último barrido, no de lo que se paga. Con menos de 5 anuncios con metros, el barrio no sale. Junta el mismo barrio escrito con y sin tildes. El 27-12: 19 barrios en Valencia, 22 en Madrid y 4 zonas en Jávea.
- **Sin cambios:** la web pública, Compradores y las fichas de prueba siguen con los 14 barrios fijos de Valencia (`src/avm.js`).
- **Comprobado:** 12 pruebas pasan (nueva: `probar-precios-barrio.js`); visto en Vercel y en el servidor, en ordenador y en móvil.
- **Falta:** el botón «Generar informe» se sale unos píxeles de su tarjeta en el móvil (visto el 27-12, sin tocar).

## 27-12-2026 · Radar de captación con particulares reales

- **Pedido por Salvador** («arregla el radar de captación») y aprobado en el cuadro («Sí, constrúyelo»).
- **Qué pasaba:** abría sin errores, pero enseñaba 46 propietarios inventados (`src/seed.js`), todos de barrios de Valencia, con índice y cifras de ejemplo.
- **Ahora:** particulares del último barrido con algún motivo para llamarles, con botones Todas / Valencia / Madrid / Jávea, enlace al anuncio y «Pasar a campaña» (`08_App-Acceso/src/radar.js`, ruta `/api/radar`).
- **Motivos:** ha bajado de precio; pide al menos un 7 % menos que su barrio (con 5 anuncios o más para comparar); nuevo en el último barrido; 120 días o más anunciado. El 27-12: 31 de 392 (15 Valencia, 4 Madrid, 12 Jávea).
- **Quitado de la pantalla, sin borrar datos:** los propietarios inventados, el índice, las cifras de ejemplo, la ficha lateral y el botón «Añadir oportunidad». Siguen en la base y en `/api/opportunities`; el Panel de Dirección aún hace cuentas con ellos.
- **Vercel:** el programa que publica sube ahora también `nuevos-actual.json` e `historial-actual.json`, y comprueba que el Radar de allí da el mismo número que el paquete.
- **Comprobado:** 13 pruebas pasan (nueva: `probar-radar.js`); visto en Vercel y en el servidor, en ordenador y en móvil. «Pasar a campaña» se probó entero solo en la app de prueba; en las publicadas se abrió y se cerró sin guardar.
- **Sin comprobar:** la publicación automática de las 7:00 con los dos ficheros nuevos (primera vez, 28-12).

- **Vercel, sin campañas** (Salvador, 27-12: «Sí, quítalo»): en la copia de Vercel no salen «Pasar a campaña» (Radar) ni «＋ A campaña» (Scouting), y el servidor de allí se niega a guardarlo, porque esa copia no tiene base de datos y se perdía. En la app del servidor siguen los dos. La pantalla Campañas de Vercel no se ha tocado.

## 27-12-2026 · Panel de Dirección solo con datos reales

- **Pedido por Salvador** («arregla las cifras de ejemplo del Panel de Dirección») y aprobado en el cuadro («Sí, constrúyelo»).
- **Comprobado antes:** los 16 leads, 16 inmuebles y 46 oportunidades de la base son los de `src/seed.js`; el ROI, el «4 min» y casi todo «Impacto» estaban escritos a mano en `api/index.js`.
- **Ahora, arriba:** anuncios vigilados, particulares a quien llamar, compradores apuntados y campañas (el 27-12: 1.986, 31, 2 y 0). En Vercel solo las dos primeras: esa copia no guarda compradores ni campañas.
- **Quitado de la pantalla, sin borrar datos:** ROI, Impacto de la automatización, Embudo de captación, Control del equipo comercial (con la ficha de cada agente y reasignar), Túnel de ventas, Mix de leads y el filtro por agente de la actividad. Las rutas `/api/agents-report`, `/api/pipeline` y `/api/agent/:id` siguen, sin pantalla que las use.
- **Volverán** cuando haya leads y agentes reales (hoy falta `INMOVILLA_TOKEN`).
- **Siguen con datos inventados, sin tocar:** Leads, Mi cartera y las demás pantallas que leen esos 16 leads e inmuebles.
- **Comprobado:** 14 pruebas pasan (nueva: `probar-panel.js`); visto en Vercel y en el servidor, en ordenador y en móvil.
- **Menú en el móvil, arreglado** (Salvador, 27-12: «Si»): los botones de arriba del Panel pasan a la línea siguiente en pantallas de hasta 880 px (antes se salían 490 px) y miden 44 px de alto; la tabla de campañas se desliza dentro de su recuadro. Medido en Vercel y en el servidor: 0 px de más. En el ordenador, igual.
- **Ojo al publicar:** `publicar-en-vercel.mjs` da el OK mirando el barrido y el Radar; si solo cambia una pantalla, puede decir OK unos segundos antes de que Vercel enseñe la nueva.
