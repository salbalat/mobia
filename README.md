# Mobia

Proyecto propio de Mobia (inmobiliaria). Nace el 19-12-2026 como copia de Casas del Mediterráneo (repo `salbalat/CasasDelMediterraneo`, versión 7bc4420) con todas las mejoras hechas: nombre y logo Mobia, fichas para redes, portal y app de compradores, zonas libres. Logos en `logo/`.

Plataforma de optimización inmobiliaria con IA.

## Contenido del Proyecto

- `01_Plan/` — Documentos de estrategia: Resumen Ejecutivo, Business Case, Plan de Producción, Cumplimiento Legal
- `02_Prototipo/` — Prototipo inicial HTML/UI
- `03_Panel-Direccion/` — Panel de dirección para supervisión
- `05_Presentacion/` — Presentación ejecutiva (PowerPoint)
- `06_Plataforma/` — Plataforma demo (Node.js + SQLite)
- `08_App-Acceso/` — **App principal en producción** (Node.js + SQLite en servidor propio + acceso con roles)
- `07_Automatizacion-n8n/` — Configuración de n8n para automatización

## Tecnología

- **Backend:** Node.js 22 sin dependencias externas
- **Frontend:** HTML5 + JavaScript vanilla
- **Base de datos:** SQLite en el servidor propio (Supabase y Firestore ya apagados)
- **Hosting:** servidor propio de Salvador, solo por Tailscale (Vercel ya apagado)
- **Auth:** Sesiones HMAC-SHA256 + scrypt
- **Integraciones:** Inmovilla (CRM), WhatsApp, Calendly, DocuSign (mock)

## Dónde corre

- **App con acceso:** `http://100.89.139.18:8330`, solo desde la red privada (Tailscale). Ver `ESTADO.md`.
- La antigua dirección de Vercel (`mediterra-app.vercel.app`) ya no es la app: está apagada.
- **Usuarios y contraseñas:** no se escriben aquí. En el servidor salen de la caja de claves (`propio/casasdelmediterraneo/mia_users`); ver `08_App-Acceso/README.md`.

## Stack Clave

- Automatic Valuation Model (AVM) — valoración inmuebles
- Dual scoring: captación (propietarios) + lead scoring (compradores)
- <5 min auto-response en leads
- Mock-first architecture (activa con token)

## Estructura de Carpetas

```
├── 01_Plan/                    # Docs strategy & legal
├── 02_Prototipo/              # Initial mockups
├── 03_Panel-Direccion/        # Director dashboard
├── 05_Presentacion/           # Pitch deck
├── 06_Plataforma/             # Demo (local)
├── 08_App-Acceso/             # **PRODUCCIÓN**
│   ├── api/index.js           # Backend handler
│   ├── public/
│   │   ├── index.html         # Workspace agentes
│   │   ├── direccion.html     # Director panel
│   │   └── login.html         # Login screen
│   ├── src/
│   │   ├── avm.js             # Valuation engine
│   │   ├── scoring.js         # Scoring engines
│   │   ├── inmovilla.js       # CRM adapter
│   │   ├── whatsapp.js        # Auto-reply
│   │   ├── docusign.js        # E-signatures
│   │   ├── auth.js            # Authentication
│   │   └── users.js           # Users DB
│   ├── supabase/
│   │   ├── schema.sql         # DB schema
│   │   └── hardening.sql      # Security hardening
│   ├── (.env)                 # No está en Mobia: en el servidor las claves salen de la caja
│   ├── vercel.json            # Vercel config
│   └── server.js              # Dev server
└── 07_Automatizacion-n8n/     # n8n workflows

```

## Próximos Pasos

1. ✅ Demo operativa en local
2. ✅ En el servidor propio por Tailscale (Vercel ya apagado)
3. ⏳ Obtener token Inmovilla → `MOCK_MODE=false`
4. ⏳ Cambiar la contraseña de demo en la caja del servidor (sigue en el historial de git)
5. ⏳ Producción real con datos de Casas del Mediterráneo

## Desarrollo Local

```bash
cd 08_App-Acceso
npm install
npm start
# Abre http://localhost:4140/login.html
```

En local, sin la variable `MIA_USERS`, la app usa usuarios de desarrollo (ver `08_App-Acceso/src/users.js`).
Las contraseñas reales no se escriben en el repositorio.

---

**Proyecto:** Mobia · Valencia
**Última actualización:** 21-12-2026
