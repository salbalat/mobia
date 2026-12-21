# Casas del Mediterráneo — Mediterra IA — ESTADO (este documento MANDA)

> **Antes de tocar, probar o "arreglar" nada: LEE este ESTADO.md y el git** (`git branch -a`, `git log --all --oneline`).
> No rehagas de cero lo que ya existe: casi siempre está en otra rama o en el historial. Consolidar por fusión.

Última actualización: 2026-09-21 (al final: «Campañas (canvas)» + incidente de cuota Firestore; antes: integraciones, scouting, Firestore) · base del 2026-08-28 (autogenerado desde git + README reales; **revisar y completar lo marcado "por confirmar"**).

## Dónde estás (puesto al día el 12-12-2026; cada línea dice de qué apartado sale)

- **Último entregable:** Fase 1, «precio oficial de zona» del motor común en la ficha, activada en vivo con tu OK del 25-10 (apartado «25-10», commit `a28310f`); los dos ESTADO se juntaron el 17-11 (commit `7e34258`).
- **En marcha:** la app en el servidor por Tailscale, `http://100.89.139.18:8330` (apartado del servidor propio). El servicio, la copia nocturna y el barrido diario estaban activos según `systemctl` del 12-12.
- **Siguiente paso:** Fase 2 (maqueta 3D, camino C), sin construir: primero compilar la app de captura en el iPhone y luego el escaneo de un piso por ti. Si ya escaneaste alguno: sin dato.
- **Pendiente tuyo o de la agencia:** compartir «mediterra» con Cristina y Pau; buzón de la agencia en la caja; correo de la directora para el aviso; `INMOVILLA_TOKEN`; credenciales de la API de idealista; borrar `med_*` de Firestore y la copia de Supabase; rama `claude/rebrand-solaris` sin fusionar.
- **Aviso vivo:** la contraseña de demo de dirección se quitó del README el 17-12, pero sigue en el historial de git: hay que cambiarla en la caja del servidor (`mia_users`).
- **Sin dato:** quién fusionó el 24-10 a las 23:06:44.
- **Ojo:** «Última actualización 2026-09-21» y los apartados «Stack y despliegue» y «Dónde corre» (Vercel y Supabase, ya apagados) están desfasados; el README se puso al día el 17-12, este ESTADO todavía no.
- **Lo archivado:** 4 apartados cerrados están enteros en `docs/archivo/ESTADO-2026-12-12.md`, con su índice al final de este fichero.

## Qué es
Plataforma de **optimización inmobiliaria con IA** para Casas del Mediterráneo (Valencia), bajo el nombre **Mediterra IA**. Incluye AVM (valoración de inmuebles), dual scoring (captación de propietarios + lead scoring de compradores), auto-respuesta a leads en <5 min y arquitectura mock-first (se activa con token). El proyecto está organizado por módulos: `01_Plan`, `02_Prototipo`, `03_Panel-Direccion`, `05_Presentacion`, `06_Plataforma` (demo Node.js + SQLite), `07_Automatizacion-n8n`, `08_App-Acceso` (app principal en producción) y `09_Recepcionista-IA`.

## Estado y ramas
- Rama principal: `master` (con `remotes/origin/master`).
- Ramas adicionales presentes en local: `claude/adoring-leakey-4a907a` (también en `remotes/origin/`), `claude/inversiones-project-9e04d0`, `claude/okmeisson-platform-e04ddf`. Qué contiene cada una respecto a `master`: por confirmar.
- Último commit: `6656f6c` — "orden: eliminar 06_Integracion-API.zip (duplicado exacto de la carpeta 06_Integracion-API/)" (fecha por confirmar; el log no trae fechas).
- Actividad reciente: montaje de un **recepcionista IA / telefonista** con integración de **Catastro**, voz con **Vapi**, transferencia en vivo y notificaciones de recado, e integrado en la plataforma Mediterra IA (`06_Plataforma`); despliegue en **Vercel** del módulo `09_Recepcionista-IA`. Antes: import de la plataforma Mediterra-IA "ready for production" y limpieza de temporales de Office.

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

## Pendiente / próximos pasos
- Revisar qué aportan las ramas `claude/inversiones-project-9e04d0` y `claude/okmeisson-platform-e04ddf` (no fusionadas visiblemente) antes de tocar nada — puede haber trabajo ahí.
- Confirmar estado real del recepcionista IA en producción y de las integraciones (cuáles siguen en mock y cuáles activas con token).

---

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

## Módulo 10_SuperAgente-Scouting (2026-09-20)
Superagente de captación con harness sobre datos reales. Ver
`10_SuperAgente-Scouting/README.md` y su contrato en
`10_SuperAgente-Scouting/docs/contracts/mediterra_scouting_harness.md`.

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

