# 10_SuperAgente-Scouting — Mediterra IA

Superagente de captación con **harness sobre datos reales**: detecta oportunidades
inmobiliarias por canales legítimos, las criba, las puntúa con seis modelos y deja
una ficha lista para que la trabaje un agente humano.

El contrato manda: [`docs/contracts/mediterra_scouting_harness.md`](docs/contracts/mediterra_scouting_harness.md).

## Cómo se detecta "antes que nadie" sin scraping

Scrapear Idealista o Fotocasa **está prohibido por sus términos de uso** —Idealista
ha obtenido sentencias— y técnicamente es una guerra perdida contra Cloudflare. Así
que no se hace, ni con proxies. El `guardrail` bloquea de raíz cualquier oportunidad
con origen `scraping_portal`.

Lo que sí da velocidad, y es legal:

1. **Alertas del propio portal, leídas por máquina.** Se guardan búsquedas en cada
   portal con la cuenta del cliente, apuntando a un buzón dedicado. El portal manda
   un correo en cuanto publica algo que encaja: llega en minutos, es un canal oficial,
   y leer nuestro propio correo no infringe nada. Lo parsea `src/fuentes/alertas-email.js`.

2. **Señales anteriores a la publicación**, que es donde está la ventaja real —
   cuando un piso sale en Idealista ya lo han visto cincuenta agencias:
   - **Subastas del BOE** (alertas gratuitas por provincia): el inmueble aparece antes
     de llegar al mercado libre.
   - **Herencias**, **ITE desfavorable**, **licencias de obra** (datos abiertos municipales).

3. **Catastro OVC** para verificar lo que el anuncio dice: superficie real, año y uso.
   La discrepancia entre los m² anunciados y los catastrales es en sí misma una señal.

## Relación con Inmovilla: SOLO LECTURA

Decisión de Salvador (2026-09-20): **este módulo no modifica Inmovilla.** Usa sus datos
externamente. Lee cartera y demandas vivas para poder casar oportunidades; no escribe
contactos, demandas, visitas ni seguimientos — `src/fuentes/inmovilla.js` bloquea esos
métodos explícitamente. La ficha se prepara y la mete una persona si quiere.

```
alertas email / BOE / Catastro  →  harness (criba + puntúa)  →  ficha para el agente humano
                                        ↑ lectura
                                   Inmovilla (cartera, demandas)
```

## Los seis modelos

| modelo | qué detecta |
|---|---|
| `precio_bajo_mercado` | pide por debajo del AVM de la zona |
| `particular_sin_agencia` | lo vende el propietario ⇒ captable |
| `tiempo_en_mercado` | lleva mucho sin venderse ⇒ receptivo |
| `bajada_de_precio` | ha bajado ⇒ urgencia |
| `republicacion` | vuelto a publicar ⇒ encargo anterior fallido |
| `casacion_demanda` | encaja con una demanda viva de la cartera |

Si a un modelo le faltan datos **no puntúa**: devuelve `has_data:false` y dice qué falta.
Nunca rellena huecos a ojo.

## Uso

```bash
node cli.js fuentes                                  # estado real de cada fuente
node cli.js catastro VALENCIA VALENCIA CL COLON 1    # consulta real al Catastro
node cli.js demo                                     # harness sobre el lote de ejemplo
node cli.js correr ejemplos/lote-demo.json
```

## Estado de las fuentes

| fuente | acceso | estado |
|---|---|---|
| Catastro OVC | libre, sin registro | **operativa y probada** |
| Inmovilla (lectura) | token del cliente | falta `INMOVILLA_TOKEN` |
| Alertas de portales | buzón dedicado | falta crear las búsquedas y conectar el buzón |
| Subastas BOE | alertas por email | pendiente de alta |
| **idealista (API oficial 3.5)** | apikey + secret concedidos por idealista | conector hecho (`src/fuentes/idealista-api.js`); faltan credenciales. Dice explícitamente si el anunciante es particular (`contactInfo.userType`). Cuota limitada: cada página cuenta |

## Variables de entorno

