-- Agences partenaires (ex. Closer One Academy)
--
-- Une agence a un compte « partenaire » en lecture seule : elle ne lit aucune
-- table du CRM, seulement les chiffres agrégés de ses setters (suivi_agence).
-- Ses setters sont des commerciaux ordinaires rattachés à l'agence
-- (agence_id) et payés au taux de l'agence (taux_setters, 20 % par défaut)
-- sur les ventes payées.

alter table profiles drop constraint if exists profiles_role_valide;
alter table profiles add constraint profiles_role_valide
  check (role in ('admin', 'commercial', 'partenaire'));

alter table profiles add column if not exists agence_id uuid references profiles(id) on delete set null;
alter table profiles add column if not exists taux_setters integer not null default 20;
alter table profiles drop constraint if exists profiles_taux_setters;
alter table profiles add constraint profiles_taux_setters check (taux_setters between 0 and 100);
create index if not exists profiles_agence_idx on profiles (agence_id) where agence_id is not null;

-- Un compte partenaire n'est pas membre de l'équipe : toutes les règles
-- d'accès fondées sur est_membre_actif() le laissent dehors.
create or replace function public.est_membre_actif()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from profiles where id = auth.uid() and is_active and role <> 'partenaire'
  );
$$;

create or replace function public.est_commercial(u uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = u and role = 'commercial');
$$;

-- Le rattachement à une agence et son taux sont fixés par l'administrateur seul.
create or replace function public.profil_champs_proteges()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or est_admin() then return new; end if;
  if new.id is distinct from old.id
     or new.role is distinct from old.role
     or new.commission_rate is distinct from old.commission_rate
     or new.recurring_commission_rate is distinct from old.recurring_commission_rate
     or new.is_active is distinct from old.is_active
     or new.en_attente is distinct from old.en_attente
     or new.deleted_at is distinct from old.deleted_at
     or new.email is distinct from old.email
     or new.stripe_account_id is distinct from old.stripe_account_id
     or new.stripe_payouts_enabled is distinct from old.stripe_payouts_enabled
     or new.mission is distinct from old.mission
     or new.date_debut is distinct from old.date_debut
     or new.agence_id is distinct from old.agence_id
     or new.taux_setters is distinct from old.taux_setters
     or new.created_at is distinct from old.created_at then
    raise exception 'Modification réservée à l''administrateur.' using errcode = '42501';
  end if;
  return new;
end;
$$;

-- Suivi mensuel des setters d'une agence. Le partenaire ne voit que la sienne,
-- un setter de l'agence que ses propres lignes ;
-- l'administrateur peut demander n'importe laquelle. Aucune donnée de prospect
-- (nom, téléphone, entreprise) ne sort : uniquement des comptes et des montants.
create or replace function public.suivi_agence(p_agence uuid default null)
returns table (setter_id uuid, nom text, actif boolean, mois date, fiches integer, contacts integer,
               rdv_reserves integer, rdv_faits integer, ventes integer, chiffre numeric, commission numeric)
language plpgsql stable security definer set search_path = public as $$
declare v_agence uuid; v_taux integer; v_seul uuid; v_role text; v_rattache uuid;
begin
  if est_admin() then
    v_agence := p_agence;
  else
    select role, agence_id into v_role, v_rattache from profiles
      where id = auth.uid() and is_active and deleted_at is null;
    if v_role = 'partenaire' then
      v_agence := auth.uid();
    elsif v_role = 'commercial' and v_rattache is not null then
      -- Un setter de l'agence ne voit que ses propres chiffres.
      v_agence := v_rattache; v_seul := auth.uid();
    end if;
  end if;
  if v_agence is null then raise exception 'Accès refusé.' using errcode = '42501'; end if;
  select taux_setters into v_taux from profiles where id = v_agence and role = 'partenaire';
  if v_taux is null then raise exception 'Agence introuvable.'; end if;

  return query
  with s as (
    select p.id, coalesce(nullif(btrim(p.full_name), ''), split_part(p.email, '@', 1)) as nom, p.is_active
    from profiles p where p.agence_id = v_agence and p.deleted_at is null
      and (v_seul is null or p.id = v_seul)
  ),
  ev as (
    select e.user_id as sid, date_trunc('month', e.created_at at time zone 'Europe/Paris')::date as m,
           count(distinct e.fiche_id)::int as fiches,
           count(*) filter (where e.type = 'etape' and e.vers_etape = 'contact')::int as contacts
    from fiche_events e join s on s.id = e.user_id
    group by 1, 2
  ),
  rv as (
    select r.setter_id as sid, date_trunc('month', r.created_at at time zone 'Europe/Paris')::date as m,
           count(*)::int as reserves
    from rdv r join s on s.id = r.setter_id group by 1, 2
  ),
  rf as (
    select r.setter_id as sid, date_trunc('month', r.debut at time zone 'Europe/Paris')::date as m,
           count(*)::int as faits
    from rdv r join s on s.id = r.setter_id where r.statut = 'fait' group by 1, 2
  ),
  -- Une vente compte quand le paiement est reçu (passage en onboarding),
  -- pour chaque setter de l'agence qui a travaillé la fiche.
  vt as (
    select s.id as sid, date_trunc('month', pe.paye_le at time zone 'Europe/Paris')::date as m,
           count(*)::int as ventes,
           sum(case when coalesce(f.donnees ->> 'offre_montant', '') ~ '^\d+(\.\d+)?$'
                    then (f.donnees ->> 'offre_montant')::numeric else 2500 end) as chiffre
    from fiches f
    join lateral (select min(e.created_at) as paye_le from fiche_events e
                  where e.fiche_id = f.id and e.type = 'etape' and e.vers_etape = 'onboarding') pe on pe.paye_le is not null
    join s on s.id = f.responsable_id or s.id = any(coalesce(f.intervenants, '{}'))
    group by 1, 2
  ),
  cles as (
    select sid, m from ev union select sid, m from rv union select sid, m from rf union select sid, m from vt
  )
  select s.id, s.nom, s.is_active, c.m,
         coalesce(ev.fiches, 0), coalesce(ev.contacts, 0), coalesce(rv.reserves, 0), coalesce(rf.faits, 0),
         coalesce(vt.ventes, 0), coalesce(vt.chiffre, 0), round(coalesce(vt.chiffre, 0) * v_taux / 100)
  from s
  left join cles c on c.sid = s.id
  left join ev on ev.sid = s.id and ev.m = c.m
  left join rv on rv.sid = s.id and rv.m = c.m
  left join rf on rf.sid = s.id and rf.m = c.m
  left join vt on vt.sid = s.id and vt.m = c.m
  order by c.m desc nulls last, s.nom;
end;
$$;

revoke all on function public.suivi_agence(uuid) from public, anon;
grant execute on function public.suivi_agence(uuid) to authenticated;
