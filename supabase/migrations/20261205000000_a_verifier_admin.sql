-- « À vérifier » est le tri de l'administrateur : un commercial ne lit pas
-- ces fiches et ne peut pas y renvoyer une fiche.
drop policy if exists fiches_lecture on fiches;
create policy fiches_lecture on fiches for select
  using (est_membre_actif() and (est_admin() or (not etape_livraison(etape) and etape <> 'a_verifier')));

drop policy if exists fiches_maj on fiches;
create policy fiches_maj on fiches for update
  using (est_membre_actif() and (est_admin() or (not etape_livraison(etape) and etape <> 'a_verifier')))
  with check (est_membre_actif() and (est_admin() or (not etape_livraison(etape) and etape <> 'a_verifier')));
