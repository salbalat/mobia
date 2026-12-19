/*
 * Generación de datos realistas de Valencia (determinista, seeded PRNG).
 * `buildDataset()` devuelve los arrays en memoria (lo usan tanto la siembra de
 * SQLite —local— como la función serverless —Vercel—).
 * `seedIfEmpty()` inserta ese dataset en SQLite solo si la BD está vacía.
 */
const { BARRIOS, ESTADOS, PLANTAS, valuation } = require('./avm');
const { CAPTACION_SIGNALS, captacionScore, leadScore } = require('./scoring');

function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

const NAMES = ['María', 'José', 'Carmen', 'Antonio', 'Francisca', 'Manuel', 'Dolores', 'Vicente', 'Pilar', 'Rafael', 'Amparo', 'Salvador', 'Teresa', 'Joaquín', 'Lucía', 'Enrique', 'Consuelo', 'Ramón', 'Marta', 'Andreu', 'Empar', 'Ximo'];
const APE = ['García', 'Martínez', 'López', 'Sánchez', 'Ferrer', 'Gimeno', 'Soler', 'Marí', 'Llopis', 'Esteve', 'Tarazona', 'Bru', 'Català', 'Roig', 'Server', 'Montó'];
const CALLES = {
  'Russafa': ['Carrer de Cuba', 'Carrer de Sueca', 'Carrer de Puerto Rico', 'Carrer de Dénia'],
  'El Carmen': ['Carrer de Quart', 'Carrer Baix', 'Carrer de Caballeros', 'Plaça del Tossal'],
  'El Cabanyal': ['Carrer de la Reina', 'Carrer de Josep Benlliure', 'Carrer del Rosari'],
  'Benimaclet': ['Carrer de Baró de San Petrillo', "Carrer d'Enric Navarro", 'Avinguda de Valladolid'],
  'Mestalla / Pla del Real': ["Carrer d'Artes Gràfiques", "Avinguda d'Aragó", "Carrer del Comte d'Altea"],
  'Gran Vía / Extramurs': ['Gran Via Ferran el Catòlic', 'Carrer de Sant Vicent', 'Carrer de Cádiz'],
  'Patraix': ['Carrer de Beat Nicolau Factor', "Carrer d'Almassora", 'Plaça de Patraix'],
  'Campanar': ['Carrer de Sant Pancraç', 'Avinguda del General Avilés', 'Carrer del Pare Tomás'],
  'Algirós': ['Carrer del Serpis', 'Avinguda de Blasco Ibáñez', 'Carrer de Bernat Descoll'],
  'Quatre Carreres': ["Carrer d'Oltà", "Carrer de l'Illa Cabrera", 'Carrer de Luis Oliag'],
  'Jesús': ['Carrer de Sant Vicent Màrtir', "Carrer de l'Arquebisbe Fabián", 'Carrer de Castán Tobeñas'],
  'Poblats Marítims': ['Carrer de la Barraca', 'Carrer del Pintor Ferrandis', 'Avinguda del Port'],
  "L'Eixample": ['Carrer de Russafa', 'Carrer de Cirilo Amorós', 'Carrer de Colón'],
  'Benimàmet': ['Carrer Major', "Carrer de l'Empedrat", 'Carrer del Canó'],
};
const AGENTS = [
  { id: 1, name: 'Ana M.', zona: 'Centro', iniciales: 'AM' },
  { id: 2, name: 'Vicent R.', zona: 'Marítim', iniciales: 'VR' },
  { id: 3, name: 'Lucía S.', zona: 'Eixample', iniciales: 'LS' },
  { id: 4, name: 'Marta B.', zona: 'Patraix', iniciales: 'MB' },
];

const estadosArr = Object.keys(ESTADOS), plantasArr = Object.keys(PLANTAS);
const pickFrom = (rnd, arr) => arr[Math.floor(rnd() * arr.length)];
const ri = (rnd, a, b) => Math.floor(rnd() * (b - a + 1)) + a;

