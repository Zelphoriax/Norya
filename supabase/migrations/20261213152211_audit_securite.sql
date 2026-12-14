-- Audit de sécurité du 13 décembre 2026.

-- 1. Un compte qui naît par l'inscription publique ne doit pas ouvrir le CRM.
--    Seuls les comptes déjà confirmés à la création (créés par l'administrateur)
--    s'ouvrent actifs ; les autres attendent que l'administrateur les active.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, email, full_name, role, is_active)
  values (new.id, new.email, new.raw_user_meta_data ->> 'full_name', 'commercial',
          new.email_confirmed_at is not null)
  on conflict (id) do nothing;
  return new;
end;
$$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;

-- 2. Réservation publique d'un RDV (appelable sans compte).
create or replace function public.reserver_rdv(p_debut timestamptz, p_nom text, p_entreprise text,
  p_telephone text, p_email text, p_message text, p_setter uuid, p_fiche uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_jeton uuid; v_setter uuid; v_fiche fiches%rowtype; v_local timestamp; v_chiffres text;
begin
  p_nom := btrim(coalesce(p_nom, '')); p_telephone := btrim(coalesce(p_telephone, ''));
  v_chiffres := right(regexp_replace(p_telephone, '\D', '', 'g'), 9);
  if length(p_nom) < 2 or length(v_chiffres) < 9 then
    raise exception 'Nom et téléphone obligatoires.';
  end if;
  perform pg_advisory_xact_lock(hashtext('rdv' || p_debut::text));
  if p_debut <= now() + interval '2 hours' or p_debut > now() + interval '31 days'
     or not exists (select 1 from creneaux_libres(30) c where c.debut = p_debut) then
    raise exception 'Ce créneau n''est plus disponible, choisissez-en un autre.';
  end if;
  if (select count(*) from rdv
      where right(regexp_replace(coalesce(telephone, ''), '\D', '', 'g'), 9) = v_chiffres
        and created_at > now() - interval '1 day') >= 3 then
    raise exception 'Trop de réservations pour ce numéro aujourd''hui.';
  end if;

  select id into v_setter from profiles
   where id = p_setter and role = 'commercial' and is_active and deleted_at is null;

  select * into v_fiche from fiches
   where id = p_fiche and statut = 'actif' and etape <> 'a_verifier' and not etape_livraison(etape);
  if found and exists (select 1 from rdv where fiche_id = v_fiche.id
                       and statut in ('a_attribuer', 'attribue') and debut > now()) then
    raise exception 'Un rendez-vous est déjà prévu : utilisez le lien reçu pour le suivre ou l''annuler.';
  end if;

  insert into rdv (debut, setter_id, fiche_id, nom, entreprise, telephone, email, message)
  values (p_debut, v_setter, v_fiche.id, left(p_nom, 120),
          nullif(left(btrim(coalesce(p_entreprise, '')), 160), ''), left(p_telephone, 30),
          nullif(left(btrim(coalesce(p_email, '')), 200), ''), nullif(left(btrim(coalesce(p_message, '')), 1000), ''))
  returning jeton into v_jeton;

  -- La fiche du prospect avance d'elle-même : RDV noté, étape Call si elle était avant.
  if v_fiche.id is not null then
    v_local := p_debut at time zone 'Europe/Paris';
    update fiches set
      donnees = coalesce(donnees, '{}'::jsonb) || jsonb_build_object('rdv_date', to_char(v_local, 'YYYY-MM-DD"T"HH24:MI')),
      prochaine_action = 'Prochain RDV', prochaine_action_date = v_local::date,
      etape = case when etape in ('prospect', 'contact') then 'call' else etape end
    where id = v_fiche.id;
    insert into fiche_events (fiche_id, user_id, type, note)
      values (v_fiche.id, v_setter, 'rdv', 'RDV réservé par le prospect : ' || to_char(v_local, 'DD/MM à HH24:MI'));
    if v_fiche.etape in ('prospect', 'contact') then
      insert into fiche_events (fiche_id, user_id, type, de_etape, vers_etape) values (v_fiche.id, v_setter, 'etape', v_fiche.etape, 'call');
    end if;
  end if;
  return v_jeton;
end;
$$;
revoke execute on function public.reserver_rdv(timestamptz, text, text, text, text, text, uuid, uuid) from public;
grant execute on function public.reserver_rdv(timestamptz, text, text, text, text, text, uuid, uuid) to anon, authenticated;

-- 3. Fonctions de déclencheur retirées de l'API.
revoke execute on function public.fiches_audit_admin()     from public, anon, authenticated;
revoke execute on function public.fiches_audit_prerempli() from public, anon, authenticated;
revoke execute on function public.fiches_maj_dates()       from public, anon, authenticated;
revoke execute on function public.fiche_jour_appel()       from public, anon, authenticated;

-- 4. Dépôt « chat » : 10 Mo maximum, types limités (plus de HTML/SVG).
update storage.buckets
   set file_size_limit = 10485760,
       allowed_mime_types = array[
         'image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/heic',
         'application/pdf', 'text/plain', 'text/csv',
         'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
         'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet']
 where id = 'chat';
