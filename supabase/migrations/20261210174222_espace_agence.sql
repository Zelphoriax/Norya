-- Espace d'une agence partenaire : pipeline résumé, rendez-vous et équipe de
-- ses setters, et demande d'accès à la liste complète des prospects.
-- Tout passe par des fonctions qui ne rendent que des colonnes choisies :
-- jamais de téléphone ni d'e-mail de prospect.

alter table public.profiles
  add column if not exists acces_prospects boolean not null default false,
  add column if not exists acces_demande_le timestamptz;

-- L'accès et la demande ne se changent pas depuis le navigateur, sauf par
-- l'administrateur ou par la fonction de demande (drapeau de transaction).
create or replace function public.profil_champs_proteges()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or est_admin() then return new; end if;
  if current_setting('norya.demande_acces', true) = '1'
     and new.acces_demande_le is distinct from old.acces_demande_le
     and new.acces_prospects is not distinct from old.acces_prospects then
    return new;
  end if;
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
     or new.acces_prospects is distinct from old.acces_prospects
     or new.acces_demande_le is distinct from old.acces_demande_le
     or new.created_at is distinct from old.created_at then
    raise exception 'Modification réservée à l''administrateur.' using errcode = '42501';
  end if;
  return new;
end;
$$;

-- L'agence concernée : la sienne pour un partenaire, celle demandée pour l'admin.
create or replace function public.agence_cible(p_agence uuid)
returns uuid language plpgsql stable security definer set search_path = public as $$
declare a uuid;
begin
  if est_admin() then a := p_agence;
  else
    select id into a from profiles
      where id = auth.uid() and role = 'partenaire' and is_active and deleted_at is null;
  end if;
  if a is null or not exists (select 1 from profiles where id = a and role = 'partenaire') then
    raise exception 'Accès refusé.' using errcode = '42501';
  end if;
  return a;
end;
$$;
revoke all on function public.agence_cible(uuid) from public, anon, authenticated;

create or replace function public.agence_espace(p_agence uuid default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare a uuid; v_acces boolean; v_demande timestamptz; res jsonb;
begin
  a := agence_cible(p_agence);
  select acces_prospects, acces_demande_le into v_acces, v_demande from profiles where id = a;

  with s as (
    select id, coalesce(nullif(btrim(full_name), ''), split_part(email, '@', 1)) as nom,
           is_active, invisible, last_seen_at, created_at
    from profiles where agence_id = a and deleted_at is null
  ),
  ev as (
    select e.fiche_id, e.user_id, max(e.created_at) as dernier
    from fiche_events e join s on s.id = e.user_id group by 1, 2
  ),
  tf as (
    select fiche_id, max(dernier) as dernier, (array_agg(user_id order by dernier desc))[1] as sid
    from ev group by fiche_id
  )
  select jsonb_build_object(
    'a_verifier', (select count(*) from fiches where etape = 'a_verifier' and statut = 'actif'),
    'presents', (select count(*) from fiches where statut = 'actif' and etape <> 'a_verifier'),
    'touches_24h', (select count(distinct e.fiche_id) from fiche_events e join s on s.id = e.user_id
                    where e.created_at > now() - interval '24 hours'),
    'acces', v_acces,
    'demande_le', v_demande,
    'interagis', coalesce((
      select jsonb_agg(jsonb_build_object('entreprise', f.entreprise, 'metier', f.metier, 'ville', f.ville,
               'etape', f.etape, 'statut', f.statut, 'dernier', tf.dernier, 'setter', s.nom) order by tf.dernier desc)
      from tf join fiches f on f.id = tf.fiche_id join s on s.id = tf.sid), '[]'::jsonb),
    'tous', case when v_acces then coalesce((
      select jsonb_agg(jsonb_build_object('entreprise', entreprise, 'metier', metier, 'ville', ville,
               'etape', etape) order by created_at desc)
      from fiches where statut = 'actif' and etape <> 'a_verifier'), '[]'::jsonb) end,
    'rdv', coalesce((
      select jsonb_agg(jsonb_build_object('debut', r.debut, 'statut', r.statut,
               'entreprise', coalesce(nullif(btrim(r.entreprise), ''), f.entreprise),
               'setter', s.nom, 'cree', r.created_at) order by r.debut desc)
      from rdv r join s on s.id = r.setter_id left join fiches f on f.id = r.fiche_id), '[]'::jsonb),
    'setters', coalesce((
      select jsonb_agg(jsonb_build_object('id', s.id, 'nom', s.nom, 'actif', s.is_active,
               'vu', case when s.invisible then null else s.last_seen_at end, 'depuis', s.created_at) order by s.nom)
      from s), '[]'::jsonb)
  ) into res;
  return res;
end;
$$;
revoke all on function public.agence_espace(uuid) from public, anon;
grant execute on function public.agence_espace(uuid) to authenticated;

-- L'agence demande l'accès à la liste complète ; Aksel l'accorde dans Équipe.
create or replace function public.demander_acces_prospects()
returns timestamptz language plpgsql security definer set search_path = public as $$
declare t timestamptz := now();
begin
  if not exists (select 1 from profiles where id = auth.uid() and role = 'partenaire' and is_active) then
    raise exception 'Accès refusé.' using errcode = '42501';
  end if;
  perform set_config('norya.demande_acces', '1', true);
  update profiles set acces_demande_le = t where id = auth.uid();
  return t;
end;
$$;
revoke all on function public.demander_acces_prospects() from public, anon;
grant execute on function public.demander_acces_prospects() to authenticated;