/** Genera el dataset completo en memoria (sin tocar la BD). */
function buildDataset() {
  // Oportunidades de captación
  let rnd = mulberry32(20260626);
  const opportunities = [];
  for (let i = 0; i < 46; i++) {
    const barrio = pickFrom(rnd, BARRIOS).name;
    const m2 = ri(rnd, 58, 165), hab = ri(rnd, 1, 4) + 1;
    const estado = pickFrom(rnd, estadosArr), planta = pickFrom(rnd, plantasArr);
    const asc = rnd() > 0.25 ? 'Sí' : 'No', ext = rnd() > 0.3 ? 'Exterior luminoso' : 'Interior';
    const pool = [...CAPTACION_SIGNALS]; const ns = ri(rnd, 1, 3); const sigs = [];
    for (let k = 0; k < ns; k++) sigs.push(pool.splice(Math.floor(rnd() * pool.length), 1)[0]);
    const score = captacionScore(sigs, barrio, ri(rnd, -6, 10));
    const val = valuation({ barrio, m2, estado, planta, asc, ext, hab }).value;
    opportunities.push({
      id: i, owner: pickFrom(rnd, NAMES) + ' ' + pickFrom(rnd, APE), barrio,
      calle: pickFrom(rnd, CALLES[barrio]), num: ri(rnd, 2, 140), m2, hab, estado, planta, asc, ext,
      score, val, phone: '6' + ri(rnd, 10, 79) + ' ' + ri(rnd, 100, 899) + ' ' + ri(rnd, 100, 899),
      signals: JSON.stringify(sigs), status: 'nueva', cod_cli: null,
    });
  }
  opportunities.sort((a, b) => b.score - a.score);

  // Cartera
  rnd = mulberry32(99);
  const properties = [];
  for (let i = 0; i < 16; i++) {
    const barrio = pickFrom(rnd, BARRIOS).name, m2 = ri(rnd, 60, 150);
    const estado0 = pickFrom(rnd, estadosArr), planta = pickFrom(rnd, plantasArr);
    const price = Math.round(valuation({ barrio, m2, estado: estado0, planta }).value / 1000) * 1000;
    const dias = ri(rnd, 4, 210), visitas = ri(rnd, 0, 28);
    let estado = 'pub', sugerencia = 'Mantener';
    if (dias > 120 && visitas < 6) { estado = 'neg'; sugerencia = 'Bajar precio 3–5% / nuevas fotos IA'; }
    else if (visitas > 18) { estado = 'res'; sugerencia = 'Cerrar visita prioritaria'; }
    else if (dias < 14) { estado = 'pub'; sugerencia = 'Optimizar título (+30% clics)'; }
    properties.push({ id: i + 1, ref: 'CM-' + ri(rnd, 1000, 9999), barrio, tipo: pickFrom(rnd, ['Piso', 'Ático', 'Dúplex', 'Estudio']), m2, price, dias, visitas, estado, sugerencia, agent_id: ri(rnd, 1, 4), hab: Math.max(1, Math.round(m2 / 32)), banos: m2 >= 95 ? 2 : 1 });
  }

  // Leads (scoring real)
  rnd = mulberry32(7);
  const CANALES = ['Idealista', 'Fotocasa', 'Habitaclia', 'Web propia'];
  const leads = [];
  for (let i = 0; i < 16; i++) {
    const c = properties[Math.floor(rnd() * properties.length)];
    const first = pickFrom(rnd, NAMES), canal = pickFrom(rnd, CANALES);
    const budget = Math.round(c.price * (0.88 + rnd() * 0.26) / 1000) * 1000;
    const sc = leadScore({ budget, price: c.price, zoneMatch: ri(rnd, 10, 20), typeMatch: ri(rnd, 6, 16), urgency: rnd() > 0.5 ? ri(rnd, 9, 18) : ri(rnd, 0, 6), canal });
    const alts = properties.filter((x) => x.ref !== c.ref).sort((a, b) => Math.abs(a.price - budget) - Math.abs(b.price - budget)).slice(0, 2).map((a) => a.ref);
    const responded = rnd() > 0.18 ? 1 : 0;
    leads.push({
      id: i, name: first + ' ' + pickFrom(rnd, APE), first, canal, property_ref: c.ref, budget,
      tier: sc.tier, score: sc.raw, signals: JSON.stringify(sc.signals), alts: JSON.stringify(alts),
      mins_ago: ri(rnd, 1, 55), responded, resp_min: responded ? ri(rnd, 1, 4) : null,
      reply: null, phone: '6' + ri(rnd, 10, 79) + ' ' + ri(rnd, 100, 899) + ' ' + ri(rnd, 100, 899),
      agent_id: ri(rnd, 1, 4), status: responded ? 'respondido' : 'nuevo', cod_cli: null,
    });
  }

  return { barrios: BARRIOS.map((b) => ({ name: b.name, ppm: b.ppm })), agents: AGENTS, opportunities, properties, leads };
}

