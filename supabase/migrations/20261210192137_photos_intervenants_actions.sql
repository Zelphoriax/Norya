-- La photo d'un commercial n'apparaît sur un prospect qu'après une vraie action :
-- changement d'étape ou de statut, fiche perdue, modification en mode édition,
-- demande d'audit ou de devis. Ouvrir ou consulter une fiche ne compte pas.
create or replace function public.fiches_intervenants()
returns trigger language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); garder boolean; change boolean;
  ignore text[] := array['updated_at', 'etape_depuis', 'intervenants'];
begin
  if uid is null or not est_commercial(uid) then return new; end if;
  if tg_op = 'INSERT' then
    new.intervenants := array[uid];
    return new;
  end if;
  -- Le commercial se retire lui-même : on respecte son choix.
  if uid = any(old.intervenants) and not uid = any(coalesce(new.intervenants, '{}')) then
    new.intervenants := array_remove(old.intervenants, uid);
    return new;
  end if;
  change := (to_jsonb(new) - ignore) || jsonb_build_object('donnees', coalesce(new.donnees, '{}'::jsonb) - 'audit_client')
         is distinct from
            (to_jsonb(old) - ignore) || jsonb_build_object('donnees', coalesce(old.donnees, '{}'::jsonb) - 'audit_client');
  garder := uid = any(old.intervenants) or change;
  new.intervenants := array_remove(old.intervenants, uid)
    || case when garder then array[uid] else '{}'::uuid[] end;
  return new;
end;
$$;
revoke execute on function public.fiches_intervenants() from public, anon, authenticated;

-- Remise à zéro des photos actuelles, sauf sur les fiches déjà vendues
-- (livraison) : elles portent la commission de la vente.
update fiches set intervenants = '{}'
 where cardinality(intervenants) > 0
   and etape not in ('onboarding', 'livraison', 'resultat', 'retention');
