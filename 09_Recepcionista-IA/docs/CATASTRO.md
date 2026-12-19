# Integración con el Catastro

Permite, durante la llamada o desde la plataforma, **localizar un inmueble** y
obtener un **informe directo** con datos oficiales.

## Servicios usados (Servicios Web Libres del Catastro)

Son **gratuitos** y **no requieren clave de API**. Fuente oficial:
<https://www.catastro.hacienda.gob.es/ws/Webservices_Libres.pdf>

Base: `http://ovc.catastro.meh.es/ovcservweb/OVCSWLocalizacionRC`

| Función nuestra | Endpoint Catastro | Para qué |
|---|---|---|
| `consultaPorReferenciaCatastral` | `/OVCCallejero.asmx/Consulta_DNPRC` | Datos del inmueble a partir de su **referencia catastral**. |
| `consultaPorDireccion` | `/OVCCallejero.asmx/Consulta_DNPLOC` | Datos a partir de la **dirección postal**. |
| `referenciaPorCoordenadas` | `/OVCCoordenadas.asmx/Consulta_RCCOOR` | **Referencia catastral** a partir de coordenadas (lat/long). |

## Endpoints de nuestra API

Todos exigen la cabecera `x-webhook-secret`.

```
POST /tools/catastro/por-referencia
  body: { "provincia": "VALENCIA", "municipio": "VALENCIA", "rc": "REF_CATASTRAL" }

POST /tools/catastro/por-coordenadas
  body: { "lat": 39.4699, "lon": -0.3763 }        # SRS por defecto EPSG:4326

POST /tools/catastro/por-direccion
  body: { "provincia":"VALENCIA","municipio":"VALENCIA","sigla":"CL","calle":"COLON","numero":"1" }
```

Respuesta de ejemplo (por referencia):

```json
{
  "ok": true,
  "informe": {
    "referenciaCatastral": "…",
    "localizacion": "CL EJEMPLO 1 Es:1 Pl:2 Pt:3 46001 VALENCIA (VALENCIA)",
    "uso": "Residencial",
    "superficieConstruidaM2": "95",
    "antiguedad": "1998",
    "provincia": "VALENCIA",
    "municipio": "VALENCIA"
  },
  "xml": "…respuesta oficial íntegra…"
}
```

## Notas importantes

- El Catastro devuelve **datos catastrales no protegidos** (uso, superficie,
  año, localización). **No** incluye la **titularidad** (el propietario), que
  es un dato protegido y no se sirve por estos servicios libres.
- Para un informe registral de **titularidad/cargas** haría falta el
  **Registro de la Propiedad** (servicio de pago, aparte). Dímelo si lo quieres
  y lo añadimos como módulo separado.
- Las respuestas son XML; extraemos los campos clave y devolvemos el XML íntegro
  por si se quiere ampliar. Si se necesita un parseo más robusto, se puede añadir
  `fast-xml-parser` como dependencia.
- Verifica el `uso`/campos con una referencia real la primera vez: el esquema del
  Catastro varía según el tipo de inmueble (urbano, rústico, con/sin construcción).
