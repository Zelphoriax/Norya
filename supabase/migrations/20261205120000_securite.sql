-- Durcissement de la sécurité (audit du 5 décembre 2026).
-- Rejouable : create or replace, drop ... if exists partout.

-- 1. Un compte créé hors du parcours de candidature n'ouvre rien :
--    il reste inactif tant que l'administrateur ne l'a pas accepté.
alter table profiles alter column is_active set default false;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, email, full_name, role, is_active)
  values (new.id, new.email, new.raw_user_meta_data ->> 'full_name', 'commercial', false)
  on conflict (id) do nothing;
  return new;
end;
$$;

-- 2. Un membre ne modifie que ses préférences sur son propre profil :
--    rôle, commissions, activation, e-mail et Stripe restent à l'administrateur.
--    Les appels serveur (clé de service, sans utilisateur) ne sont pas concernés.
create or replace function public.profil_champs_proteges()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or est_admin() then return new; end if;
  if new.id is distinct from old.id
     or new.role is distinct from old.role
     or new.commission_rate is distinct from old.commission_rate
     or new.recurring_commission_rate is distinct from old.recurring_commission_rate
     or new.is_active is distinct from old.is_active
     or new.deleted_at is distinct from old.deleted_at
     or new.email is distinct from old.email
     or new.stripe_account_id is distinct from old.stripe_account_id
     or new.stripe_payouts_enabled is distinct from old.stripe_payouts_enabled
     or new.created_at is distinct from old.created_at then
    raise exception 'Modification réservée à l''administrateur.' using errcode = '42501';
  end if;
  return new;
end;
$$;
drop trigger if exists profil_champs_proteges on profiles;
create trigger profil_champs_proteges before update on profiles
  for each row execute function profil_champs_proteges();

-- 3. Images du profil : seulement des images encodées (ou une adresse https),
--    jamais du texte qui pourrait s'injecter dans la page.
alter table profiles drop constraint if exists profiles_avatar_image;
alter table profiles add constraint profiles_avatar_image check (
  avatar_url is null
  or avatar_url ~ '^data:image/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$'
  or avatar_url ~ '^https://[^"''<>\s]+$');
alter table profiles drop constraint if exists profiles_signature_image;
alter table profiles add constraint profiles_signature_image check (
  signature is null
  or (signature ~ '^data:image/png;base64,[A-Za-z0-9+/=]+$' and length(signature) < 600000));

-- 4. Un compte inactif (candidat en attente, membre désactivé) ne lit rien
--    de l'équipe : seulement son propre profil.
drop policy if exists profiles_lecture on profiles;
create policy profiles_lecture on profiles for select
  using (id = auth.uid() or est_membre_actif());
drop policy if exists profiles_maj on profiles;
create policy profiles_maj on profiles for update
  using (id = auth.uid() or est_admin())
  with check (id = auth.uid() or est_admin());

drop policy if exists messages_lecture on messages;
create policy messages_lecture on messages for select using (est_membre_actif());
drop policy if exists messages_envoi on messages;
create policy messages_envoi on messages for insert
  with check (est_membre_actif() and user_id = auth.uid());

drop policy if exists reactions_lecture on message_reactions;
create policy reactions_lecture on message_reactions for select using (est_membre_actif());
drop policy if exists reactions_ecriture on message_reactions;
create policy reactions_ecriture on message_reactions for insert
  with check (est_membre_actif() and user_id = auth.uid());

drop policy if exists activities_lecture on activities;
create policy activities_lecture on activities for select using (est_membre_actif());
drop policy if exists activities_creation on activities;
create policy activities_creation on activities for insert
  with check (est_membre_actif() and user_id = auth.uid());

drop policy if exists sessions_creation on activity_sessions;
create policy sessions_creation on activity_sessions for insert
  with check (est_membre_actif() and user_id = auth.uid());
drop policy if exists sessions_maj on activity_sessions;
create policy sessions_maj on activity_sessions for update
  using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists goals_lecture on goals;
create policy goals_lecture on goals for select using (est_membre_actif());
drop policy if exists goals_ecriture on goals;
create policy goals_ecriture on goals for all
  using (est_admin() or (est_membre_actif() and created_by = auth.uid()))
  with check (est_admin() or (est_membre_actif() and created_by = auth.uid()));

drop policy if exists prospects_lecture on prospects;
create policy prospects_lecture on prospects for select using (est_membre_actif());
drop policy if exists prospects_maj on prospects;
create policy prospects_maj on prospects for update
  using (est_admin() or (est_membre_actif() and assigned_to = auth.uid()))
  with check (est_admin() or (est_membre_actif() and assigned_to = auth.uid()));

drop policy if exists fiscal_lecture on fiscal_config;
create policy fiscal_lecture on fiscal_config for select using (est_membre_actif());

-- 5. Dossier de candidature : un visiteur dépose un dossier « en attente »,
--    il ne peut pas se l'accepter lui-même ni le rattacher à un profil.
drop policy if exists applications_depot on applications;
create policy applications_depot on applications for insert
  with check (coalesce(status, 'en_attente') = 'en_attente'
              and reviewed_at is null and reviewed_by is null
              and profile_id is null and note is null);

-- 6. Pièces jointes du chat : réservées aux membres actifs.
drop policy if exists chat_lecture on storage.objects;
create policy chat_lecture on storage.objects for select
  using (bucket_id = 'chat' and est_membre_actif());
drop policy if exists chat_depot on storage.objects;
create policy chat_depot on storage.objects for insert
  with check (bucket_id = 'chat' and est_membre_actif()
              and (storage.foldername(name))[1] = auth.uid()::text);

-- 7. Fonctions : rien d'appelable sans être connecté, chemin de recherche figé.
revoke execute on function public.fiche_en_livraison(uuid) from public, anon;
revoke execute on function public.fiches_livrees_masquees() from public, anon;
revoke execute on function public.touch_presence() from public, anon;
grant execute on function public.fiche_en_livraison(uuid) to authenticated;
grant execute on function public.fiches_livrees_masquees() to authenticated;
grant execute on function public.touch_presence() to authenticated;
revoke execute on function public.profil_champs_proteges() from public, anon, authenticated;
alter function public.etape_livraison(text) set search_path = public;
