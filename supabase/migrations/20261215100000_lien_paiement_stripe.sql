-- Lien de paiement Stripe (carte, prélèvement SEPA, virement, PayPal…).
-- donnees.paiement_lien n'est écrit que par le serveur, comme les coordonnées.
create or replace function public.fiches_virement_protege()
returns trigger language plpgsql security definer set search_path = public as $$
declare k text;
begin
  if auth.uid() is null then return new; end if;
  if jsonb_typeof(new.donnees) is distinct from 'object' then return new; end if;
  foreach k in array array['virement', 'stripe_client', 'paiements', 'paiement_lien'] loop
    if tg_op = 'UPDATE' and jsonb_typeof(old.donnees) = 'object' and old.donnees ? k then
      new.donnees := jsonb_set(new.donnees, array[k], old.donnees -> k);
    else
      new.donnees := new.donnees - k;
    end if;
  end loop;
  return new;
end; $$;

-- Paiement abouti : noté une seule fois, le lien correspondant est marqué payé,
-- et la fiche passe en onboarding si elle attendait son paiement.
drop function if exists public.paiement_recu_stripe(uuid, text, numeric);
create or replace function public.paiement_recu_stripe(p_fiche uuid, p_pi text, p_montant numeric, p_jeton text default null)
returns void language plpgsql security definer set search_path = public as $$
declare f fiches%rowtype; d jsonb;
begin
  select * into f from fiches where id = p_fiche for update;
  if not found then return; end if;
  d := coalesce(f.donnees, '{}'::jsonb);
  if exists (select 1 from jsonb_array_elements(coalesce(d -> 'paiements', '[]'::jsonb)) x where x ->> 'pi' = p_pi) then
    return;
  end if;
  d := jsonb_set(d, '{paiements}', coalesce(d -> 'paiements', '[]'::jsonb)
         || jsonb_build_array(jsonb_build_object('pi', p_pi, 'montant', p_montant, 'le', now(), 'moyen', 'stripe')));
  if p_jeton is not null and d -> 'paiement_lien' ->> 'jeton' = p_jeton then
    d := jsonb_set(d, '{paiement_lien,paye_le}', to_jsonb(now()));
  end if;
  if d -> 'virement' ->> 'pi' = p_pi then
    d := jsonb_set(d, '{virement,statut}', '"succeeded"');
    d := jsonb_set(d, '{virement,reste}', '0');
  end if;
  insert into fiche_events (fiche_id, user_id, type, note)
    values (p_fiche, null, 'statut', 'Paiement reçu par Stripe : ' || to_char(p_montant, 'FM999G999D00') || ' €');
  if f.etape = 'paiement' then
    insert into fiche_events (fiche_id, user_id, type, de_etape, vers_etape)
      values (p_fiche, null, 'etape', 'paiement', 'onboarding');
    update fiches set
      etape = 'onboarding', statut = 'actif', motif_perte = null,
      donnees = d || jsonb_build_object('paye', true),
      prochaine_action = 'Récupérer photos, accès et objectif',
      prochaine_action_date = current_date + 1
    where id = p_fiche;
  else
    update fiches set donnees = d where id = p_fiche;
  end if;
end; $$;
revoke all on function public.paiement_recu_stripe(uuid, text, numeric, text) from public, anon, authenticated;
grant execute on function public.paiement_recu_stripe(uuid, text, numeric, text) to service_role;

-- Virement partiel : on note ce qui reste à recevoir sur le lien en cours.
create or replace function public.virement_partiel_stripe(p_fiche uuid, p_pi text, p_reste numeric)
returns void language plpgsql security definer set search_path = public as $$
begin
  update fiches set donnees = jsonb_set(donnees, '{paiement_lien,reste}', to_jsonb(p_reste))
   where id = p_fiche and donnees ? 'paiement_lien';
  update fiches set donnees = jsonb_set(donnees, '{virement,reste}', to_jsonb(p_reste))
   where id = p_fiche and donnees -> 'virement' ->> 'pi' = p_pi;
end; $$;
revoke all on function public.virement_partiel_stripe(uuid, text, numeric) from public, anon, authenticated;
grant execute on function public.virement_partiel_stripe(uuid, text, numeric) to service_role;
