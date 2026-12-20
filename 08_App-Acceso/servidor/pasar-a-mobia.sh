#!/usr/bin/env bash
# 20-12-2026: la app arranca desde la carpeta Mobia (lo eligió Salva).
# Guarda copia de los 3 servicios instalados, cambia solo su carpeta y reinicia la app.
# Si la app no queda en marcha, vuelve a poner las copias.
set -u
U="$HOME/.config/systemd/user"
C="$HOME/datos/copias-servicios/$(date +%Y%m%d-%H%M%S)"
S="mediterra mediterra-copia scouting-diario"
mkdir -p "$C"
for s in $S; do cp -a "$U/$s.service" "$C/"; done
echo "Copia guardada en $C"
for s in $S; do sed -i 's#%h/Proyectos/CasasDelMediterraneo/#%h/HomeAI-Consolidado/core/proyectos/Mobia/#' "$U/$s.service"; done
systemctl --user daemon-reload
systemctl --user restart mediterra.service
sleep 4
if systemctl --user is-active --quiet mediterra.service; then
  echo "La app está en marcha desde: $(readlink -f /proc/$(systemctl --user show -p MainPID --value mediterra.service)/cwd)"
  echo "Logo Mobia en la entrada: $(curl -s http://100.89.139.18:8330/login.html | grep -c mobia-logo) (1 o más = bien)"
  echo "TODO BIEN"
else
  echo "La app no arrancó: vuelvo a como estaba."
  for s in $S; do cp -a "$C/$s.service" "$U/"; done
  systemctl --user daemon-reload
  systemctl --user restart mediterra.service
  sleep 4
  systemctl --user is-active mediterra.service
fi
