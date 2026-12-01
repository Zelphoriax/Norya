-- Réglages partagés de l'équipe (clé / valeur). Premier usage : les hypothèses
-- du calculateur VAQ. Tout membre actif les lit, seul un administrateur les change.
create table if not exists parametres (
  cle        text primary key,
  valeur     jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid references profiles(id) on delete set null default auth.uid()
);

alter table parametres enable row level security;

drop policy if exists parametres_lecture on parametres;
create policy parametres_lecture on parametres for select
  using (est_membre_actif());

drop policy if exists parametres_creation on parametres;
create policy parametres_creation on parametres for insert
  with check (est_admin());

drop policy if exists parametres_maj on parametres;
create policy parametres_maj on parametres for update
  using (est_admin()) with check (est_admin());

-- Valeurs de départ = les objectifs de Norya : 2 clients à 2 500 €, 20 % de
-- closing, 10 % de taux de RDV, 20 jours travaillés.
insert into parametres (cle, valeur)
values ('vaq', '{"ca":5000,"prix":2500,"closing":20,"rdv":10,"jours":20}'::jsonb)
on conflict (cle) do nothing;
