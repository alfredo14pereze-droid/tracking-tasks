-- v2 · Sección "Plan 2027" (tablero del plan anual).
-- Una sola tabla con lo que no existía en Flowday: los 3 accionables de cada día, la semana (resultado,
-- accionables y revisión), los entregables de cada mes, las métricas del año y la ruta de aprendizaje.
-- Los hábitos NO van aquí: el plan usa los hábitos que ya tienes (habits + habit_weeks).
-- No borra ni cambia datos. Se puede correr más de una vez.

create table if not exists public.plan_data (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind text not null check (kind in ('dia', 'semana', 'mes', 'metrica', 'config')),
  key text not null,              -- dia: AAAA-MM-DD · semana: lunes AAAA-MM-DD · mes: AAAA-MM · metrica: nombre · config: nombre
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  unique (user_id, kind, key)
);

alter table public.plan_data enable row level security;
drop policy if exists "own rows" on public.plan_data;
create policy "own rows" on public.plan_data for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update, delete on public.plan_data to authenticated;

-- Verificación: la tabla y su política.
select 'tabla' as que, table_name as nombre from information_schema.tables where table_schema = 'public' and table_name = 'plan_data'
union all
select 'política', policyname from pg_policies where schemaname = 'public' and tablename = 'plan_data';