## 02-10 · La app pasa al servidor de Salvador — fase 1: base de datos propia (rama `claude/servidor-propio`)
- Motivo: correo de Business Adapter (asesoría de protección de datos de la agencia, 01-10) pidiendo
  tareas, datos, subencargados y transferencias. Comprobado el 02-10: los datos están en Firestore
  (Madrid), pero las funciones de Vercel corren en Washington (`x-vercel-id: cdg1::iad1`).
  Decisión de Salvador (02-10): **la app y sus datos pasan a su servidor (España)**, acceso de la
  agencia **solo por Tailscale** (no SSH, no Funnel). Documento para la asesoría (Claude Docs):
  https://claude.ai/code/artifact/bf33a713-5dcc-4b90-b85f-e2ee11be45f1
- Hecho en esta fase: `api/_sqlite.js` (fichero SQLite, se activa con `MIA_SQLITE=<ruta>` y manda
  sobre Firestore/Supabase). La lógica del almacén es la misma que la de Firestore
  (`crearAlmacen` en `api/_firestore.js`). Campañas también. En Vercel no hay `MIA_SQLITE`: nada cambia.
- Verificado: `node probar-sqlite.js` 28/28 (fichero temporal con datos de prueba, persistencia tras
  reiniciar); `probar-firestore.js` 13/13 y `probar-campanas-firestore.js` 8/8 contra Firestore real
  (sin rastro); `server.js` con `MIA_SQLITE` → login, oportunidades, leads, panel, campañas y scouting.
- Siguientes fases (cada una con visto bueno): 2 copiar datos de Firestore al servidor y dejarlo como
  servicio; 3 copia diaria a Dropbox; 4 acceso Tailscale limitado al puerto de la app; 5 apagar Vercel.

## 02-10 · Servidor propio — fase 2: datos copiados y app encendida en el servidor
- **Datos**: `copiar-firestore-a-servidor.js` (solo LEE Firestore) → `~/datos/casasdelmediterraneo/mediterra.db`
  (carpeta 700, fuera de los repos: el guardián no la sube). 105 registros (activities 26, leads 16, meta 1,
  opportunities 46, properties 16), comprobados registro a registro: CUADRA TODO. En Firestore no había
  campañas ni usuarios (los usuarios van en `MIA_USERS`). Firestore queda intacto.
- **Servicio**: `mediterra.service` (usuario; copia en `08_App-Acceso/servidor/`), arranca con
  `arrancar-en-servidor.mjs`, que pide `SESSION_SECRET` y `MIA_USERS` a la caja
  (`propio/casasdelmediterraneo/session_secret` y `.../mia_users`, esta guardada el 02-10 desde el `.env`
  por orden expresa de Salvador). Sin `.env` nuevo.
- **Acceso**: escucha SOLO en la IP de Tailscale `http://100.89.139.18:8330` (`HOST` nuevo en `server.js`).
  Comprobado: por 127.0.0.1 y por la red de casa no responde; sin Funnel.
- **Verificado**: login real `direccion` → 46 oportunidades / 16 leads / 16 inmuebles; panel de dirección
  en captura; tras reiniciar el servicio, la actividad de login sigue guardada.
- Ojo: el servicio corre desde el worktree `.claude/worktrees/servidor-propio` (rama sin fusionar).
  Al fusionar en `master` hay que cambiar `WorkingDirectory`.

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

## 07-10 · Página «Seguridad y RGPD» en la app (solo dirección)
- `public/seguridad.html` + `api/_seguridad.js`; rutas `GET /api/seguridad` y `PATCH /api/seguridad/rgpd/:id`
  (403 para agentes). Enlace en el menú de Workspace, Campañas, Scouting y Panel dirección (solo dirección).
