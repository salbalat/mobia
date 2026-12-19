# Puerta «mediterra» (Tailscale) — cómo entra la agencia

Decidido el 03-10-2026. La agencia entra por Tailscale, compartiendo **solo** el equipo
«mediterra» (no HomeAI): un invitado únicamente llega al equipo que se le comparte.

- «mediterra» es un tailscaled dentro de un contenedor Docker (`ts-mediterra`, imagen oficial
  `tailscale/tailscale:stable`, `--restart unless-stopped`). Estado en `~/datos/ts-mediterra/`.
- Dentro del contenedor no hay ningún servicio. La única salida hacia la app es un enchufe local
  (`~/datos/mediterra-enchufe/app.sock`, `MIA_SOCKET` en `mediterra.service`), montado en `/sock`.
- `tailscale serve` en el contenedor: `https://mediterra.tailf13d1b.ts.net` → `unix:/sock/app.sock`.

Por qué en contenedor: en modo userspace sobre el propio servidor, tailscaled reenvía las conexiones
a los servicios de 127.0.0.1 del servidor. Comprobado el 03-10: desde el Mac, por esa versión, se
llegaba a 22, 3000, 6379, 8114, 8130, 8310… Se apagó al momento sin compartirla.

Comprobado con el contenedor (03-10, desde el Mac): de los 88 puertos que escucha el servidor, por
«mediterra» solo responde el 443 (la app). Login real y panel de dirección por esa dirección: OK.

Arrancarlo de cero (si se pierde el contenedor; el estado conserva la identidad):

    docker run -d --name ts-mediterra --restart unless-stopped \
      -e TS_STATE_DIR=/var/lib/tailscale -e TS_USERSPACE=true -e TS_HOSTNAME=mediterra -e TS_ACCEPT_DNS=false \
      -v $HOME/datos/ts-mediterra:/var/lib/tailscale -v $HOME/datos/mediterra-enchufe:/sock \
      tailscale/tailscale:stable
    docker exec ts-mediterra tailscale serve --bg --https=443 unix:/sock/app.sock

Compartir con alguien: Tailscale (admin) → Machines → mediterra → Share. Retirar: lo mismo, quitar.
La regla de acceso de Tailscale NO se ha cambiado (copia de la de siempre: `tailscale-politica-antes-2026-10-03.hujson`).
