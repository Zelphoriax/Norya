-- L'agence partenaire gère elle-même ses setters : ajout d'un compte Norya
-- existant (par e-mail), retrait. Seuls agence_id, mission et en_attente
-- peuvent changer par ce chemin, et uniquement via les deux fonctions ci-dessous.

create or replace function public.profil_champs_proteges()
 returns trigger language plpgsql security definer set search_path to 'public'
as $function$
declare ag boolean := coalesce(current_setting('norya.agence_setter', true), '') = '1';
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
     or (not ag and new.en_attente is distinct from old.en_attente)
     or new.deleted_at is distinct from old.deleted_at
     or new.email is distinct from old.email
     or new.stripe_account_id is distinct from old.stripe_account_id
     or new.stripe_payouts_enabled is distinct from old.stripe_payouts_enabled
     or (not ag and new.mission is distinct from old.mission)
     or new.date_debut is distinct from old.date_debut
     or (not ag and new.agence_id is distinct from old.agence_id)
     or new.taux_setters is distinct from old.taux_setters
     or new.acces_prospects is distinct from old.acces_prospects
     or new.acces_demande_le is distinct from old.acces_demande_le
     or new.created_at is distinct from old.created_at then
    raise exception 'Modification réservée à l''administrateur.' using errcode = '42501';
  end if;
  return new;
end;
$function$;

/* Agence visée : la sienne pour un compte partenaire, celle choisie pour l'admin. */
create or replace function public.agence_gestionnaire(p_agence uuid)
returns uuid language plpgsql stable security definer set search_path = public as $$
declare a uuid;
begin
  if est_admin() then return p_agence; end if;
  select id into a from profiles
   where id = auth.uid() and role = 'partenaire' and is_active and deleted_at is null;
  if a is null then raise exception 'Action réservée à l''agence partenaire.' using errcode = '42501'; end if;
  return a;
end; $$;

create or replace function public.agence_ajouter_setter(p_email text, p_agence uuid default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare a uuid := agence_gestionnaire(p_agence); c profiles%rowtype; actif boolean;
begin
  if a is null then raise exception 'Agence introuvable.'; end if;
  select * into c from profiles where lower(email) = lower(btrim(p_email)) and deleted_at is null;
  if c.id is null or c.role <> 'commercial' then
    raise exception 'Aucun compte Norya à cet e-mail. La personne crée d''abord son compte sur noryalead.com, puis vous l''ajoutez.';
  end if;
  if c.agence_id = a then raise exception 'Cette personne fait déjà partie de vos setters.'; end if;
  if not c.is_active then raise exception 'Ce compte est désactivé : contactez Aksel.'; end if;
  actif := exists (select 1 from fiche_events where user_id = c.id)
        or exists (select 1 from fiches where responsable_id = c.id or c.id = any(intervenants));
  if c.agence_id is not null or c.mission is not null or (actif and not c.en_attente) then
    raise exception 'Ce compte travaille déjà avec Norya ou une autre agence : contactez Aksel.';
  end if;
  perform set_config('norya.agence_setter', '1', true);
  update profiles set agence_id = a, mission = 'setter', en_attente = false where id = c.id;
  perform set_config('norya.agence_setter', '', true);
  return jsonb_build_object('id', c.id, 'nom', coalesce(nullif(btrim(c.full_name), ''), split_part(c.email, '@', 1)));
end; $$;

create or replace function public.agence_retirer_setter(p_setter uuid, p_agence uuid default null)
returns void language plpgsql security definer set search_path = public as $$
declare a uuid := agence_gestionnaire(p_agence);
begin
  if a is null or not exists (select 1 from profiles where id = p_setter and agence_id = a) then
    raise exception 'Ce setter ne fait pas partie de votre équipe.';
  end if;
  /* Retiré : il n'a plus d'accès tant qu'une agence ou Norya ne le rattache pas. */
  perform set_config('norya.agence_setter', '1', true);
  update profiles set agence_id = null, mission = null, en_attente = true where id = p_setter;
  perform set_config('norya.agence_setter', '', true);
end; $$;

revoke all on function public.agence_gestionnaire(uuid) from public, anon, authenticated;
revoke all on function public.agence_ajouter_setter(text, uuid) from public, anon;
revoke all on function public.agence_retirer_setter(uuid, uuid) from public, anon;
grant execute on function public.agence_ajouter_setter(text, uuid) to authenticated;
grant execute on function public.agence_retirer_setter(uuid, uuid) to authenticated;
