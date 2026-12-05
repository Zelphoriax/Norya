-- Commerciaux intervenus sur un prospect : leur photo s'affiche sur la fiche.
-- Toute modification ou interaction ajoute le commercial ; il peut se retirer.
alter table fiches add column if not exists intervenants uuid[] not null default '{}';

create or replace function public.est_commercial(u uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = u and role <> 'admin');
$$;
revoke execute on function public.est_commercial(uuid) from public, anon;
grant execute on function public.est_commercial(uuid) to authenticated;

-- Rattrapage : responsables et auteurs du journal déjà présents.
update fiches f set intervenants = coalesce((
  select array_agg(distinct u) from (
    select f.responsable_id u union all
    select e.user_id from fiche_events e where e.fiche_id = f.id) s
  where u is not null and est_commercial(u)), '{}');

-- Un commercial ne touche qu'à sa propre présence dans la liste :
-- il s'y ajoute en modifiant la fiche, il s'en retire en s'enlevant.
create or replace function public.fiches_intervenants()
returns trigger language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); garder boolean;
begin
  if uid is null or not est_commercial(uid) then return new; end if;
  if tg_op = 'INSERT' then
    new.intervenants := array[uid];
    return new;
  end if;
  garder := not (uid = any(old.intervenants) and not uid = any(coalesce(new.intervenants, '{}')));
  new.intervenants := array_remove(old.intervenants, uid)
    || case when garder then array[uid] else '{}'::uuid[] end;
  return new;
end;
$$;
revoke execute on function public.fiches_intervenants() from public, anon, authenticated;
drop trigger if exists fiches_intervenants on fiches;
create trigger fiches_intervenants before insert or update on fiches
  for each row execute function fiches_intervenants();

-- Une note, un appel ou tout autre événement du journal compte aussi.
create or replace function public.fiche_event_intervenant()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.user_id is not null and est_commercial(new.user_id) then
    update fiches set intervenants = array_append(intervenants, new.user_id)
      where id = new.fiche_id and not new.user_id = any(intervenants);
  end if;
  return new;
end;
$$;
revoke execute on function public.fiche_event_intervenant() from public, anon, authenticated;
drop trigger if exists fiche_event_intervenant on fiche_events;
create trigger fiche_event_intervenant after insert on fiche_events
  for each row execute function fiche_event_intervenant();
