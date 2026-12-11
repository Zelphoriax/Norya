-- « Paiement reçu » : réservé à l'administrateur, qui confirme l'arrivée du virement.
create or replace function public.paiement_recu(p_fiche uuid)
 returns void
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare f fiches%rowtype;
begin
  if not est_admin() then raise exception 'Seul l''administrateur confirme un paiement reçu.' using errcode = '42501'; end if;
  select * into f from fiches where id = p_fiche for update;
  if not found then raise exception 'Prospect introuvable.'; end if;
  if f.etape <> 'paiement' then raise exception 'Le prospect doit être à l''étape Paiement.'; end if;
  insert into fiche_events (fiche_id, user_id, type, note)
    values (p_fiche, auth.uid(), 'statut', 'Paiement reçu');
  insert into fiche_events (fiche_id, user_id, type, de_etape, vers_etape)
    values (p_fiche, auth.uid(), 'etape', 'paiement', 'onboarding');
  update fiches set
    etape = 'onboarding', statut = 'actif', motif_perte = null,
    donnees = coalesce(donnees, '{}'::jsonb) || jsonb_build_object('paye', true),
    prochaine_action = 'Récupérer photos, accès et objectif',
    prochaine_action_date = current_date + 1
  where id = p_fiche;
end;
$function$;
