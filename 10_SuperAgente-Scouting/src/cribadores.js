/*
 * Cribadores: filtros duros que se aplican ANTES de enrutar nada a un agente humano.
 * Si un cribador no pasa, la oportunidad no se enruta — pero se devuelve igualmente
 * con el motivo. Nada se descarta en silencio (regla del contrato).
 */

/**
 * Municipios donde se restringe Mobia. Vacío (por defecto) = sin restricción: cualquier
 * municipio de España pasa. Se puede poner una lista con SCOUT_ZONA (separada por comas).
 */
const ZONA_OPERATIVA = (process.env.SCOUT_ZONA || '')
  .split(',').map((s) => s.trim().toUpperCase()).filter(Boolean);

// Residencial en castellano (Catastro) y los tipos que publican los portales,
// que vienen en inglés: fotocasa «Flat», habitaclia «flat»/«home»…
const TIPOS_ADMITIDOS = (process.env.SCOUT_TIPOS
  || 'Residencial,Vivienda,Piso,Chalet,Casa,Atico,Duplex,Estudio,'
   + 'flat,home,house,apartment,penthouse,duplex,studio,villa,chalet,attic')
  .split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);

const PRECIO_MIN = Number(process.env.SCOUT_PRECIO_MIN || 30000);
const PRECIO_MAX = Number(process.env.SCOUT_PRECIO_MAX || 3000000);

const CRIBADORES = [
  {
    slug: 'zona_operativa',
    fn: (op) => {
      if (!ZONA_OPERATIVA.length) return [true, 'sin restricción de zona'];
      const m = (op.municipio || '').toUpperCase();
      if (!m) return [false, 'sin municipio: no se puede comprobar la zona'];
      const dentro = ZONA_OPERATIVA.some((z) => m.includes(z));
      return [dentro, dentro ? `${op.municipio} está en zona` : `${op.municipio} fuera de la zona operativa`];
    },
  },
  {
    slug: 'tipo_admitido',
    fn: (op, f) => {
      const uso = (f.uso_catastral || op.tipo || '').toLowerCase();
      if (!uso) return [true, 'sin uso conocido: no se bloquea, queda por confirmar'];
      const ok = TIPOS_ADMITIDOS.some((t) => uso.includes(t));
      return [ok, ok ? `uso «${uso}» admitido` : `uso «${uso}» no es residencial`];
    },
  },
  {
    slug: 'datos_minimos',
    fn: (op) => {
      const faltan = [];
      if (op.precio_pedido == null) faltan.push('precio');
      if (op.m2 == null) faltan.push('m²');
      if (!op.direccion && !op.ref_catastral) faltan.push('dirección o referencia catastral');
      return [faltan.length === 0, faltan.length ? `faltan: ${faltan.join(', ')}` : 'datos mínimos presentes'];
    },
  },
  {
    slug: 'precio_plausible',
    fn: (op) => {
      if (op.precio_pedido == null) return [false, 'sin precio'];
      const ok = op.precio_pedido >= PRECIO_MIN && op.precio_pedido <= PRECIO_MAX;
      return [ok, ok ? 'precio dentro de rango' : `precio ${op.precio_pedido} € fuera de [${PRECIO_MIN}, ${PRECIO_MAX}]`];
    },
  },
  {
    slug: 'no_duplicado',
    fn: (op, _f, ctx) => {
      const vistos = ctx?.vistos instanceof Set ? ctx.vistos : null;
      if (!vistos) return [true, 'sin histórico de vistos: no se puede comprobar duplicado'];
      const dup = vistos.has(op.id);
      return [!dup, dup ? 'ya se había enrutado antes' : 'no visto antes'];
    },
  },
];

/** Aplica todos los cribadores. Devuelve la lista y si la oportunidad se enruta. */
function aplicar(oportunidad, features = {}, ctx = {}) {
  const resultados = CRIBADORES.map(({ slug, fn }) => {
    try {
      const [pasa, motivo] = fn(oportunidad, features, ctx);
      return { slug, pasa: Boolean(pasa), motivo };
    } catch (e) {
      return { slug, pasa: false, motivo: `error del cribador: ${String(e.message || e)}` };
    }
  });
  return { cribadores: resultados, enruta: resultados.every((r) => r.pasa) };
}

module.exports = { aplicar, CRIBADORES, ZONA_OPERATIVA };
