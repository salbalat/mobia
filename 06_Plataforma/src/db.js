/*
 * Capa de datos — SQLite integrado en Node (node:sqlite, sin dependencias).
 * Fichero de base de datos en data/mediterra.db (persistente entre reinicios).
 */
const { DatabaseSync } = require('node:sqlite');
const path = require('node:path');
const fs = require('node:fs');

const DATA_DIR = path.join(__dirname, '..', 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });
const DB_PATH = process.env.DB_PATH || path.join(DATA_DIR, 'mediterra.db');

const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');

db.exec(`
CREATE TABLE IF NOT EXISTS barrios (
  name TEXT PRIMARY KEY,
  ppm  INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS agents (
  id   INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  zona TEXT,
  iniciales TEXT
);
CREATE TABLE IF NOT EXISTS opportunities (
  id        INTEGER PRIMARY KEY,
  owner     TEXT NOT NULL,
  barrio    TEXT NOT NULL,
  calle     TEXT,
  num       INTEGER,
  m2        INTEGER,
  hab       INTEGER,
  estado    TEXT,
  planta    TEXT,
  asc       TEXT,
  ext       TEXT,
  score     INTEGER,
  val       INTEGER,
  phone     TEXT,
  signals   TEXT,          -- JSON
  status    TEXT DEFAULT 'nueva',   -- nueva | captada | contactada | descartada
  cod_cli   TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS properties (
  id      INTEGER PRIMARY KEY,
  ref     TEXT UNIQUE,
  barrio  TEXT,
  tipo    TEXT,
  m2      INTEGER,
  price   INTEGER,
  dias    INTEGER,
  visitas INTEGER,
  estado  TEXT,            -- pub | neg | res
  sugerencia TEXT,
  agent_id INTEGER
);
CREATE TABLE IF NOT EXISTS leads (
  id        INTEGER PRIMARY KEY,
  name      TEXT,
  first     TEXT,
  canal     TEXT,
  property_ref TEXT,
  budget    INTEGER,
  tier      TEXT,
  score     INTEGER,
  signals   TEXT,          -- JSON
  alts      TEXT,          -- JSON (refs alternativas)
  mins_ago  INTEGER,
  responded INTEGER DEFAULT 0,
  resp_min  INTEGER,
  reply     TEXT,
  phone     TEXT,
  agent_id  INTEGER,
  status    TEXT DEFAULT 'nuevo',   -- nuevo | respondido | asignado | visita | cerrado
  cod_cli   TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS activities (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  type      TEXT,          -- captacion | lead_respuesta | asignacion | visita | llamada | valoracion
  entity    TEXT,          -- opportunity | lead | property
  entity_id INTEGER,
  message   TEXT,
  meta      TEXT,          -- JSON
  created_at TEXT DEFAULT (datetime('now'))
);
`);

function logActivity({ type, entity, entity_id, message, meta }) {
  db.prepare(
    'INSERT INTO activities (type, entity, entity_id, message, meta) VALUES (?,?,?,?,?)'
  ).run(type, entity || null, entity_id || null, message, meta ? JSON.stringify(meta) : null);
}

module.exports = { db, DB_PATH, logActivity };
