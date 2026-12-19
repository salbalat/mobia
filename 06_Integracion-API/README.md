# Conexión a la API de Inmovilla

Capa que conecta Mediterra IA con datos reales de Inmovilla. Un navegador no puede
llamar al CRM directamente (CORS y, sobre todo, el token no debe exponerse), así que
hay un **proxy** que guarda el token en el servidor y entrega JSON limpio al front.

```
Inmovilla (API REST, token)  →  proxy (server.js)  →  /api/...  →  prototipo / demo
```

## Archivos
- **server.js** — proxy Express. Endpoints: `/api/opportunities`, `/api/leads`, `/api/cartera`, `/api/valuation`, `/api/health`.
- **inmovilla.js** — adaptador: traduce la API de Inmovilla al formato del front. Contiene los puntos a configurar (`>>> CONFIGURAR`).
- **.env.example** — plantilla de credenciales.
- **demo-conexion.html** — página que muestra el front consumiendo el proxy en vivo.

## Arrancar (modo simulado, sin credenciales)
```bash
cd 06_Integracion-API
npm install
npm start            # http://localhost:4000  [modo mock]
```
Abre **demo-conexion.html** en el navegador: verás valoración, oportunidades y leads
servidos por el proxy (badge "fuente: mock").

## Conectar a Inmovilla real
1. En Inmovilla: Ajustes → **Token para API rest** → copia el token.
2. Copia `.env.example` a `.env` y rellena:
   ```
   INMOVILLA_TOKEN=tu_token
   INMOVILLA_BASE=...        # base real de la doc de Inmovilla
   MOCK_MODE=false
   ```
3. En **inmovilla.js**, ajusta los puntos `>>> CONFIGURAR` (rutas de endpoints, cabecera
   de autenticación y nombres de campos) según la documentación de desarrollo de Inmovilla.
4. `npm start` → el proxy ya sirve datos reales (badge "fuente: inmovilla").

## Conectar el prototipo del agente
En `02_Prototipo`, sustituir la generación de datos simulados por llamadas a
`fetch('http://localhost:4000/api/...')`. La demo `demo-conexion.html` es la referencia
del formato de cada endpoint.

## Producción
En real, este proxy se sustituye/!complementa por **n8n** (como en la spec de leads P1):
n8n mantiene el token, recibe webhooks de portales y sincroniza con Inmovilla.

> Lo único que falta para datos reales: el **token** y los **endpoints** exactos de la
> documentación de Inmovilla. Toda la arquitectura ya está montada y probada en modo mock.
