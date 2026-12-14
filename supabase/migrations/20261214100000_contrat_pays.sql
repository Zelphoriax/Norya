-- Partenaires établis au Canada ou au Maroc : le pays de résidence et
-- l'identifiant d'entreprise du pays (SIRET, NEQ ou numéro d'entreprise, ICE).
alter table contrats_commerciaux
  add column if not exists pays text not null default 'FR';
alter table contrats_commerciaux drop constraint if exists contrats_commerciaux_pays_check;
alter table contrats_commerciaux add constraint contrats_commerciaux_pays_check
  check (pays in ('FR', 'CA', 'MA'));
alter table contrats_commerciaux drop constraint if exists contrats_commerciaux_siret_check;
alter table contrats_commerciaux add constraint contrats_commerciaux_siret_check check (
  (pays = 'FR' and siret ~ '^[0-9]{14}$') or
  (pays = 'CA' and siret ~ '^[0-9]{9,10}$') or
  (pays = 'MA' and siret ~ '^[0-9]{15}$')
);
