-- Les tables « contacts » (formulaire de la vitrine) et « realisations »
-- (portfolio) étaient utilisées par le site mais n'avaient jamais été créées :
-- chaque message envoyé depuis la vitrine échouait.

create table if not exists public.contacts (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  nom text not null default '' check (char_length(nom) <= 200),
  email text not null check (char_length(email) between 3 and 320),
  telephone text not null default '' check (char_length(telephone) <= 40),
  ville text not null default '' check (char_length(ville) <= 120),
  message text not null check (char_length(message) between 1 and 5000),
  attachment_path text check (attachment_path is null or attachment_path like 'depot/%'),
  attachment_name text check (char_length(attachment_name) <= 255),
  attachment_size integer check (attachment_size is null or attachment_size between 0 and 10485760),
  attachment_type text check (char_length(attachment_type) <= 120),
  status text not null default 'nouveau' check (status in ('nouveau','traite')),
  handled_at timestamptz,
  handled_by uuid references public.profiles(id) on delete set null
);
alter table public.contacts enable row level security;

-- Tout visiteur peut écrire un message, mais seulement un message neuf.
create policy contacts_depot on public.contacts for insert to anon, authenticated
  with check (status = 'nouveau' and handled_at is null and handled_by is null);
-- Lecture, suivi et suppression : l'administrateur seul.
create policy contacts_lecture on public.contacts for select to authenticated using ((select public.est_admin()));
create policy contacts_maj on public.contacts for update to authenticated using ((select public.est_admin())) with check ((select public.est_admin()));
create policy contacts_suppression on public.contacts for delete to authenticated using ((select public.est_admin()));
grant insert on public.contacts to anon;
grant select, insert, update, delete on public.contacts to authenticated;

create table if not exists public.realisations (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  nom text not null check (char_length(nom) between 1 and 200),
  ville text check (char_length(ville) <= 120),
  categorie text check (char_length(categorie) <= 120),
  url text not null check (url ~ '^https?://'),
  ordre integer not null default 0,
  actif boolean not null default true
);
alter table public.realisations enable row level security;
create policy realisations_lecture on public.realisations for select to authenticated using ((select public.est_membre_actif()));
create policy realisations_creation on public.realisations for insert to authenticated with check ((select public.est_admin()));
create policy realisations_maj on public.realisations for update to authenticated using ((select public.est_admin())) with check ((select public.est_admin()));
create policy realisations_suppression on public.realisations for delete to authenticated using ((select public.est_admin()));
grant select, insert, update, delete on public.realisations to authenticated;

-- Pièces jointes du formulaire de contact : dépôt public dans « depot/ »,
-- 10 Mo au plus, lecture et suppression par l'administrateur seul.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('contact', 'contact', false, 10485760,
        array['application/pdf','image/jpeg','image/png','image/webp','image/heic',
              'application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document'])
on conflict (id) do nothing;
create policy contact_depot on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'contact' and (storage.foldername(name))[1] = 'depot');
create policy contact_lecture on storage.objects for select to authenticated
  using (bucket_id = 'contact' and (select public.est_admin()));
create policy contact_suppression on storage.objects for delete to authenticated
  using (bucket_id = 'contact' and (select public.est_admin()));
