/*
 * Arranque de Mobia en el servidor de Salvador (servicio mediterra.service).
 * Pide las claves a la caja (~/.config/claves) y las deja solo en la memoria del proceso:
 * no se escribe ningún .env. Luego arranca server.js tal cual.
 *
 *   MIA_SQLITE  fichero de datos (lo pone el servicio)
 *   HOST/PORT   IP de Tailscale y puerto (los pone el servicio)
 */
import { createRequire } from 'node:module';
import { clave } from '/home/perrix/.config/claves/lib/claves.mjs';

const desdeCaja = {
  SESSION_SECRET: 'propio/casasdelmediterraneo/session_secret',
  MIA_USERS: 'propio/casasdelmediterraneo/mia_users',
};
for (const [variable, nombre] of Object.entries(desdeCaja)) {
  let valor;
  try { valor = clave(nombre); } catch { valor = ''; }
  valor = String(valor || '').trim().replace(/^["']|["']$/g, '');
  if (!valor) { console.error(`Falta en la caja: ${nombre} (para ${variable}). No se arranca.`); process.exit(1); }
  process.env[variable] = valor;
}
// Opcionales: el buzón de la agencia y la clave de la IA de «Fichas para redes» (leer respuestas y enviar desde el portal). Si no están, la app
// funciona igual y el botón de envío sale apagado. El SMTP usa el mismo buzón (ver src/correo-smtp.js).
const opcionales = {
  IMAP_HOST: 'correo/casasdelmediterraneo/servidor',
  IMAP_USER: 'correo/casasdelmediterraneo/usuario',
  IMAP_PASS: 'correo/casasdelmediterraneo/contrasena',
  // «Fichas para redes»: con esta clave los textos los redacta Claude; sin ella salen de plantilla.
  ANTHROPIC_API_KEY: 'anthropic/casasdelmediterraneo/api_key',
};
for (const [variable, nombre] of Object.entries(opcionales)) {
  let valor = '';
  try { valor = String(clave(nombre) || '').trim(); } catch {}
  if (valor) process.env[variable] = valor;
}
// Motor inmobiliario común de HomeAI (segunda opinión de zona, solo lectura; red privada Tailscale).
// Solo el servidor llega a él. Si se quita esta línea, la ficha no enseña el bloque y no se hace ninguna llamada.
process.env.MOTOR_INMOBILIARIO_URL = process.env.MOTOR_INMOBILIARIO_URL || 'http://100.89.139.18:8495';

if (!process.env.MIA_SQLITE) { console.error('Falta MIA_SQLITE (fichero de datos). No se arranca.'); process.exit(1); }

// Nube de la UE para el scouting (18-12-2026): con ella, la copia de Vercel y el servidor ven la
// misma lista de ciudades y el mismo barrido. Opcional: si no está en la caja, todo va con ficheros.
const require = createRequire(import.meta.url);
await require('./src/nube-desde-caja.js').cargar();

require('./server.js');
// «Rastrear ahora» desde la app: solo el servidor barre (ver src/vigilante-scouting.js).
require('./src/vigilante-scouting.js').arrancar();
