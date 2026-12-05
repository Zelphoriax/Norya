-- Réservation de rendez-vous : un lien commun envoyé par le setter, des
-- créneaux de 30 minutes calculés sur les disponibilités des closers, et
-- des rendez-vous que les closers prennent eux-mêmes.

-- Format de RDV de chaque closer : appel téléphonique ou son lien de visio.
alter table profiles add column if not exists rdv_format text not null default 'tel' check (rdv_format in ('tel', 'visio'));
alter table profiles add column if not exists rdv_lien text check (rdv_lien ~ '^https://[^\s"''<>]+$' and length(rdv_lien) <= 300);

-- Disponibilités hebdomadaires, en heure de Paris.
create table if not exists dispos_closers (
  id uuid primary key default gen_random_uuid(),
  closer_id uuid not null default auth.uid() references profiles(id) on delete cascade,
  jour smallint not null check (jour between 1 and 7),
  debut time not null check (extract(minute from debut) in (0, 30) and extract(second from debut) = 0),
  fin time not null check (extract(minute from fin) in (0, 30) and extract(second from fin) = 0),
  check (fin > debut)
);
alter table dispos_closers enable row level security;
drop policy if exists dispos_lecture on dispos_closers;
create policy dispos_lecture on dispos_closers for select using (est_membre_actif());
drop policy if exists dispos_ecriture on dispos_closers;
create policy dispos_ecriture on dispos_closers for all
  using (est_admin() or (est_membre_actif() and closer_id = auth.uid()))
  with check (est_admin() or (est_membre_actif() and closer_id = auth.uid()));

create table if not exists rdv (
  id uuid primary key default gen_random_uuid(),
  jeton uuid not null default gen_random_uuid() unique,
  debut timestamptz not null,
  setter_id uuid references profiles(id) on delete set null,
  fiche_id uuid references fiches(id) on delete set null,
  closer_id uuid references profiles(id) on delete set null,
  statut text not null default 'a_attribuer' check (statut in ('a_attribuer', 'attribue', 'annule', 'fait', 'absent')),
  nom text not null check (length(nom) between 2 and 120),
  entreprise text check (length(entreprise) <= 160),
  telephone text not null check (length(telephone) between 6 and 30),
  email text check (length(email) <= 200),
  message text check (length(message) <= 1000),
  created_at timestamptz not null default now()
);
create index if not exists rdv_debut on rdv (debut);
alter table rdv enable row level security;
drop policy if exists rdv_lecture on rdv;
create policy rdv_lecture on rdv for select using (est_membre_actif());
-- Aucune écriture directe : tout passe par les fonctions ci-dessous.

-- Closers libres à un instant donné : disponibles et sans autre RDV à cette heure.
create or replace function public.closers_libres(t timestamptz)
returns setof uuid language sql stable security definer set search_path = public as $$
  select p.id from profiles p
  where p.is_active and p.deleted_at is null and p.mission in ('closer', 'both')
    and exists (select 1 from dispos_closers d
                where d.closer_id = p.id
                  and d.jour = extract(isodow from (t at time zone 'Europe/Paris'))
                  and d.debut <= (t at time zone 'Europe/Paris')::time
                  and (t at time zone 'Europe/Paris')::time + interval '30 minutes' <= d.fin)
    and not exists (select 1 from rdv r where r.closer_id = p.id and r.debut = t and r.statut <> 'annule');
$$;

-- Places restantes sur un créneau : closers libres moins les RDV pas encore pris.
create or replace function public.places_creneau(t timestamptz)
returns integer language sql stable security definer set search_path = public as $$
  select (select count(*) from closers_libres(t))::int
       - (select count(*) from rdv where debut = t and statut = 'a_attribuer')::int;
$$;

-- Créneaux proposés au prospect : 30 minutes, à partir de 2 heures, sur 14 jours.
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
    join profiles p on p.id = dc.closer_id and p.is_active and p.deleted_at is null and p.mission in ('closer', 'both')
    cross join lateral generate_series(j.d + dc.debut, j.d + dc.fin - interval '30 minutes', interval '30 minutes') x(t)
  )
  select debut from possibles
  where debut > now() + interval '2 hours' and places_creneau(debut) > 0
  order by debut;
$$;

