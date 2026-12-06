-- Rendez-vous possibles 7 jours sur 7 : certains closers travaillent le
-- week-end. Les horaires par défaut (closer qui n'a rien réglé, ou secours
-- quand tout est pris) couvrent donc aussi le samedi et le dimanche.
-- Un closer qui ne travaille pas le week-end règle ses propres horaires.
create or replace function public.horaires_defaut()
returns table (jour smallint, debut time, fin time) language sql immutable as $$
  select j::smallint, p.debut, p.fin
  from generate_series(1, 7) j
  cross join (values ('09:00'::time, '12:00'::time), ('14:00'::time, '18:00'::time)) p(debut, fin);
$$;
