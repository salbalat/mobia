# API de Inmovilla — referencia (resumen de la doc oficial)

Fuente: https://procesos.apinmo.com/api/v1/apidoc/ (Documentación API REST v1 Inmovilla).

## Conexión
- **Base URL:** `https://procesos.inmovilla.com/api/v1` (solo HTTPS).
- **Auth:** cabecera `Token: <token>` + `Content-Type: application/json`.
- **Token:** Inmovilla → Ajustes → Opciones → "Token para API Rest" (asociado a la agencia).
  Caduca tras 3 meses sin actividad.
- Nota oficial: la API no es para cargas masivas diarias.

## Secciones y endpoints

### ENUMS  (valores de catálogo)
- `GET /enums/` → Calidades, Tipos, Países, Ciudades, **Zonas**, Tipos de Seguimiento.
  Sirven para traducir `key_zona` → barrio y `key_tipo` → tipo de inmueble.

### CLIENTES
- `GET /clientes/?cod_cli=...` — Solicitar cliente.
- `POST /clientes/` — Crear · `PUT /clientes/` — Editar · `DELETE /clientes/{cod_cli}`.
- `GET /clientes/buscar/` — Buscar cliente.
- Campos: cod_cli, nombre, apellidos, nif, email, calle, numero, planta, puerta,
  escalera, cp, localidad, provincia, pais, nacionalidad, telefono1/2/3…

### PROPIEDADES / PROSPECTOS
- `GET /propiedades/?cod_ofer=...` — Solicitar propiedad o prospecto.
- `POST /propiedades/` — Crear.
- `GET /propiedades/` — Listar propiedades y prospectos (cod_ofer, ref, nodisponible, prospecto, fechaact).
- `GET /propiedades/` — Información extra.
- `GET /propiedades/` — **Leads** (params: dateStart, dateEnd, page).
  Cada lead: date, language, source, contact_firstname, contact_lastname,
  contact_phone, contact_mobile, contact_email, message.
- Campos de propiedad: cod_ofer, ref, precio, precioinmo, key_zona, key_tipo, key_loca,
  calle, numero, planta, banyos, nodisponible…

### PROPIETARIOS
- `GET /propietarios/?cod_cli=...` — Solicitar · `POST` Crear · `PUT` Editar · `DELETE /propietarios/{cod_cli}`.
- Campos: cod_cli, nombre, apellidos, nif, email, calle, numero, telefono1/2/3,
  fechanacimiento, propiedades[], cod_ofer, ref…

### SEGUIMIENTOS
- Gestión de seguimientos/acciones sobre clientes y propiedades (para estado de leads).

## Mapeo a Mediterra IA (ver `inmovilla.js`)
- **Cartera** ← `GET /propiedades/` (prospecto=0) + enums para zona/tipo.
- **Leads** ← `GET /propiedades/` (leads, dateStart/dateEnd/page) → nombre, teléfono, canal (source), mensaje.
- **Captación** ← `GET /propietarios/` (luego se calcula el Índice de Captación).

## Pendiente de confirmar con 1 llamada de prueba
- Ruta/param exacto del listado de **Leads** (`/propiedades/leads/` vs `?leads=1`).
- Nombre del campo de **superficie** y **habitaciones** en la propiedad.