| variable | para qué |
|---|---|
| `INMOVILLA_TOKEN` | lectura del CRM (Ajustes → Opciones → Token para API Rest) |
| `ANTHROPIC_API_KEY` | síntesis con Claude; sin ella cae al resumen determinista |
| `SCOUT_ZONA` | municipios operativos, separados por coma (por defecto `VALENCIA`) |
| `SCOUT_PRECIO_MIN` / `SCOUT_PRECIO_MAX` | rango de precio admitido |

## Procedencia del diseño

La forma del harness (subagentes + verticales + cribadores + guardrail + síntesis +
auditoría encadenada, y la regla de razonar solo con datos presentes) está tomada del
contrato ya operativo en MEISSON — `Flux/docs/contracts/flux_phos_harness.md` y
`MEISSON/src/okm/harness.py` — por ADR-013. **No se ha copiado nada clínico**: los
modelos, verticales y señales son inmobiliarios.

## API oficial de idealista

Rastrear idealista.com no es opción (403 de entrada y términos que lo prohíben; no se evade).
La vía legítima es su **Search API 3.5**: se solicita en https://developers.idealista.com/access-request
contando el proyecto; idealista concede `apikey` + `secret`. Con `IDEALISTA_API_KEY` e
`IDEALISTA_API_SECRET` en el entorno, `node cli.js exportar` añade sus anuncios (venta,
viviendas, alrededor de `IDEALISTA_CENTER` con `IDEALISTA_DISTANCE` m) y marca particular/agencia
por `contactInfo.userType`. La cuota de una clave gratuita es pequeña: `SCOUT_IDEALISTA_PAGINAS`
(2 por defecto, 50 anuncios por página) controla cuántas peticiones gasta cada export.

## Inventario de portales (medido el 22-sep-2026 desde el servidor, respetando robots.txt)

| Portal | Resultado | Particulares | Uso |
|---|---|---|---|
| **fotocasa** | pasa | listado propio `/particulares/…/pl` | ✅ en el rastreo |
| **habitaclia** | pasa | listado propio `…/particulares/s` | ✅ en el rastreo |
| **pisos.com** | pasa (JSON-LD) | sin filtro por URL; marca `venta-particular` en la tarjeta | ✅ en el rastreo |
| **idealista** | 403 de entrada (Cloudflare) + ToS | la API sí dice `userType` | ✅ conector API; **acceso solicitado el 22-sep** (Salvador Albalat, witoothdental@gmail.com, «Message sent») |
| milanuncios | 403 (bloqueo anti-bot: captcha a cualquier UA que no sea navegador; comprobado 22-sep desde servidor y Mac) | muchos particulares. NO se evade. Entra por **alertas de correo** de sus búsquedas guardadas (`correo-imap` ya clasifica `milanuncios.com`) y por `node cli.js ingerir <json>` para lo capturado a mano | ✗ rastreo / ✓ correo+ingerir |
| wallapop | `robots.txt` prohíbe `/app/` | ídem | ✗ |
| yaencontre, indomio, kyero, inmobiliaria.com | 403 | — | ✗ |
| servihabitat | reto de Cloudflare | banco, no particulares | ✗ |
| trovit, nestoria | pasan (agregadores, JSON-LD) | 0 menciones a particular; republican anuncios de otros portales | ✗ por ahora (origen dudoso, sin anunciante) |
| thinkspain | pasa (JSON-LD ×3) | comprador extranjero, sin anunciante | ✗ por ahora |
| tucasa, globaliza, aliseda, haya, casaktua, mitula | URL errónea / timeout / 404 | servicers bancarios: no son particulares | pendiente si interesa stock bancario |

Conclusión: para **particulares** las fuentes legítimas hoy son fotocasa, habitaclia y (cuando llegue la clave) la API de idealista. Milanuncios y Wallapop son donde más particulares hay y son las que no se pueden tocar.

### Anuncios ingeridos a mano (`ingerir`)

Para portales que bloquean el rastreo (milanuncios) o que solo llegan por correo, los anuncios
entran con `node cli.js ingerir fichero.json` (`{portal, capturado_en, anuncios:[{id, url, titulo,
precio_pedido, m2, habitaciones, zona, municipio, anunciante}]}`). Se guardan en `data/ingeridos/<portal>.json`
(dedup por `id`), se marcan `origen: "manual"` y el `exportar` los suma como una fuente más.

