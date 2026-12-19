/*
 * Autenticación propia (sin dependencias): contraseñas con scrypt + sesión en
 * cookie firmada con HMAC-SHA256. Pensado para un equipo pequeño (1 dirección + 4 vendedores).
 */
const crypto = require('node:crypto');

const SECRET = process.env.SESSION_SECRET || 'mediterra-dev-secret-cambiar';
const COOKIE = 'mia_session';
const MAX_AGE = 12 * 3600; // 12 h

/* ---- contraseñas ---- */
function hashPassword(pw) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(pw), salt, 64).toString('hex');
  return { salt, hash };
}
function verifyPassword(pw, salt, hash) {
  if (!salt || !hash) return false;
  const h = crypto.scryptSync(String(pw), salt, 64).toString('hex');
  const a = Buffer.from(h), b = Buffer.from(hash);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/* ---- sesión (token firmado) ---- */
function sign(payload) {
  const body = { ...payload, exp: Date.now() + MAX_AGE * 1000 };
  const p = Buffer.from(JSON.stringify(body)).toString('base64url');
  const sig = crypto.createHmac('sha256', SECRET).update(p).digest('base64url');
  return p + '.' + sig;
}
function verify(token) {
  if (!token || token.indexOf('.') < 0) return null;
  const [p, sig] = token.split('.');
  const exp = crypto.createHmac('sha256', SECRET).update(p).digest('base64url');
  const a = Buffer.from(sig || ''), b = Buffer.from(exp);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try { const o = JSON.parse(Buffer.from(p, 'base64url').toString()); if (o.exp && Date.now() > o.exp) return null; return o; } catch { return null; }
}

/* ---- cookies ---- */
function parseCookies(req) {
  const out = {}; const h = req.headers && req.headers.cookie; if (!h) return out;
  h.split(';').forEach((c) => { const i = c.indexOf('='); if (i > 0) out[c.slice(0, i).trim()] = decodeURIComponent(c.slice(i + 1).trim()); });
  return out;
}
const setCookieHeader = (token) => `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${MAX_AGE}`;
const clearCookieHeader = () => `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
const userFromReq = (req) => verify(parseCookies(req)[COOKIE]);

module.exports = { hashPassword, verifyPassword, sign, verify, parseCookies, setCookieHeader, clearCookieHeader, userFromReq, COOKIE, MAX_AGE };
