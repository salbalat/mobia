/*
 * Auditoría append-only con cadena de hashes: qué vio el agente, en qué orden.
 * Sirve para poder demostrar, ante el cliente o ante quien pregunte, de dónde salió
 * cada dato de una oportunidad. Sin dependencias: crypto de Node.
 */
const { createHash } = require('node:crypto');

class Auditoria {
  constructor() {
    this.eventos = [];
    this.prev = 'genesis';
  }

  /** Registra un evento encadenado al anterior. */
  anota(event, datos = {}) {
    const at = new Date().toISOString();
    const payload = JSON.stringify({ event, datos, at, prev: this.prev });
    const hash = createHash('sha256').update(payload).digest('hex').slice(0, 16);
    this.eventos.push({ event, prev: this.prev, hash, at, datos });
    this.prev = hash;
    return hash;
  }

  /** Comprueba que nadie ha tocado la cadena. */
  verificar() {
    let prev = 'genesis';
    for (const e of this.eventos) {
      const payload = JSON.stringify({ event: e.event, datos: e.datos, at: e.at, prev });
      const hash = createHash('sha256').update(payload).digest('hex').slice(0, 16);
      if (hash !== e.hash || e.prev !== prev) return { ok: false, roto_en: e.event };
      prev = hash;
    }
    return { ok: true, eventos: this.eventos.length };
  }

  toJSON() { return this.eventos; }
}

module.exports = { Auditoria };