### Alertas por correo (lector IMAP) · la vía para Milanuncios

Milanuncios (y cualquier portal que bloquee el rastreo) entra por sus **alertas de búsqueda guardada**:
el portal manda un correo con los anuncios nuevos y `src/fuentes/lector-imap.js` lo lee del buzón de
la agencia (misma conexión IMAP que las campañas, `08_App-Acceso/src/correo-imap.js`, sin dependencias).
`src/fuentes/alertas-email.js` parte cada aviso en anuncios (HTML o texto plano), con precio, m²,
habitaciones, particular/agencia y url; entran en `exportar` con `origen: alerta_email`.

- Credenciales: `IMAP_HOST`, `IMAP_USER`, `IMAP_PASS` (+ `IMAP_PORT`, `IMAP_FOLDER`) en `.env` o en `08_App-Acceso/.env`.
- Ajustes: `SCOUT_ALERTAS_DIAS` (7), `SCOUT_ALERTAS_MAX` (200 correos), `SCOUT_ALERTAS_BYTES` (120000).
- Alta de alertas (lo hace la agencia con su cuenta, porque «Guardar búsqueda» exige sesión):
  Milanuncios → `https://www.milanuncios.com/venta-de-pisos-en-valencia-valencia/?vendedor=part`
  (comprobado el 24-sep-2026: `vendedor=part` es el filtro de particulares; 88 anuncios ese día)
  → «Guardar búsqueda» → avisos por email. Nombrarla **«pisos valencia particulares»**: el nombre viaja en el
  asunto del aviso y es lo que marca `anunciante: particular`. Igual en Fotocasa, Habitaclia, pisos.com e idealista.
- **Un correo solo produce anuncios si enlaza la ficha del portal** (`FICHAS` en `alertas-email.js`).
  Los boletines editoriales (`diario.idealista.com`, `newsletter.fotocasa.es`…) se descartan por remitente
  (`EDITORIALES`): el 24-sep-2026, con el buzón real, «Fotocasa y Barbie sortean 50.000€» se colaba como un piso.
- Pruebas: `node pruebas/alertas-fixture.js` (formatos de aviso) y `node pruebas/alertas-boletines.js`
  (regresión con dos boletines reales). **Pendiente**: repetirlas con la primera alerta real de búsqueda guardada.

## Respaldo LLM para avisos raros (ScrapeGraphAI + Ollama local) · 25-sep-2026

Cuando un correo de portal **enlaza fichas** pero `parsearAviso` no saca ningún anuncio (formato de aviso
nuevo, precio como «EUR 159.000», etc.), `recoger()` se lo pasa a `src/fuentes/extractor-llm.js`, que llama a
`extractor-llm/extraer.py` (ScrapeGraphAI `SmartScraperGraph` sobre Ollama del servidor).

- **No descarga nada**: ScrapeGraphAI recibe el texto del correo que ya está en el buzón, nunca una URL.
  El guardrail contra el scraping de portales no cambia.
- **Red anti-invención**: el anuncio se descarta si su url no es ficha del portal o no aparece literal en el
  correo; precio, m² y habitaciones pasan a `null` si el número no está en el correo con su unidad;
  `particular` solo si el correo o el asunto lo dicen. Marca `extraido_por: "llm_respaldo"`.
- Si el parser determinista funciona, el LLM no se llama nunca.

| variable | para qué |
|---|---|
| `SCOUT_EXTRACTOR_LLM=1` | lo activa (apagado por defecto) |
| `SCOUT_LLM_MODELO` | modelo de Ollama (`qwen2.5:14b`) |
| `SCOUT_LLM_URL` | Ollama (por defecto el anfitrión Windows visto desde WSL, `:11434`) |
| `SCOUT_LLM_TIMEOUT` | ms por correo (180000) |

Instalación (una vez, en el servidor): `cd extractor-llm && python3 -m venv .venv && .venv/bin/pip install -r requirements.txt`.
Prueba: `node pruebas/alertas-llm.js` (con `SCOUT_EXTRACTOR_LLM=1` hace además la pasada real; 25-sep: 2/2 anuncios, ~23 s con qwen2.5:14b).
