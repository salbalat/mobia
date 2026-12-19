const r = require('../src/fuentes/rastreador');
(async () => {
  const u = 'https://assets.gw.habitaclia.com/main.9e0294d6.js';
  const perm = await r.permitido(u); console.log('robots assets:', JSON.stringify(perm));
  if (!perm.permitido) return;
  const res = await r.pedir(u); if (!res.ok) return console.log('NO:', res.motivo);
  const t = res.html; console.log('bundle:', t.length, 'bytes');
  let n = 0;
  for (const m of t.matchAll(/.{0,160}isPrivate.{0,200}/g)) { n++; if (n <= 6) console.log('\n[' + n + ']', m[0].replace(/\s+/g, ' ')); }
  console.log('\nocurrencias isPrivate:', n);
  for (const m of [...t.matchAll(/.{0,60}(?:particular(?:es)?|\/s\?|searchParams|es-particular|de-particulares)[^\n]{0,100}/gi)].slice(0, 8)) console.log('URL?', m[0].replace(/\s+/g, ' '));
})().catch((e) => console.log('ERROR', e.message));
