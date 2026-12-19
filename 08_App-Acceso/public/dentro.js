// Pantalla abierta DENTRO del Workspace (19-12-2026).
// El Workspace (index.html) abre Fichas para redes, Vídeo, Campañas, etc. en su zona central,
// sin salir a otra página. Cuando esta pantalla está metida ahí, se quita su menú propio
// (ya está el del Workspace a la izquierda) y sus enlaces a otras pantallas se abren
// también dentro del Workspace. Abierta sola, la pantalla funciona igual que antes.
(function () {
  if (window.self === window.top) return;
  document.documentElement.classList.add('dentro');
  var st = document.createElement('style');
  st.textContent = '.dentro .side{display:none!important}.dentro .app{grid-template-columns:1fr!important}';
  document.head.appendChild(st);
  function avisar(msg) { try { window.parent.postMessage(msg, location.origin); } catch (e) {} }
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    if (!a || a.target === '_blank') return;
    var u = new URL(a.href, location.href);
    if (u.origin !== location.origin) return;
    if (u.pathname === '/' || u.pathname === '/index.html') { e.preventDefault(); avisar({ mia: 'workspace' }); return; }
    if (u.pathname === '/login.html') { e.preventDefault(); window.top.location.href = '/login.html'; return; }
    if (/\.html$/.test(u.pathname)) { e.preventDefault(); avisar({ mia: 'abrir', ruta: u.pathname }); }
  }, true);
})();
