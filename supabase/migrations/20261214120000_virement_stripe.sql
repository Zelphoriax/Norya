-- Virement par Stripe : chaque entreprise cliente a un IBAN dédié chez Stripe.
-- Les coordonnées (donnees.virement), le client Stripe (donnees.stripe_client)
-- et l'historique des paiements (donnees.paiements) ne sont écrits que par le
-- serveur (fonctions Stripe). Depuis le navigateur, admin compris, ils sont
-- toujours conservés tels quels : personne ne peut y glisser un autre IBAN, et
-- une sauvegarde de fiche un peu ancienne ne les efface pas.
create or replace function public.fiches_virement_protege()
returns trigger language plpgsql security definer set search_path = public as $$
declare k text;
begin
  if auth.uid() is null then return new; end if;
  if jsonb_typeof(new.donnees) is distinct from 'object' then return new; end if;
  foreach k in array array['virement', 'stripe_client', 'paiements'] loop
    if tg_op = 'UPDATE' and jsonb_typeof(old.donnees) = 'object' and old.donnees ? k then
      new.donnees := jsonb_set(new.donnees, array[k], old.donnees -> k);
    else
      new.donnees := new.donnees - k;
    end if;
  end loop;
  return new;
end; $$;
drop trigger if exists fiches_virement_protege on fiches;
create trigger fiches_virement_protege before insert or update on fiches
  for each row execute function fiches_virement_protege();

-- Virement reçu sur Stripe : appelé uniquement par le webhook (service_role).
-- Rejouable sans effet : un même paiement n'est compté qu'une fois.
create or replace function public.paiement_recu_stripe(p_fiche uuid, p_pi text, p_montant numeric)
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
         || jsonb_build_array(jsonb_build_object('pi', p_pi, 'montant', p_montant, 'le', now(), 'moyen', 'virement_stripe')));
  if d -> 'virement' ->> 'pi' = p_pi then
    d := jsonb_set(d, '{virement,statut}', '"succeeded"');
    d := jsonb_set(d, '{virement,reste}', '0');
    d := jsonb_set(d, '{virement,recu_le}', to_jsonb(now()));
  end if;
  insert into fiche_events (fiche_id, user_id, type, note)
    values (p_fiche, null, 'statut', 'Virement reçu par Stripe : ' || to_char(p_montant, 'FM999G999D00') || ' €');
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
revoke all on function public.paiement_recu_stripe(uuid, text, numeric) from public, anon, authenticated;
grant execute on function public.paiement_recu_stripe(uuid, text, numeric) to service_role;

-- Virement partiel : on note seulement ce qui reste à recevoir.
create or replace function public.virement_partiel_stripe(p_fiche uuid, p_pi text, p_reste numeric)
returns void language plpgsql security definer set search_path = public as $$
begin
  update fiches set donnees = jsonb_set(jsonb_set(donnees, '{virement,reste}', to_jsonb(p_reste)), '{virement,partiel_le}', to_jsonb(now()))
   where id = p_fiche and donnees -> 'virement' ->> 'pi' = p_pi;
end; $$;
revoke all on function public.virement_partiel_stripe(uuid, text, numeric) from public, anon, authenticated;
grant execute on function public.virement_partiel_stripe(uuid, text, numeric) to service_role;
