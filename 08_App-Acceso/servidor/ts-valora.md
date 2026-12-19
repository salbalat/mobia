# Puerta «valora» (Tailscale Funnel): la página pública de valoración

Preparado el 17-12-2026. **Aún no está encendida**: hace falta el OK de Salvador.

Qué es: la página «Soy propietario · Valoración IA» (`publico/valoracion.html`) abierta a internet
(y, desde el 18-12-2026, el portal de compradores «Busco casa» en `/comprar`, ver `api/_compradores.js`),
para que un propietario pida su valoración y entre solo en la app como oportunidad **nueva, sin asignar**
(con la señal «Pide valoración en la web»; la reparte Dirección).

Cómo se separa de la app interna (la puerta «mediterra» sigue igual, solo para la agencia):

- La app abre un **segundo enchufe** (`MIA_SOCKET_PUBLICO`) que solo atiende `api/_publico.js`:
  la página, sus dos logos, la lista de barrios, la estimación y el envío del formulario.
  Login, panel, datos y cualquier otra ruta dan 404 por ahí (lo comprueba `node probar-web-publica.js`).
- Un contenedor Docker de Tailscale aparte, «valora», con **Funnel** (internet) hacia ese enchufe.
  Igual que «mediterra»: dentro no hay ningún servicio y no llega a nada más del servidor.
- Topes: 5 envíos por dirección y hora, 60 al día en total; campo trampa para robots; cuerpo máximo 8 KB.

Encenderla (una vez):

1. Tailscale (admin) → Access controls: permitir Funnel **solo** a este equipo, por ejemplo
   `"nodeAttrs": [{ "target": ["tag:valora"], "attr": ["funnel"] }]` y `"tagOwners": { "tag:valora": ["autogroup:admin"] }`.
   Guardar antes una copia de la regla, como `tailscale-politica-antes-2026-10-03.hujson`.
2. En `mediterra.service` ya va `MIA_SOCKET_PUBLICO`; `systemctl --user daemon-reload && systemctl --user restart mediterra`.
3. Contenedor:

       mkdir -p $HOME/datos/ts-valora
       docker run -d --name ts-valora --restart unless-stopped --dns 1.1.1.1 --dns 8.8.8.8 \
         -e TS_STATE_DIR=/var/lib/tailscale -e TS_USERSPACE=true -e TS_HOSTNAME=valora -e TS_ACCEPT_DNS=false \
         -v $HOME/datos/ts-valora:/var/lib/tailscale -v $HOME/datos/mediterra-enchufe:/sock \
         tailscale/tailscale:stable
       docker exec ts-valora tailscale status   # enlace de alta la primera vez (caduca al minuto: el arranque reintenta cada 60 s)
       docker exec ts-valora tailscale funnel --bg --https=443 unix:/sock/publico.sock

4. Comprobar desde fuera de Tailscale (el móvil con datos): `https://valora.<red>.ts.net/` abre la página,
   y `https://valora.<red>.ts.net/api/login` da 404.

Notas (19-12-2026): `--dns` hace falta porque el DNS del servidor (WSL) no funciona dentro del contenedor y sin él no llega el certificado.
Sin etiqueta: el permiso de Funnel ya lo da `autogroup:member` en la ACL. En vivo en https://valora.tailf13d1b.ts.net/comprar.

Apagarla: `docker exec ts-valora tailscale funnel --https=443 off` (o `docker stop ts-valora`).
La app interna no se entera.
