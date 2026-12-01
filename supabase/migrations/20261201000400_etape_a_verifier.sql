-- Nouvelle étape « À vérifier », au-dessus de Prospect : les prospects importés
-- y attendent d'être vérifiés un par un avant d'entrer dans le pipeline.
alter table fiches drop constraint if exists fiches_etape_valide;
alter table fiches add constraint fiches_etape_valide check (etape in (
  'a_verifier','prospect','contact','call','proposition','paiement',
  'onboarding','livraison','resultat','retention'
));
