# Super-agente Jasper de scouting inmobiliario multi-portal

**Resumen:** agente que rastrea varios portales (Idealista, Fotocasa, Habitaclia, pisos.com…) para detectar oportunidades en tiempo real y captarlas antes que la competencia.

## Decisiones tomadas
- **Alcance del "captar" = TODO:** el agente cubre los tres roles a la vez → (a) fichar al propietario para llevar la venta, (b) detectar oportunidades de compra para inversores, (c) casar demandas de comprador con la cartera de Casas del Mediterráneo.

## Pendiente
- ¿Módulo dentro de Mediterra IA (`10_Scouting-Portales/`) o producto separado y reutilizable para otras inmobiliarias?
- Portales exactos y prioridad.
- Qué es "oportunidad" (señales): recién publicado + particular + zona X, precio N% bajo AVM, cambio de precio a la baja, republicaciones, urgencia (divorcio/herencia), etc.
- Cómo esquivar el bloqueo anti-scraping (Idealista Cloudflare + fingerprint; Fotocasa/Habitaclia también). Opciones: API oficial (limitada), scraping con proxies residenciales, feeds RSS/alertas email del propio portal, agregadores.
- Salida: aviso por WhatsApp/email al agente humano, ticket al CRM Inmovilla, dashboard en Mediterra IA.
- Frecuencia: tiempo real (webhook) vs polling cada N minutos.
- Legal: los ToS de los portales prohíben scraping; Idealista ha ganado sentencias. Decidir riesgo aceptable.

## Log de preguntas
- 2026-09-15 · Q1: ¿Qué significa "captar"? → **todo** (los tres roles).