-- Réservation par le prospect (sans compte). Renvoie le jeton de suivi.
create or replace function public.reserver_rdv(p_debut timestamptz, p_nom text, p_entreprise text,
  p_telephone text, p_email text, p_message text, p_setter uuid, p_fiche uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_jeton uuid; v_setter uuid; v_fiche fiches%rowtype; v_local timestamp;
begin
  p_nom := btrim(coalesce(p_nom, '')); p_telephone := btrim(coalesce(p_telephone, ''));
  if length(p_nom) < 2 or length(regexp_replace(p_telephone, '\D', '', 'g')) < 9 then
    raise exception 'Nom et téléphone obligatoires.';
  end if;
  perform pg_advisory_xact_lock(hashtext('rdv' || p_debut::text));
  if p_debut <= now() + interval '2 hours' or p_debut > now() + interval '31 days'
     or not exists (select 1 from creneaux_libres(30) c where c.debut = p_debut) then
    raise exception 'Ce créneau n''est plus disponible, choisissez-en un autre.';
  end if;
  if (select count(*) from rdv where telephone = p_telephone and created_at > now() - interval '1 day') >= 3 then
    raise exception 'Trop de réservations pour ce numéro aujourd''hui.';
  end if;
  select id into v_setter from profiles where id = p_setter and is_active and deleted_at is null;
  insert into rdv (debut, setter_id, fiche_id, nom, entreprise, telephone, email, message)
  values (p_debut, v_setter, (select id from fiches where id = p_fiche), left(p_nom, 120),
          nullif(left(btrim(coalesce(p_entreprise, '')), 160), ''), left(p_telephone, 30),
          nullif(left(btrim(coalesce(p_email, '')), 200), ''), nullif(left(btrim(coalesce(p_message, '')), 1000), ''))
  returning jeton into v_jeton;

  -- La fiche du prospect avance d'elle-même : RDV noté, étape Call si elle était avant.
  select * into v_fiche from fiches where id = p_fiche;
  if found then
    v_local := p_debut at time zone 'Europe/Paris';
    update fiches set
      donnees = coalesce(donnees, '{}'::jsonb) || jsonb_build_object('rdv_date', to_char(v_local, 'YYYY-MM-DD"T"HH24:MI')),
      prochaine_action = 'Prochain RDV', prochaine_action_date = v_local::date,
      etape = case when etape in ('prospect', 'contact') then 'call' else etape end
    where id = p_fiche;
    insert into fiche_events (fiche_id, user_id, type, note)
      values (p_fiche, v_setter, 'rdv', 'RDV réservé par le prospect : ' || to_char(v_local, 'DD/MM à HH24:MI'));
    if v_fiche.etape in ('prospect', 'contact') then
      insert into fiche_events (fiche_id, user_id, type, de_etape, vers_etape) values (p_fiche, v_setter, 'etape', v_fiche.etape, 'call');
    end if;
  end if;
  return v_jeton;
end;
$$;

-- Suivi par le prospect avec son jeton : l'heure, qui l'appelle, le lien.
create or replace function public.suivi_rdv(p_jeton uuid)
returns json language sql stable security definer set search_path = public as $$
  select json_build_object('debut', r.debut, 'statut', r.statut,
    'closer', case when r.closer_id is not null then split_part(p.full_name, ' ', 1) end,
    'format', case when r.closer_id is not null then p.rdv_format end,
    'lien', case when r.closer_id is not null and p.rdv_format = 'visio' then p.rdv_lien end)
  from rdv r left join profiles p on p.id = r.closer_id where r.jeton = p_jeton;
$$;

create or replace function public.annuler_rdv(p_jeton uuid)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  update rdv set statut = 'annule' where jeton = p_jeton and statut in ('a_attribuer', 'attribue') and debut > now();
  return found;
end;
$$;

-- Le closer prend un RDV à attribuer (s'il n'en a pas déjà un à cette heure).
create or replace function public.prendre_rdv(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v rdv%rowtype;
begin
  if not exists (select 1 from profiles where id = auth.uid() and is_active and (mission in ('closer', 'both') or role = 'admin')) then
    raise exception 'Réservé aux closers.';
  end if;
  select * into v from rdv where id = p_id for update;
  if not found or v.statut <> 'a_attribuer' then raise exception 'Ce rendez-vous a déjà été pris.'; end if;
  if exists (select 1 from rdv where closer_id = auth.uid() and debut = v.debut and statut <> 'annule') then
    raise exception 'Tu as déjà un rendez-vous à cette heure.';
  end if;
  update rdv set closer_id = auth.uid(), statut = 'attribue' where id = p_id;
end;
$$;

-- L'administrateur attribue un RDV à un closer.
create or replace function public.attribuer_rdv(p_id uuid, p_closer uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not est_admin() then raise exception 'Réservé à l''administrateur.'; end if;
  update rdv set closer_id = p_closer, statut = case when p_closer is null then 'a_attribuer' else 'attribue' end
  where id = p_id and statut in ('a_attribuer', 'attribue');
end;
$$;

-- Le closer du RDV (ou l'admin) le libère ou note son issue.
create or replace function public.statut_rdv(p_id uuid, p_statut text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_statut not in ('a_attribuer', 'fait', 'absent', 'annule') then raise exception 'Statut inconnu.'; end if;
  update rdv set statut = p_statut, closer_id = case when p_statut = 'a_attribuer' then null else closer_id end
  where id = p_id and (closer_id = auth.uid() or est_admin());
  if not found then raise exception 'Ce rendez-vous ne t''est pas attribué.'; end if;
end;
$$;

revoke execute on function public.closers_libres(timestamptz) from public, anon, authenticated;
revoke execute on function public.places_creneau(timestamptz) from public, anon, authenticated;
grant execute on function public.creneaux_libres(integer) to anon, authenticated;
grant execute on function public.reserver_rdv(timestamptz, text, text, text, text, text, uuid, uuid) to anon, authenticated;
grant execute on function public.suivi_rdv(uuid) to anon, authenticated;
grant execute on function public.annuler_rdv(uuid) to anon, authenticated;
revoke execute on function public.prendre_rdv(uuid) from public, anon;
revoke execute on function public.attribuer_rdv(uuid, uuid) from public, anon;
revoke execute on function public.statut_rdv(uuid, text) from public, anon;
grant execute on function public.prendre_rdv(uuid) to authenticated;
grant execute on function public.attribuer_rdv(uuid, uuid) to authenticated;
grant execute on function public.statut_rdv(uuid, text) to authenticated;
