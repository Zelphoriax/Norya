-- Abonnement à un agenda externe (Google, Apple, Outlook) : chaque membre a
-- un lien secret qui sert ses rendez-vous au format iCalendar. Le jeton vit
-- dans une table à part, lisible par son seul propriétaire.
create table if not exists calendrier_jetons (
  profile_id uuid primary key references profiles(id) on delete cascade,
  jeton uuid not null unique default gen_random_uuid(),
  cree_le timestamptz not null default now()
);
alter table calendrier_jetons enable row level security;
-- Aucune politique : accès par les fonctions ci-dessous seulement.

create or replace function public.mon_jeton_calendrier(p_nouveau boolean default false)
returns uuid language plpgsql security definer set search_path = public as $$
declare v uuid;
begin
  if not est_membre_actif() then raise exception 'Accès refusé.'; end if;
  if p_nouveau then delete from calendrier_jetons where profile_id = auth.uid(); end if;
  insert into calendrier_jetons (profile_id) values (auth.uid()) on conflict (profile_id) do nothing;
  select jeton into v from calendrier_jetons where profile_id = auth.uid();
  return v;
end;
$$;
revoke execute on function public.mon_jeton_calendrier(boolean) from public, anon;
grant execute on function public.mon_jeton_calendrier(boolean) to authenticated;
