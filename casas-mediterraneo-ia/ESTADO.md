# Casas del Mediterráneo — IA en el sector inmobiliario — ESTADO (este documento MANDA)

> **Antes de tocar, probar o "arreglar" nada: LEE este ESTADO.md y el git** (`git branch -a`, `git log --all --oneline`).
> No rehagas de cero lo que ya existe: casi siempre está en otra rama o en el historial. Consolidar por fusión.

Última actualización: 2026-12-17 (revisado a mano contra el contenido real del repo).

## Qué es
Proyecto de **implantación de IA en la agencia** (documentación + diseño), no una app en marcha. Incluye las **maquetas de diseño** de la futura web/app (ver abajo), una **presentación** (`materiales/Casas_del_Mediterraneo.pptx`, 23 diapositivas con notas del orador: mercado de Valencia, la paradoja de la IA y los 7 errores, IA por áreas, marco legal RGPD/AI Act, ventaja de los 30 años, hoja de ruta de 12 semanas, KPIs, ROI, dashboard y conclusiones), un **dashboard HTML interactivo** (`Mediterra-IA-Dashboard.html`) y una metodología de ROI (`ROI-IA-Inmobiliaria.md`). Identidad visual de marca: arena `#DFCCAF` + carbón `#232323`, tipografía Helvetica/Arial. Elaborado en junio de 2026.

## Estado y ramas
- Rama principal: `master`. 3 commits, el último `9e702f6` (28-ago-2026, este ESTADO.md). Sin ramas de trabajo abiertas.
- Proyecto parado desde agosto de 2026.

## Contenido real
- `casas-del-mediterraneo/project/` — paquete *handoff* de Claude Design: 17 pantallas HTML estáticas (`*.dc.html`): Inicio, Casas del Mediterraneo, Ficha de Propiedad, Valoración IA, Asistente IA, Asistente WhatsApp, Panel del Agente, Redactor de Fichas, Home Staging IA, Obra Nueva, Configurador Obra Nueva, Luxury, Soy Propietario, Soy Promotor, Logo IA y dos versiones de la presentación del proyecto IA. Más logos, capturas y PDFs de referencia en `uploads/`.
- `Mediterra-IA-Dashboard.html` — dashboard estático con datos del proyecto.
- `ROI-IA-Inmobiliaria.md` — metodología para medir el ROI.
- `materiales/` — pptx, PDFs, logos y el zip del handoff de diseño.

## Stack y despliegue
- Sin stack de ejecución: no hay `package.json`, backend, base de datos ni IA conectada. Las maquetas son prototipos de diseño (solo cargan Google Fonts) pensados para reconstruirse en la app real.
- Sin despliegue: todo se abre en local en el navegador / PowerPoint.

## Dónde corre / dispositivos
En ningún servidor. Dashboard y maquetas se abren en local en el navegador; la presentación en PowerPoint.

## Decisiones y lo que se probó/descartó
- Decisión operativa de repositorio: reorganizar los binarios a `materiales/` y dejar de trackear el lock de PowerPoint. Nada más consta como decisión de producto.
- Existe `ROI-IA-Inmobiliaria.md` con la metodología para medir el retorno de la IA.

## Repositorios relacionados (todos de salbalat, privados)
- **`salbalat/CasasDelMediterraneo`** — proyecto hermano con código (plataforma Mediterra IA, Node.js + Supabase según notas previas). Último cambio: 12-dic-2026. Es el más activo.
- `salbalat/mediterra-ia` — último cambio 5-ago-2026 (contenido por revisar).
- `salbalat/mediterra-ia-entregables` — último cambio 28-ago-2026 (contenido por revisar).
- Este repo (`casas-mediterraneo-ia`) es el paquete de diseño + documentación; no confundir con los anteriores.

## Pendiente / próximos pasos
- Revisar `CasasDelMediterraneo` y decidir si las maquetas de este repo se construyen allí.
- Revisar qué aportan `mediterra-ia` y `mediterra-ia-entregables` y si sobran o se fusionan.