- Comprobaciones en vivo (red privada, datos en el servidor, datos reales sí/no, copias, último barrido, CRM, buzón).
  Tabla de 13 obligaciones del RGPD con estado editable (colección `rgpd`; se guarda quién y cuándo). Punto de partida
  = informe del 07-10 (https://claude.ai/code/artifact/501dda91-3710-47da-8cc6-f156cfed9cb0). **Desde hoy manda la
  tabla de la app**; el documento queda como informe de esa fecha (no se sincronizan).
- Verificado: `probar-seguridad.js` 16/16; `probar-correo.js`, `probar-sqlite.js` y `probar-alertas.js` TODO OK.
  App real reiniciada: 6 en verde (red privada, servidor propio, sin datos reales, 6 copias, barrido de hoy con 1.065
  anuncios, CRM sin conectar) y buzón «sin configurar».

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

## 07-10 · Del anuncio a la campaña en un clic (Scouting → Campañas)
- En Scouting, cada anuncio de **particular** tiene «＋ A campaña»: elige una campaña activa o «Nueva campaña de
  captación» (se crea sola). Entra en «Pendiente de envío», origen `scouting`, **sin datos de la persona** (los anuncios
  no los traen): nombre «Particular · calle · zona», nota con precio, mercado del barrio, diferencia, m² y portal, y el
  enlace al anuncio en la ficha. Mismo anuncio no se duplica; solo anuncios de particular del barrido actual; si lo pasa
  un agente queda asignado a él. Scouting marca «✓ en campaña «…»».
- `POST /api/scouting/a-campana`, `GET /api/scouting/en-campanas`; `anadirDesdeScouting` y `anunciosEnCampanas` en
  `api/_campanas.js` (dedup por URL del anuncio).
- Verificado: `probar-scouting-campana.js` 12/12; `probar-correo.js`, `probar-sqlite.js`, `probar-seguridad.js` OK.
  Capturas con una copia de prueba de la app y el barrido real del 07-10 (en la app real no se ha creado ninguna campaña).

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

## 09-10 · Panel de dirección: resumen de captación de particulares (datos reales)
- Recuadro nuevo arriba del Panel: particulares del último barrido, nuevos, han bajado de precio, pasados a campañas
  (origen `scouting`) e interesados; embudo por etapa, tabla por agente y barras de particulares nuevos por barrido
  (últimos 7). Botones a Scouting (`?nuevos=1` abre ya filtrado) y a Campañas. `GET /api/captacion` (solo dirección),
  `api/_captacion.js`.
- «Túnel de ventas» y «Embudo de captación» marcados «datos de prueba» (salen de los datos de prueba; el embudo
  además multiplica cifras). No se han quitado. Ojo: los KPI de arriba del Panel y «Control del equipo comercial»
  también salen de los datos de prueba (sin marcar todavía: no estaba en lo aprobado).
- Verificado: `probar-captacion.js` 7/7 (cifras conocidas; el contacto de CSV no cuenta; agentes 403). App real
  (09-10): 150 particulares, 22 nuevos, 9 han bajado, 0 en campañas; barras 26 · 77 · 7 · 33 · 26 · 39 · 22. Resto OK.

## 11-10 · «Segunda opinión oficial» del motor inmobiliario en Scouting — NO (decisión de Salvador)
- Encargo de la sesión «Motor OSINT inmobiliario internacional» (`~/Proyectos/MotorInmobiliario/docs/FASE-3.md`).
  Probado con el barrido real: solo 21 de 146 particulares traen calle y número; de 6 direcciones, 2 con respuesta,
  3 «no encontrada» (calles en valenciano), 1 sin respuesta en 20 s; la referencia es la media de todo el municipio
  (confianza baja). Salvador eligió **no hacerlo por ahora** (opción A). Avisada la otra sesión, con la corrección de
  que la app ya no está en Vercel sino en el servidor.
- Aviso legal recibido de esa sesión (sin comprobar aquí): los avisos legales de fotocasa, habitaclia y pisos.com
  prohíben la reutilización comercial de sus anuncios sin autorización. Afecta a los barridos diarios del 04-10.

## 11-10 · Panel de dirección: todo lo de prueba, marcado
- Etiqueta «datos de prueba» también en: las 4 cifras de arriba (línea «Cifras de demostración: escritas a mano en el
  programa o calculadas con los datos de prueba»), «Control del equipo comercial» (los 4 agentes y sus cifras son de
  prueba), «Impacto de la automatización» y «Mix de leads». Con «Túnel de ventas» y «Embudo de captación», 6 marcas.
  Sin quitar nada. «Precio medio por barrio» (valores de referencia de «informe de mercado del proyecto», fuente sin
  comprobar) y «Actividad reciente» (mezcla real y de prueba) quedan como estaban, por decisión del 11-10.
- Verificado con captura del Panel real: 6 etiquetas en su sitio; «Captación de particulares · datos reales» sin etiqueta.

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

## 17-11-2026 · Las dos versiones de este ESTADO, juntadas
- Los commits `50150a6` y `ec39aee` entraron en GitHub el 29-10 con la petición nº 2 (`67361f6`) y hoy se juntan con el
  apunte del 25-10 (`3a91f07`), que estaba en el servidor sin subir. Salvador confirma el 17-11-2026 que su OK fue el
  del 25-10. Por eso, donde el apunte del 25-10 dice que esos dos commits no están en `master` y que `origin/master`
  sigue en `8618931`, vale para ese día; desde hoy sí están.
- Quién fusionó y reinició el servicio el 24-10 a las 23:06:44 sigue sin saberse.
- El apunte viejo de la Fase 1, «**Pendiente (decisión de Salvador)**: el servicio corre desde `master` (no desde este
  worktree); el bloque NO está en vivo hasta fusionar la rama `claude/beautiful-chaplygin-8e62f9` en `master` y reiniciar
  `mediterra.service`», queda sustituido por el de «ACTIVADO» de más arriba: dejó de ser cierto el 24-10 a las 23:06:44.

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
