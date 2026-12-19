/*
 * Mobia — portal de compradores, fase 2 (18-12-2026): «Pisos para ti».
 * Cruza lo que busca un comprador (su perfil) con la cartera y dice qué inmuebles le encajan,
 * con una puntuación de 0 a 100 y los motivos en castellano llano. Sin red y sin IA: reglas fijas.
 *
 * Zonas (19-12-2026): el comprador escribe las que quiera (ciudad, barrio, pueblo). Una ficha encaja
 * si su barrio, su ciudad o su provincia coinciden con alguna; sin ciudad en la ficha se toma València
 * (todos los barrios de la cartera son de la ciudad de Valencia).
 *
 * Filtros que descartan: operación, zona y tipo (si los eligió), precio más de un 5 % por
 * encima de su máximo, menos del 90 % de los metros pedidos y menos habitaciones de las pedidas.
 * Si un dato no está en la ficha (p. ej. habitaciones), no descarta: se dice en los motivos.
 */
const { zonasDe, normal } = require('./compradores');
const Z = require('./zonas');

const MARGEN_PRECIO = 1.05, MARGEN_M2 = 0.9;
const conEspacios = (x) => ' ' + x + ' ';

/** La zona que encaja de las que pidió (o null): un barrio, una ciudad o pueblo, una comarca o una provincia.
 *  En «Russafa, Valencia» manda la primera parte (Russafa). Sin ciudad en la ficha se toma València. */
function zonaQueEncaja(zonas, p) {
  const barrio = normal(p.barrio);
  const ine = Z.ineDe(p.ciudad || p.municipio || p.poblacion || 'València');
  for (const z of zonas) {
    const parte = String(z).split(/[,(]/)[0];
    const n = normal(parte);
    if (!n) continue;
    if (barrio && (n === barrio || conEspacios(barrio).includes(conEspacios(n)))) return { zona: z, barrio: true };
    if (Z.cubre(parte, ine)) return { zona: z, barrio: false };
  }
  return null;
}
const FUERA = ['vendido', 'retirado', 'alquilado', 'baja'];   // estados que no se ofrecen

/** Venta o alquiler según la ficha (las de la cartera de prueba son todas de venta). */
const operacionDe = (p) => (/alquil/i.test(p.operacion || '') ? 'Alquilar' : 'Comprar');
/** ¿Se puede enseñar en el portal? La agencia puede ocultar una ficha con visible_portal: false. */
const ofrecible = (p) => p && p.visible_portal !== false && !FUERA.includes(String(p.estado || '').toLowerCase()) && Number(p.price) > 0;
const eur = (n) => Math.round(n).toLocaleString('es-ES') + ' €';

function puntuar(perfil = {}, p) {
  const motivos = [];
  if (!ofrecible(p)) return { encaja: false, puntos: 0, motivos: ['No está disponible'] };
  if (operacionDe(p) !== (perfil.operacion || 'Comprar')) return { encaja: false, puntos: 0, motivos: ['Otra operación'] };
  const zonas = zonasDe(perfil);
  const enZona = zonas.length ? zonaQueEncaja(zonas, p) : null;
  if (zonas.length && !enZona) return { encaja: false, puntos: 0, motivos: ['Otra zona'] };
  if (perfil.tipos?.length && !perfil.tipos.includes(p.tipo)) return { encaja: false, puntos: 0, motivos: ['Otro tipo'] };
  if (perfil.precio_max && p.price > perfil.precio_max * MARGEN_PRECIO) return { encaja: false, puntos: 0, motivos: ['Por encima del precio'] };
  if (perfil.m2_min && p.m2 && p.m2 < perfil.m2_min * MARGEN_M2) return { encaja: false, puntos: 0, motivos: ['Más pequeño'] };
  if (perfil.hab_min && p.hab && p.hab < perfil.hab_min) return { encaja: false, puntos: 0, motivos: ['Menos habitaciones'] };

  let puntos = 40;
  // Zona y tipo: si los eligió y encajan, suman; si no eligió, cuenta a medias.
  // Pedir el barrio justo cuenta más que pedir solo la ciudad.
  if (enZona) { puntos += enZona.barrio ? 20 : 15; motivos.push('En ' + p.barrio + (enZona.barrio ? '' : ' (' + enZona.zona + ')')); } else puntos += 10;
  if (perfil.tipos?.length) { puntos += 10; motivos.push(p.tipo); } else puntos += 5;
  // Precio: mejor cuanto más cerca de su máximo sin pasarse (lo que puede pagar, bien aprovechado).
  if (perfil.precio_max) {
    const r = p.price / perfil.precio_max;
    if (r <= 1) { puntos += r >= 0.75 ? 15 : 10; motivos.push('Dentro de tu precio (' + eur(p.price) + ')'); }
    else { puntos += 3; motivos.push('Un poco por encima de tu precio (' + eur(p.price) + ')'); }
  } else puntos += 8;
  if (perfil.m2_min && p.m2) {
    if (p.m2 >= perfil.m2_min) { puntos += 10; motivos.push(p.m2 + ' m²'); } else { puntos += 4; motivos.push(p.m2 + ' m², algo menos de lo que pides'); }
  } else puntos += 5;
  if (perfil.hab_min) {
    if (p.hab) { puntos += 5; motivos.push(p.hab + ' habitaciones'); } else motivos.push('Habitaciones sin confirmar');
  } else puntos += 3;
  return { encaja: true, puntos: Math.min(100, puntos), motivos };
}

/** Lo que el comprador puede ver de una ficha: nada interno (agente, días, visitas, sugerencias). */
function fichaPublica(p) {
  return {
    ref: p.ref, tipo: p.tipo, barrio: p.barrio, ciudad: p.ciudad || p.municipio || 'València', operacion: operacionDe(p), m2: p.m2 ?? null, hab: p.hab ?? null, banos: p.banos ?? null,
    precio: p.price, titulo: p.titulo || `${p.tipo} en ${p.barrio}`, descripcion: p.descripcion || '',
    fotos: Array.isArray(p.fotos) ? p.fotos.filter((u) => /^https:\/\//.test(u)) : [],
  };
}

/** Inmuebles que encajan, de más a menos puntos (a igualdad, el más barato primero). */
function emparejar(perfil, cartera, max = 30) {
  return cartera.map((p) => ({ p, r: puntuar(perfil, p) })).filter((x) => x.r.encaja)
    .sort((a, b) => (b.r.puntos - a.r.puntos) || (a.p.price - b.p.price)).slice(0, max)
    .map(({ p, r }) => ({ ...fichaPublica(p), puntos: r.puntos, motivos: r.motivos }));
}

module.exports = { zonaQueEncaja, puntuar, emparejar, fichaPublica, ofrecible, operacionDe, MARGEN_PRECIO, MARGEN_M2 };
