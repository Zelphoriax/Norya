-- Le prospect doit toujours pouvoir réserver un appel.
-- Un closer qui n'a pas encore réglé ses horaires est disponible aux
-- horaires par défaut : du lundi au vendredi, 9 h - 12 h et 14 h - 18 h,
-- hors jours fériés. S'il n'y a aucun closer actif, ou si tous les créneaux
-- réglés sont pris, ces mêmes horaires restent proposés (un RDV par
-- créneau) : le RDV part dans « À prendre » et un closer ou l'admin le prend.

-- Jours fériés français (Pâques par l'algorithme de Meeus), comme dans l'appli.
create or replace function public.est_ferie(d date)
returns boolean language plpgsql immutable set search_path = public as $$
declare an int := extract(year from d); a int; b int; c int; dd int; e int; f int; g int; h int;
        i int; k int; l int; m int; paques date;
begin
  if to_char(d, 'MM-DD') in ('01-01', '05-01', '05-08', '07-14', '08-15', '11-01', '11-11', '12-25') then return true; end if;
  a := an % 19; b := an / 100; c := an % 100; dd := b / 4; e := b % 4; f := (b + 8) / 25; g := (b - f + 1) / 3;
  h := (19 * a + b - dd - g + 15) % 30; i := c / 4; k := c % 4; l := (32 + 2 * e + 2 * i - h - k) % 7;
  m := (a + 11 * h + 22 * l) / 451;
  paques := make_date(an, (h + l - 7 * m + 114) / 31, ((h + l - 7 * m + 114) % 31) + 1);
  return d in (paques + 1, paques + 39, paques + 50);
end;
$$;

-- Horaires par défaut de l'équipe.
create or replace function public.horaires_defaut()
returns table (jour smallint, debut time, fin time) language sql immutable as $$
  select j::smallint, p.debut, p.fin
  from generate_series(1, 5) j
  cross join (values ('09:00'::time, '12:00'::time), ('14:00'::time, '18:00'::time)) p(debut, fin);
$$;

-- Disponibilités réellement appliquées : celles réglées par chaque closer,
-- les horaires par défaut pour un closer qui n'en a réglé aucune, et un
-- closer « à attribuer » (closer_id vide) s'il n'y a aucun closer actif.
create or replace function public.dispos_effectives()
returns table (closer_id uuid, jour smallint, debut time, fin time, defaut boolean)
language sql stable security definer set search_path = public as $$
  with actifs as (
    select id from profiles
    where is_active and deleted_at is null and coalesce(mission, 'both') in ('closer', 'both')
  )
  select d.closer_id, d.jour, d.debut, d.fin, false
  from dispos_closers d join actifs a on a.id = d.closer_id
  union all
  select a.id, h.jour, h.debut, h.fin, true
  from actifs a cross join horaires_defaut() h
  where not exists (select 1 from dispos_closers d where d.closer_id = a.id)
  union all
  select null::uuid, h.jour, h.debut, h.fin, true
  from horaires_defaut() h
  where not exists (select 1 from actifs);
$$;

-- Nombre de closers libres à un instant (un closer « à attribuer » compte pour un).
create or replace function public.capacite_creneau(t timestamptz)
returns integer language sql stable security definer set search_path = public as $$
  select count(distinct coalesce(e.closer_id, '00000000-0000-0000-0000-000000000000'::uuid))::int
  from dispos_effectives() e
  where e.jour = extract(isodow from (t at time zone 'Europe/Paris'))
    and e.debut <= (t at time zone 'Europe/Paris')::time
    and (t at time zone 'Europe/Paris')::time + interval '30 minutes' <= e.fin
    and not (e.defaut and est_ferie((t at time zone 'Europe/Paris')::date))
    and (e.closer_id is null
         or not exists (select 1 from rdv r where r.closer_id = e.closer_id and r.debut = t and r.statut <> 'annule'));
$$;

create or replace function public.closers_libres(t timestamptz)
returns setof uuid language sql stable security definer set search_path = public as $$
  select distinct e.closer_id
  from dispos_effectives() e
  where e.closer_id is not null
    and e.jour = extract(isodow from (t at time zone 'Europe/Paris'))
    and e.debut <= (t at time zone 'Europe/Paris')::time
    and (t at time zone 'Europe/Paris')::time + interval '30 minutes' <= e.fin
    and not (e.defaut and est_ferie((t at time zone 'Europe/Paris')::date))
    and not exists (select 1 from rdv r where r.closer_id = e.closer_id and r.debut = t and r.statut <> 'annule');
$$;

-- Places restantes : closers libres moins les RDV pas encore pris.
create or replace function public.places_creneau(t timestamptz)
returns integer language sql stable security definer set search_path = public as $$
  select capacite_creneau(t) - (select count(*) from rdv where debut = t and statut = 'a_attribuer')::int;
$$;

-- Calcul commun des créneaux de 30 minutes à partir d'un instant.
-- Si aucun créneau n'est libre sur la période, les horaires par défaut
-- restent ouverts, un RDV par créneau, pour ne jamais bloquer le prospect.
create or replace function public.creneaux_calcules(p_apres timestamptz, p_jours integer)
returns table (debut timestamptz, places integer)
language sql stable security definer set search_path = public as $$
  with jours as (
    select g::date as d
    from generate_series((now() at time zone 'Europe/Paris')::date,
                         (now() at time zone 'Europe/Paris')::date + least(greatest(p_jours, 1), 30),
                         interval '1 day') g
  ), possibles as (
    select distinct ((j.d + x.t::time) at time zone 'Europe/Paris') as debut
    from jours j
    join dispos_effectives() e on e.jour = extract(isodow from j.d) and not (e.defaut and est_ferie(j.d))
    cross join lateral generate_series(j.d + e.debut, j.d + e.fin - interval '30 minutes', interval '30 minutes') x(t)
  ), libres as (
    select p.debut, places_creneau(p.debut) as places from possibles p where p.debut > p_apres
  ), base as (
    select l.debut, l.places from libres l where l.places > 0
  ), secours as (
    select ((j.d + x.t::time) at time zone 'Europe/Paris') as debut
    from jours j
    join horaires_defaut() h on h.jour = extract(isodow from j.d)
    cross join lateral generate_series(j.d + h.debut, j.d + h.fin - interval '30 minutes', interval '30 minutes') x(t)
    where not est_ferie(j.d)
  )
  select debut, places from base
  union all
  select s.debut, 1 from secours s
  where not exists (select 1 from base)
    and s.debut > p_apres
    and not exists (select 1 from rdv r where r.debut = s.debut and r.statut <> 'annule')
  order by 1;
$$;

-- Créneaux proposés au prospect : à partir de 2 heures.
create or replace function public.creneaux_libres(p_jours integer default 14)
returns table (debut timestamptz) language sql stable security definer set search_path = public as $$
  select c.debut from creneaux_calcules(now() + interval '2 hours', p_jours) c;
$$;

-- Créneaux pour le setter : dès maintenant (il est en ligne avec le prospect).
create or replace function public.creneaux_equipe(p_jours integer default 14)
returns table (debut timestamptz, places integer) language sql stable security definer set search_path = public as $$
  select c.debut, c.places from creneaux_calcules(now(), p_jours) c where est_membre_actif();
$$;

-- Le setter donne le RDV obtenu : même règle de créneaux que la liste qu'il voit.
create or replace function public.donner_rdv(p_fiche uuid, p_debut timestamptz, p_note text)
returns uuid language plpgsql security definer set search_path = public as $$
declare f fiches%rowtype; v_id uuid; v_local timestamp;
begin
  if not est_membre_actif() then raise exception 'Accès refusé.'; end if;
  select * into f from fiches where id = p_fiche;
  if not found then raise exception 'Prospect introuvable.'; end if;
  perform pg_advisory_xact_lock(hashtext('rdv' || p_debut::text));
  if p_debut <= now() or not exists (select 1 from creneaux_calcules(now(), 30) c where c.debut = p_debut) then
    raise exception 'Ce créneau n''est plus libre, choisis-en un autre.';
  end if;
  if exists (select 1 from rdv where fiche_id = p_fiche and statut in ('a_attribuer', 'attribue') and debut > now()) then
    raise exception 'Ce prospect a déjà un rendez-vous à venir.';
  end if;
  insert into rdv (debut, setter_id, fiche_id, nom, entreprise, telephone, email, message)
  values (p_debut, auth.uid(), p_fiche,
          left(coalesce(nullif(btrim(f.contact_nom), ''), f.entreprise, 'Prospect'), 120), left(f.entreprise, 160),
          nullif(left(btrim(coalesce(f.telephone, '')), 30), ''), nullif(left(btrim(coalesce(f.email, '')), 200), ''),
          nullif(left(btrim(coalesce(p_note, '')), 1000), ''))
  returning id into v_id;
  v_local := p_debut at time zone 'Europe/Paris';
  update fiches set
    donnees = coalesce(donnees, '{}'::jsonb) || jsonb_build_object('rdv_date', to_char(v_local, 'YYYY-MM-DD"T"HH24:MI')),
    prochaine_action = 'Prochain RDV', prochaine_action_date = v_local::date,
    etape = case when etape in ('prospect', 'contact') then 'call' else etape end
  where id = p_fiche;
  insert into fiche_events (fiche_id, user_id, type, note)
    values (p_fiche, auth.uid(), 'rdv', 'RDV donné aux closers : ' || to_char(v_local, 'DD/MM à HH24:MI'));
  if f.etape in ('prospect', 'contact') then
    insert into fiche_events (fiche_id, user_id, type, de_etape, vers_etape) values (p_fiche, auth.uid(), 'etape', f.etape, 'call');
  end if;
  return v_id;
end;
$$;

-- Fonctions internes : pas d'appel direct depuis le navigateur.
revoke execute on function public.dispos_effectives() from public, anon, authenticated;
revoke execute on function public.capacite_creneau(timestamptz) from public, anon, authenticated;
revoke execute on function public.creneaux_calcules(timestamptz, integer) from public, anon, authenticated;
grant execute on function public.creneaux_libres(integer) to anon, authenticated;
revoke execute on function public.creneaux_equipe(integer) from public, anon;
grant execute on function public.creneaux_equipe(integer) to authenticated;
revoke execute on function public.donner_rdv(uuid, timestamptz, text) from public, anon;
grant execute on function public.donner_rdv(uuid, timestamptz, text) to authenticated;
