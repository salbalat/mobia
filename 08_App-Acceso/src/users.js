/*
 * Usuarios de la plataforma (1 dirección + 4 vendedores).
 * Se leen de la variable de entorno MIA_USERS (JSON con contraseñas cifradas:
 * username, name, role, agent_id, salt, hash). Así los hashes viven solo en el
 * servidor, no en la base de datos.
 *
 * Si MIA_USERS no está definida, se usan usuarios de DESARROLLO (contraseña "mediterra").
 */
const auth = require('./auth');

function devUsers() {
  const mk = (u, name, role, agent_id) => ({ username: u, name, role, agent_id, active: true, ...auth.hashPassword('mediterra') });
  return [
    mk('direccion', 'Dirección', 'direccion', null),
    mk('ana', 'Ana M.', 'vendedor', 1),
    mk('vicent', 'Vicent R.', 'vendedor', 2),
    mk('lucia', 'Lucía S.', 'vendedor', 3),
    mk('marta', 'Marta B.', 'vendedor', 4),
  ];
}

let USERS;
try { USERS = process.env.MIA_USERS ? JSON.parse(process.env.MIA_USERS) : devUsers(); }
catch { USERS = devUsers(); }

const getUser = (username) => USERS.find((u) => u.username === String(username || '').trim().toLowerCase() && u.active !== false) || null;
const publicList = () => USERS.map((u) => ({ username: u.username, name: u.name, role: u.role, agent_id: u.agent_id }));

module.exports = { USERS, getUser, publicList };
