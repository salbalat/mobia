# Arquitectura — Mobia

## Identidad arquitectónica

- Tipo: `product`
- Capacidad: `real_estate_optimization`
- Ciclo de vida: `active` (servicio `mediterra` activo desde la carpeta Mobia; comprobado el 21-12-2026)
- Fuente de verdad de estado: `ESTADO.md`
- Relaciones: `factoria`

## Documentos y entradas canónicas

- `ESTADO.md`
- `01_Plan/Mediterra-IA_Plan-y-Arquitectura.docx`
- `09_Recepcionista-IA/docs/ARQUITECTURA.md`

## Frontera del proyecto

Este proyecto conserva su código, datos y reglas de dominio. Las capacidades compartidas de HomeAI, PPD, Factoría o MEISSON se consumen mediante contratos o integraciones documentadas; no deben copiarse sin una decisión explícita.

## Gobierno de cambios

Antes de modificar arquitectura se leen `ESTADO.md`, este índice, ADR existentes, pruebas y estado Git. Una reorganización física requiere verificar despliegue y rollback.

## Estructura y deuda

El índice no implica que la estructura física esté normalizada. Datos operativos, artefactos generados, backups y ejecutables que estén en la raíz se separarán solamente después de comprobar dependencias, despliegue y recuperabilidad.
