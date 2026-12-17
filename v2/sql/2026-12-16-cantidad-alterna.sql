-- Cantidad alterna en tareas recurrentes (16-dic-2026).
-- alt_amounts = "1,2@2026-12-16": el primer valor toca esa fecha y luego rota día con día.
-- La app muestra "· toca N" junto al título según la fecha de cada copia.
alter table public.tasks add column if not exists alt_amounts text;

-- Neotrex: hoy (16-dic) 1 pastilla, mañana 2, y así.
update public.tasks
   set alt_amounts = '1,2@2026-12-16'
 where is_recurring and title ilike '%neotrex%';

notify pgrst, 'reload schema';

select title, due_date, status, alt_amounts from public.tasks
 where title ilike '%neotrex%' order by due_date desc limit 10;
