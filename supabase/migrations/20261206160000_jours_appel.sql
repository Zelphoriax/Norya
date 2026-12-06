-- Pas d'appel le week-end ni les jours fériés : une prochaine action qui y
-- tombe glisse au premier jour ouvré. Les RDV posés avec un closer gardent
-- leur date. Même règle que le CRM, ici en filet de sécurité.

create or replace function public.paques(an integer)
returns date language plpgsql immutable as $$
declare a int; b int; c int; d int; e int; f int; g int; h int; i int; k int; l int; m int;
begin
  a := an % 19; b := an / 100; c := an % 100; d := b / 4; e := b % 4; f := (b + 8) / 25; g := (b - f + 1) / 3;
  h := (19 * a + b - d - g + 15) % 30; i := c / 4; k := c % 4; l := (32 + 2 * e + 2 * i - h - k) % 7;
  m := (a + 11 * h + 22 * l) / 451;
  return make_date(an, (h + l - 7 * m + 114) / 31, ((h + l - 7 * m + 114) % 31) + 1);
end;
$$;

create or replace function public.est_jour_appel(d date)
returns boolean language sql immutable as $$
  select extract(isodow from d) < 6
     and to_char(d, 'MM-DD') not in ('01-01', '05-01', '05-08', '07-14', '08-15', '11-01', '11-11', '12-25')
     and d not in (paques(extract(year from d)::int) + 1, paques(extract(year from d)::int) + 39, paques(extract(year from d)::int) + 50);
$$;

create or replace function public.jour_appel(d date)
returns date language plpgsql immutable as $$
begin
  if d is null then return null; end if;
  while not est_jour_appel(d) loop d := d + 1; end loop;
  return d;
end;
$$;

create or replace function public.fiche_jour_appel()
returns trigger language plpgsql as $$
begin
  if new.prochaine_action_date is not null and coalesce(new.prochaine_action, '') <> 'Prochain RDV'
     and not est_jour_appel(new.prochaine_action_date) then
    new.prochaine_action_date := jour_appel(new.prochaine_action_date);
  end if;
  return new;
end;
$$;
drop trigger if exists fiche_jour_appel on fiches;
create trigger fiche_jour_appel before insert or update of prochaine_action_date, prochaine_action on fiches
  for each row execute function fiche_jour_appel();

-- Rattrapage : les relances déjà posées un jour sans appel sont réparties
-- entre le premier jour ouvré et le suivant, du côté le moins chargé.
do $$
declare r record; a date; b date; na int; nb int;
begin
  for r in select id, prochaine_action_date d, responsable_id from fiches
           where statut = 'actif' and prochaine_action_date is not null
             and coalesce(prochaine_action, '') <> 'Prochain RDV' and not est_jour_appel(prochaine_action_date)
           order by prochaine_action_date, created_at loop
    a := jour_appel(r.d); b := jour_appel(a + 1);
    select count(*) into na from fiches where statut = 'actif' and prochaine_action_date = a and responsable_id is not distinct from r.responsable_id;
    select count(*) into nb from fiches where statut = 'actif' and prochaine_action_date = b and responsable_id is not distinct from r.responsable_id;
    update fiches set prochaine_action_date = case when nb < na then b else a end where id = r.id;
  end loop;
end $$;
