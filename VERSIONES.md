# 🗺️ VERSIONES — Casas del Mediterráneo (Mediterra IA)

> Índice único y numerado de TODAS las versiones/apps, para no volver a
> confundirlas. **Regla de oro: se trabaja SIEMPRE sobre la V1 (la buena), en
> esta carpeta principal, y NO se despliega a producción sin permiso explícito.**
> Última actualización: 2026-09-20 (v1.1.0).

---

## ⭐ V1 — LA BUENA (canónica, la última) → trabajar SIEMPRE aquí

| | |
|---|---|
| **Carpeta** | `08_App-Acceso/` |
| **Proyecto Vercel** | `mediterra-app` |
| **URL en vivo** | https://mediterra-app.vercel.app |
| **Landing de acceso** | https://mediterra-app.vercel.app/login.html |
| **Qué tiene** | Login como **director o vendedor**, **gestión de vendedores** (`src/users.js`, `src/auth.js`), **firmas electrónicas** (`src/docusign.js`), workspace del agente, panel de dirección, valoración IA, cartera, leads, telefonista IA + Catastro, **Scouting de oportunidades** (`scouting.html`, `/api/scouting`, desde v1.1.0) |
| **Páginas** | `login.html` · `index.html` · `direccion.html` · `scouting.html` |
| **Datos** | **Firestore** (`onyourmove-app`, colecciones `med_*`, vía `api/_firestore.js`) desde v1.1.0. El Supabase compartido (`nnudxnwqexrbdygghdbv`) está pausado desde el 27-08 y solo queda como reserva. |
| **Versión** | **v1.1.0** (2026-09-20) — etiqueta git `v1.1.0` |
| **Estado** | ✅ **ESTA es la app buena. Cualquier función nueva (telefonista IA, Catastro) va AQUÍ.** |

---

## 📦 Resto de versiones (para referencia — NO son la buena)

| # | Carpeta | Vercel | URL | Qué es | Estado |
|---|---|---|---|---|---|
| **V2** | `06_Plataforma/` | `mediterra-ia` | mediterra-ia.vercel.app | Plataforma **anterior**: sin login, sin vendedores, sin firmas | ⚠️ **ANTIGUA — no usar como base ni desplegar** |
| V3 | `06_Integracion-API/` | — | — | Backend de pruebas de integración Inmovilla | 🔌 Solo API, no es web |
| V4 | `09_Recepcionista-IA/` | *(eliminado)* | — | Código suelto de la telefonista+Catastro (se hizo por error, fuera de la app buena) | 📁 Solo código; su despliegue suelto ya se borró |
| **V5** | `10_SuperAgente-Scouting/` | — | — | **Motor de scouting** (v1.0.0): rastrea fotocasa/habitaclia/pisos.com obedeciendo robots.txt, compara precio pedido con la mediana de su barrio y exporta `data/oportunidades.json` para la V1 | ⚙️ Módulo del servidor, no es web. Se ejecuta con `node cli.js exportar` |

---

## 🗂️ Carpetas de apoyo (no son apps desplegables)

`01_Plan` (documentos) · `02_Prototipo` · `03_Panel-Direccion` (HTML suelto) ·
`04_Material-base` · `05_Presentacion` · `07_Automatizacion-n8n` (workflow n8n).

---

## ✅ Reglas fijas (para no volver a cagarla)

1. **La versión buena es la V1 = `08_App-Acceso` = `mediterra-app.vercel.app`.** Punto.
2. **Trabajar en la carpeta principal DEL SERVIDOR** `/home/perrix/Proyectos/CasasDelMediterraneo/` (ssh perrix@100.89.139.18), nunca en copias de `.claude/worktrees/`. La carpeta `~/Documents/Claude/Projects/CasasDelMediterraneo/` del Mac es un **duplicado a limpiar** (ver TRASPASO-2026-09-15.md).
3. **No desplegar a producción sin permiso explícito.** Claude edita y enseña el cambio; Salvador despliega o autoriza.
4. Ante cualquier duda de "¿cuál es la última?" → **mirar este archivo**.
5. **Despliegue desde el servidor**: copia SIN `.git` + `npx vercel --prod --yes --archive=tgz` (Vercel bloquea si el autor del commit no es la cuenta; ver ESTADO.md).

---

## 🧾 Historial de versiones de la V1 (`08_App-Acceso`)

| Versión | Fecha | Qué cambia | Commit |
|---|---|---|---|
| **v1.1.0** | 2026-09-20 | **Persistencia en Firestore** (`api/_firestore.js`, REST + JWT con `node:crypto`, sin dependencias; Firestore > Supabase > memoria): producción vuelve a dejar entrar tras semanas con el Supabase pausado. **Scouting de oportunidades** integrado: `scouting.html`, `GET /api/scouting`, botón en el menú, datos de `10_SuperAgente-Scouting` v1.0.0. Excepciones en `.gitignore`/`.vercelignore` para el JSON. Desplegado y verificado con login real. | `bb20017` · `b21accc` · `7914057` |
| v1.0.0 | 2026-07-14 | Login con roles, vendedores, firmas, telefonista IA + Catastro. | `6656f6c` |
