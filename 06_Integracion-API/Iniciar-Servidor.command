#!/bin/bash
# Doble clic para arrancar el servidor de datos de Mediterra IA (proxy de Inmovilla).
cd "$(dirname "$0")" || exit 1
clear
echo "======================================================"
echo "  Mediterra IA — Servidor de datos (proxy Inmovilla)"
echo "======================================================"
echo ""

if ! command -v node >/dev/null 2>&1; then
  echo "⚠️  Necesitas Node.js instalado: https://nodejs.org (versión 18 o superior)."
  echo ""
  read -r -p "Pulsa Enter para cerrar..."
  exit 1
fi

if [ ! -d node_modules ]; then
  echo "Instalando dependencias (solo la primera vez)..."
  npm install || { echo "❌ Falló npm install."; read -r -p "Enter para cerrar..."; exit 1; }
  echo ""
fi

# Si no hay .env, arranca en modo simulado (mock).
if [ ! -f .env ]; then
  echo "ℹ️  Sin .env -> arrancando en MODO SIMULADO (datos de demo)."
  echo "    Para datos reales: copia .env.example a .env y pon tu token de Inmovilla."
  echo ""
fi

echo "▶️  Servidor en  http://localhost:4137"
echo "   Abre  demo-conexion.html  para ver los datos."
echo "   (Ctrl + C para detener el servidor)"
echo "------------------------------------------------------"
npm start

echo ""
read -r -p "Servidor detenido. Pulsa Enter para cerrar..."
