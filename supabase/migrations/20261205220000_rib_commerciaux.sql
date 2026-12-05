-- RIB des commerciaux, pour le versement de leurs commissions.
-- Saisi à la main (titulaire + IBAN) ou déposé en PDF / photo, ou les deux.
create table if not exists rib_commerciaux (
  profile_id uuid primary key default auth.uid() references profiles(id) on delete cascade,
  titulaire text not null check (length(titulaire) between 3 and 120),
  iban text check (iban ~ '^[A-Z]{2}[0-9]{2}[A-Z0-9]{11,30}$'),
  bic text check (bic ~ '^[A-Z0-9]{8}([A-Z0-9]{3})?$'),
  fichier text check (fichier ~ '^[0-9a-f-]{36}/rib-[0-9]+\.(pdf|jpg|png)$'),
  maj_le timestamptz not null default now(),
  check (iban is not null or fichier is not null),
  check (fichier is null or split_part(fichier, '/', 1) = profile_id::text)
);
alter table rib_commerciaux enable row level security;

drop policy if exists rib_lecture on rib_commerciaux;
create policy rib_lecture on rib_commerciaux for select using (profile_id = auth.uid() or est_admin());
drop policy if exists rib_creation on rib_commerciaux;
create policy rib_creation on rib_commerciaux for insert with check (est_membre_actif() and profile_id = auth.uid());
drop policy if exists rib_maj on rib_commerciaux;
create policy rib_maj on rib_commerciaux for update
  using (profile_id = auth.uid()) with check (est_membre_actif() and profile_id = auth.uid());
drop policy if exists rib_suppression on rib_commerciaux;
create policy rib_suppression on rib_commerciaux for delete using (profile_id = auth.uid() or est_admin());

-- Dépôt privé : chacun dans son dossier, l'administrateur lit tout.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('ribs', 'ribs', false, 5242880, array['application/pdf', 'image/jpeg', 'image/png'])
on conflict (id) do update set public = false, file_size_limit = 5242880,
  allowed_mime_types = array['application/pdf', 'image/jpeg', 'image/png'];

drop policy if exists ribs_lecture on storage.objects;
create policy ribs_lecture on storage.objects for select
  using (bucket_id = 'ribs' and ((storage.foldername(name))[1] = auth.uid()::text or est_admin()));
drop policy if exists ribs_depot on storage.objects;
create policy ribs_depot on storage.objects for insert
  with check (bucket_id = 'ribs' and est_membre_actif() and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists ribs_suppression on storage.objects;
create policy ribs_suppression on storage.objects for delete
  using (bucket_id = 'ribs' and ((storage.foldername(name))[1] = auth.uid()::text or est_admin()));
