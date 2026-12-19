/*
 * Enlaces de seguimiento de los avisos (ablink.hola.milanuncios.com/…/click?upn=…): el portal
 * envuelve cada enlace del correo en un redirector. Para saber a qué anuncio apunta hacemos UNA
 * petición HEAD al redirector (servicio del propio portal, enviado a nosotros) y nos quedamos con
 * la cabecera Location. Nunca se sigue el salto hasta la página del anuncio: solo la cabecera.
 */
const cache = new Map();
const ES_SEGUIMIENTO = /\/(?:uni\/)?ls\/click\?|[?&]upn=/i;

async function resolver(url, { saltos = 2, timeoutMs = 8000, fetchImpl = globalThis.fetch } = {}) {
  if (!ES_SEGUIMIENTO.test(url)) return url;
  if (cache.has(url)) return cache.get(url);
  let actual = url;
  for (let i = 0; i < saltos; i++) {
    if (!ES_SEGUIMIENTO.test(actual)) break;
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), timeoutMs);
    try {
      const r = await fetchImpl(actual, { method: 'HEAD', redirect: 'manual', signal: ctl.signal,
        headers: { 'user-agent': process.env.SCOUT_UA || 'MediterraScoutBot/0.1 (+contacto: pau@casasdelmediterraneo.com) Node' } });
      const loc = r.headers.get('location');
      if (!loc || !(r.status >= 300 && r.status < 400)) break;
      actual = new URL(loc, actual).toString();
    } catch { break; } finally { clearTimeout(t); }
  }
  cache.set(url, actual);
  return actual;
}

/** Sustituye en el texto cada enlace de seguimiento por su destino real (de forma perezosa y con caché). */
async function resolverTexto(texto, opts = {}) {
  const urls = [...new Set((String(texto).match(/https?:\/\/[^\s"'<>]+/g) || []).filter((u) => ES_SEGUIMIENTO.test(u)))]
    .slice(0, opts.max || 40);
  let out = String(texto);
  for (const u of urls) out = out.split(u).join(await resolver(u, opts));
  return out;
}

module.exports = { resolver, resolverTexto, ES_SEGUIMIENTO };
