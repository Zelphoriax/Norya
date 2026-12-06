-- Le setter obtient le RDV au téléphone et le donne aux closers depuis la
-- fiche. Le closer qui le prend devient responsable du prospect.
-- Un rôle vide vaut Full Cycle (setter et closer à la fois).

alter table rdv alter column telephone drop not null;

create or replace function public.closers_libres(t timestamptz)
returns setof uuid language sql stable security definer set search_path = public as $$
  select p.id from profiles p
  where p.is_active and p.deleted_at is null and coalesce(p.mission, 'both') in ('closer', 'both')
    and exists (select 1 from dispos_closers d
                where d.closer_id = p.id
                  and d.jour = extract(isodow from (t at time zone 'Europe/Paris'))
                  and d.debut <= (t at time zone 'Europe/Paris')::time
                  and (t at time zone 'Europe/Paris')::time + interval '30 minutes' <= d.fin)
    and not exists (select 1 from rdv r where r.closer_id = p.id and r.debut = t and r.statut <> 'annule');
$$;

create or replace function public.creneaux_libres(p_jours integer default 14)
returns table (debut timestamptz) language sql stable security definer set search_path = public as $$
  with jours as (
    select g::date as d
    from generate_series((now() at time zone 'Europe/Paris')::date,
                         (now() at time zone 'Europe/Paris')::date + least(greatest(p_jours, 1), 30),
                         interval '1 day') g
  ), possibles as (
    select distinct ((j.d + x.t::time) at time zone 'Europe/Paris') as debut
    from jours j
    join dispos_closers dc on dc.jour = extract(isodow from j.d)
    join profiles p on p.id = dc.closer_id and p.is_active and p.deleted_at is null and coalesce(p.mission, 'both') in ('closer', 'both')
    cross join lateral generate_series(j.d + dc.debut, j.d + dc.fin - interval '30 minutes', interval '30 minutes') x(t)
  )
  select debut from possibles
  where debut > now() + interval '2 hours' and places_creneau(debut) > 0
  order by debut;
$$;

-- Créneaux pour le setter : dès maintenant (il est en ligne avec le prospect).
create or replace function public.creneaux_equipe(p_jours integer default 14)
returns table (debut timestamptz, places integer) language sql stable security definer set search_path = public as $$
  with jours as (
    select g::date as d
    from generate_series((now() at time zone 'Europe/Paris')::date,
                         (now() at time zone 'Europe/Paris')::date + least(greatest(p_jours, 1), 30), interval '1 day') g
  ), possibles as (
    select distinct ((j.d + x.t::time) at time zone 'Europe/Paris') as debut
    from jours j
    join dispos_closers dc on dc.jour = extract(isodow from j.d)
    join profiles p on p.id = dc.closer_id and p.is_active and p.deleted_at is null and coalesce(p.mission, 'both') in ('closer', 'both')
    cross join lateral generate_series(j.d + dc.debut, j.d + dc.fin - interval '30 minutes', interval '30 minutes') x(t)
  )
  select debut, places_creneau(debut) from possibles
  where est_membre_actif() and debut > now() and places_creneau(debut) > 0
  order by debut;
$$;

-- Le setter donne le RDV obtenu : il part dans « À prendre » pour les closers.
create or replace function public.donner_rdv(p_fiche uuid, p_debut timestamptz, p_note text)
returns uuid language plpgsql security definer set search_path = public as $$
declare f fiches%rowtype; v_id uuid; v_local timestamp;
begin
  if not est_membre_actif() then raise exception 'Accès refusé.'; end if;
  select * into f from fiches where id = p_fiche;
  if not found then raise exception 'Prospect introuvable.'; end if;
  perform pg_advisory_xact_lock(hashtext('rdv' || p_debut::text));
  if p_debut <= now() or places_creneau(p_debut) <= 0 then
    raise exception 'Aucun closer libre sur ce créneau, choisis-en un autre.';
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

-- Le closer prend le RDV et devient responsable du prospect.
create or replace function public.prendre_rdv(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v rdv%rowtype;
begin
  if not exists (select 1 from profiles where id = auth.uid() and is_active and deleted_at is null
                 and (coalesce(mission, 'both') in ('closer', 'both') or role = 'admin')) then
    raise exception 'Réservé aux closers.';
  end if;
  select * into v from rdv where id = p_id for update;
  if not found or v.statut <> 'a_attribuer' then raise exception 'Ce rendez-vous a déjà été pris.'; end if;
  if exists (select 1 from rdv where closer_id = auth.uid() and debut = v.debut and statut <> 'annule') then
    raise exception 'Tu as déjà un rendez-vous à cette heure.';
  end if;
  update rdv set closer_id = auth.uid(), statut = 'attribue' where id = p_id;
  if v.fiche_id is not null then
    update fiches set responsable_id = auth.uid(),
      intervenants = (select array_agg(distinct x) from unnest(coalesce(intervenants, '{}') || array[auth.uid()]) x)
    where id = v.fiche_id;
    insert into fiche_events (fiche_id, user_id, type, note)
      values (v.fiche_id, auth.uid(), 'rdv', 'RDV repris par le closer');
  end if;
end;
$$;

create or replace function public.attribuer_rdv(p_id uuid, p_closer uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v rdv%rowtype;
begin
  if not est_admin() then raise exception 'Réservé à l''administrateur.'; end if;
  update rdv set closer_id = p_closer, statut = case when p_closer is null then 'a_attribuer' else 'attribue' end
  where id = p_id and statut in ('a_attribuer', 'attribue') returning * into v;
  if p_closer is not null and v.fiche_id is not null then
    update fiches set responsable_id = p_closer,
      intervenants = (select array_agg(distinct x) from unnest(coalesce(intervenants, '{}') || array[p_closer]) x)
    where id = v.fiche_id;
  end if;
end;
$$;

revoke execute on function public.creneaux_equipe(integer) from public, anon;
revoke execute on function public.donner_rdv(uuid, timestamptz, text) from public, anon;
grant execute on function public.creneaux_equipe(integer) to authenticated;
grant execute on function public.donner_rdv(uuid, timestamptz, text) to authenticated;
