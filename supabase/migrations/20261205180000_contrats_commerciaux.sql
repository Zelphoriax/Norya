-- Contrat de partenariat signé par chaque commercial à sa première connexion.
-- On garde les données saisies et la signature, jamais du HTML : le document
-- est reconstruit par le site à partir du texte de la version signée.
create table if not exists contrats_commerciaux (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null default auth.uid() references profiles(id) on delete cascade,
  version text not null check (length(version) <= 20),
  nom text not null check (length(nom) between 3 and 120),
  adresse text not null check (length(adresse) between 5 and 300),
  siret text not null check (siret ~ '^[0-9]{14}$'),
  telephone text check (length(telephone) <= 30),
  email text check (length(email) <= 200),
  signature text not null check (signature ~ '^data:image/png;base64,[A-Za-z0-9+/=]+$' and length(signature) < 600000),
  signe_le timestamptz not null default now(),
  unique (profile_id, version)
);
alter table contrats_commerciaux enable row level security;

drop policy if exists contrats_lecture on contrats_commerciaux;
create policy contrats_lecture on contrats_commerciaux for select
  using (profile_id = auth.uid() or est_admin());
drop policy if exists contrats_signature on contrats_commerciaux;
create policy contrats_signature on contrats_commerciaux for insert
  with check (est_membre_actif() and profile_id = auth.uid());
drop policy if exists contrats_suppression on contrats_commerciaux;
create policy contrats_suppression on contrats_commerciaux for delete using (est_admin());

-- La date de signature est celle du serveur, pas celle envoyée par le navigateur.
create or replace function public.contrat_date_serveur()
returns trigger language plpgsql set search_path = public as $$
begin new.signe_le := now(); return new; end;
$$;
drop trigger if exists contrat_date_serveur on contrats_commerciaux;
create trigger contrat_date_serveur before insert on contrats_commerciaux
  for each row execute function contrat_date_serveur();