/** Inserta el dataset en SQLite si está vacía (solo entorno local). */
function seedIfEmpty() {
  const { db, logActivity } = require('./db');
  const n = db.prepare('SELECT COUNT(*) c FROM opportunities').get().c;
  if (n > 0) return false;
  const ds = buildDataset();
  const insBarrio = db.prepare('INSERT OR REPLACE INTO barrios (name, ppm) VALUES (?,?)');
  ds.barrios.forEach((b) => insBarrio.run(b.name, b.ppm));
  const insAgent = db.prepare('INSERT OR REPLACE INTO agents (id,name,zona,iniciales) VALUES (?,?,?,?)');
  ds.agents.forEach((a) => insAgent.run(a.id, a.name, a.zona, a.iniciales));
  const insOpp = db.prepare(`INSERT INTO opportunities (id,owner,barrio,calle,num,m2,hab,estado,planta,asc,ext,score,val,phone,signals,status) VALUES (@id,@owner,@barrio,@calle,@num,@m2,@hab,@estado,@planta,@asc,@ext,@score,@val,@phone,@signals,@status)`);
  ds.opportunities.forEach((o) => { const { cod_cli, ...row } = o; insOpp.run(row); });
  const insProp = db.prepare(`INSERT INTO properties (ref,barrio,tipo,m2,price,dias,visitas,estado,sugerencia,agent_id) VALUES (@ref,@barrio,@tipo,@m2,@price,@dias,@visitas,@estado,@sugerencia,@agent_id)`);
  ds.properties.forEach((p) => insProp.run({ ref: p.ref, barrio: p.barrio, tipo: p.tipo, m2: p.m2, price: p.price, dias: p.dias, visitas: p.visitas, estado: p.estado, sugerencia: p.sugerencia, agent_id: p.agent_id }));
  const insLead = db.prepare(`INSERT INTO leads (id,name,first,canal,property_ref,budget,tier,score,signals,alts,mins_ago,responded,resp_min,reply,phone,agent_id,status) VALUES (@id,@name,@first,@canal,@property_ref,@budget,@tier,@score,@signals,@alts,@mins_ago,@responded,@resp_min,@reply,@phone,@agent_id,@status)`);
  ds.leads.forEach((l) => insLead.run({ id: l.id, name: l.name, first: l.first, canal: l.canal, property_ref: l.property_ref, budget: l.budget, tier: l.tier, score: l.score, signals: l.signals, alts: l.alts, mins_ago: l.mins_ago, responded: l.responded, resp_min: l.resp_min, reply: l.reply, phone: l.phone, agent_id: l.agent_id, status: l.status }));
  logActivity({ type: 'seed', message: 'Datos iniciales de Valencia cargados (modo simulado).' });
  return true;
}

module.exports = { buildDataset, seedIfEmpty, AGENTS };
