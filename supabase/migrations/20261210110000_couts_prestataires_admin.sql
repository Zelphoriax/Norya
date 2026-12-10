-- Coût des prestataires par fiche : lisible et modifiable par l'administrateur seul.
create table if not exists public.fiche_couts (
  fiche_id uuid primary key references public.fiches(id) on delete cascade,
  cout_prestataires numeric check (cout_prestataires is null or cout_prestataires >= 0),
  updated_at timestamptz not null default now()
);
alter table public.fiche_couts enable row level security;
drop policy if exists fiche_couts_admin on public.fiche_couts;
create policy fiche_couts_admin on public.fiche_couts for all to authenticated
  using (public.est_admin()) with check (public.est_admin());
revoke all on public.fiche_couts from anon;
grant select, insert, update, delete on public.fiche_couts to authenticated;
-- Les anciens coûts rangés dans la fiche passent dans la table réservée.
insert into public.fiche_couts (fiche_id, cout_prestataires)
  select id, nullif(donnees->>'cout_prestataires', '')::numeric from public.fiches where donnees ? 'cout_prestataires'
  on conflict (fiche_id) do nothing;
update public.fiches set donnees = donnees - 'cout_prestataires' where donnees ? 'cout_prestataires';
