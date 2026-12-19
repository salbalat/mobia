# Mobia — App con acceso (dirección + vendedores)

Evolución de `06_Plataforma` con **login y roles**. Misma lógica (AVM, scoring, CRUD,
persistencia Supabase) + control de acceso.

**Dónde corre:** servidor propio, `http://100.89.139.18:8330/login.html`, solo por Tailscale.
Vercel y Supabase ya están apagados; lo de abajo sobre Supabase queda como historia (ver `ESTADO.md`).

## Roles
- **Dirección** (`direccion`): ve todo, el Panel de Dirección y la actividad. Acceso total.
- **Vendedor** (4 cuentas): su workspace; en *Leads* solo ve los suyos (filtrado por agente).

## Usuarios
Definidos en la variable de entorno **`MIA_USERS`** (JSON con contraseñas cifradas con scrypt;
los hashes viven solo en el servidor, no en la base de datos). Por defecto en local (sin esa
variable) hay usuarios de desarrollo con contraseña `mediterra`.

Para cambiar/añadir usuarios: regenerar el JSON (hash con `src/auth.hashPassword`), guardarlo en la
caja de claves del servidor (`propio/casasdelmediterraneo/mia_users`, la lee `arrancar-en-servidor.mjs`)
y reiniciar `mediterra.service`.

## Acceso (sesión)
- Login propio: `POST /api/login` → cookie de sesión **firmada (HMAC-SHA256, HttpOnly, 12 h)**.
  Secreto en env `SESSION_SECRET`. `GET /api/me`, `POST /api/logout`.
- Todas las rutas `/api/*` (salvo `health`, `login`, `me`) requieren sesión.
  `dashboard`, `activities` y `diag` son **solo dirección**.

## Arranque local
```bash
cd 08_App-Acceso
node server.js      # puerto 4140; sin MIA_USERS usa usuarios de desarrollo
```

## Base de datos
Tablas en el **esquema dedicado `mediterra`** del proyecto Supabase `onyourmove` (separadas del
esquema `public` de esa app). La app las usa vía la env `SUPABASE_SCHEMA=mediterra` (PostgREST
con cabecera `Accept-Profile`/`Content-Profile`). Ver `supabase/schema.sql`.

Si en el futuro se quiere un **proyecto Supabase 100% aparte** (requiere Supabase Pro o liberar
un proyecto activo): aplicar `supabase/schema.sql` allí y cambiar `SUPABASE_URL`/`SUPABASE_KEY`
(y quitar `SUPABASE_SCHEMA` si se usa `public`).

### Seguridad pendiente (antes de datos personales reales)
Pasar de la clave **anon** a **service_role** (env `SUPABASE_KEY`) y eliminar las políticas
permisivas `med_all`, para que solo el servidor acceda a los datos.

_Casas del Mediterráneo · Mobia · Junio 2026_
