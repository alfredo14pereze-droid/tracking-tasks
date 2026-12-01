-- API de Muse (agent-api): quién creó cada fila.
--   'app'    = la creaste tú en la app (valor por defecto; también queda en las filas que ya existen)
--   'agente' = la creó Muse por la Edge Function agent-api (la app la marca con 🤖)
-- Solo agrega columnas: no borra datos ni cambia permisos (RLS "own rows" sigue igual).
-- Se puede correr más de una vez.

alter table public.tasks       add column if not exists source text not null default 'app';
alter table public.quick_tasks add column if not exists source text not null default 'app';
alter table public.notes       add column if not exists source text not null default 'app';

-- Que la API de Supabase reconozca las columnas nuevas de inmediato.
notify pgrst, 'reload schema';

-- Verificación: deben salir 3 filas (text, NO, 'app'::text).
select table_name, column_name, data_type, is_nullable, column_default
from information_schema.columns
where table_schema = 'public' and column_name = 'source'
  and table_name in ('tasks', 'quick_tasks', 'notes')
order by table_name;
