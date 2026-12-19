#!/bin/bash
# Doble clic para arrancar Mediterra IA y abrir el navegador.
cd "$(dirname "$0")" || exit 1
[ -f .env ] && export $(grep -v '^#' .env | xargs) 2>/dev/null
PORT="${PORT:-4137}"
echo "Arrancando Mediterra IA en http://localhost:$PORT ..."
( sleep 1.5; open "http://localhost:$PORT/" ) &
node server.js
