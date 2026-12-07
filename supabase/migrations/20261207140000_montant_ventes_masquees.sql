-- Les commerciaux voient le montant des ventes payées (en livraison) pour que
-- leur commission et leur bonus s'affichent juste dans l'onglet Équipe.
create or replace function public.fiches_livrees_masquees()
 returns table(id uuid, entreprise text, metier text, ville text, responsable_id uuid, statut text, etape text, etape_depuis timestamp with time zone, created_at timestamp with time zone, updated_at timestamp with time zone, donnees jsonb)
 language sql stable security definer set search_path to 'public'
as $function$
  select f.id, f.entreprise, f.metier, f.ville, f.responsable_id,
         f.statut, 'paiement'::text, f.etape_depuis, f.created_at, f.updated_at,
         jsonb_strip_nulls(jsonb_build_object('masquee', true, 'offre_montant', f.donnees -> 'offre_montant'))
  from fiches f
  where etape_livraison(f.etape)
    and est_membre_actif()
    and not est_admin();
$function$;
