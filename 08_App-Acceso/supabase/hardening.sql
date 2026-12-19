-- Mobia — Endurecimiento de seguridad de la base de datos
-- =================================================================
-- OBJETIVO: que SOLO el servidor (con la clave service_role) acceda a los datos,
-- y que la clave pública (anon) ya NO pueda leer ni escribir las tablas med_*.
--
-- PASOS (hacer en este orden para no cortar el servicio):
--   1. En Supabase → Settings → API, copia la clave "service_role".
--   2. En Vercel (proyecto mediterra-app) → Settings → Environment Variables:
--        SUPABASE_KEY = <service_role>      (sustituye a la anon actual)
--      Redespliega (vercel --prod). El servidor sigue funcionando: el service_role
--      se salta RLS, así que no necesita políticas.
--   3. Ejecuta este script (Supabase → SQL Editor) para CERRAR el acceso anon.
--
-- Tras esto: la clave anon (que puede estar en otras apps) deja de poder tocar med_*.

do $$
declare t text;
begin
  foreach t in array array['med_barrios','med_agents','med_opportunities','med_properties','med_leads','med_activities']
  loop
    -- elimina la política permisiva (anon/authenticated) — el service_role no la necesita
    execute format('drop policy if exists med_all on mediterra.%I;', t);
    -- revoca privilegios directos a las claves públicas
    execute format('revoke all on mediterra.%I from anon, authenticated;', t);
    -- RLS queda activado y SIN políticas => acceso denegado salvo service_role
    execute format('alter table mediterra.%I enable row level security;', t);
  end loop;
  revoke usage on schema mediterra from anon, authenticated;
end $$;

-- Verificación rápida (debe devolver 0 políticas en el esquema mediterra):
-- select count(*) from pg_policies where schemaname='mediterra';
