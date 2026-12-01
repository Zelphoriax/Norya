-- Colonnes de profil utilisées par l'appli mais absentes du schéma reconstitué :
--   theme         thème d'affichage choisi dans Réglages
--   hide_sales    masquage des ventes aux autres membres
--   onboarded_at  date à laquelle le guide de démarrage a été vu
--   deleted_at    membre retiré de l'équipe (conservé pour l'historique)
alter table profiles
  add column if not exists theme        text,
  add column if not exists hide_sales   boolean not null default false,
  add column if not exists onboarded_at timestamptz,
  add column if not exists deleted_at   timestamptz;
