-- Un prospect actif sur lequel un commercial est déjà positionné (responsable
-- ou intervenant) passe tout seul en « Prise de contact ».
-- Le trigger s'appelle fiches_j_… pour passer après fiches_intervenants
-- (qui ajoute le commercial) et avant fiches_maj_dates (qui date l'étape).

create or replace function public.premier_commercial(p_resp uuid, p_inter uuid[])
returns uuid language sql stable security definer set search_path = public as $$
  select x from unnest(array[p_resp] || coalesce(p_inter, '{}')) with ordinality u(x, i)
  where x is not null and est_commercial(x) order by i limit 1;
$$;

create or replace function public.fiches_prise_contact_auto()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.statut = 'actif' and new.etape = 'prospect'
     and premier_commercial(new.responsable_id, new.intervenants) is not null then
    new.etape := 'contact';
    perform set_config('norya.contact_auto',
      coalesce(current_setting('norya.contact_auto', true), '') || ',' || new.id::text || ',', true);
  end if;
  return new;
end; $$;

create or replace function public.fiches_prise_contact_journal()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if position(',' || new.id::text || ',' in coalesce(current_setting('norya.contact_auto', true), '')) > 0 then
    perform set_config('norya.contact_auto',
      replace(current_setting('norya.contact_auto', true), ',' || new.id::text || ',', ''), true);
    insert into fiche_events (fiche_id, user_id, type, de_etape, vers_etape, note)
      values (new.id, premier_commercial(new.responsable_id, new.intervenants), 'etape', 'prospect', 'contact',
              'Passée en prise de contact : un commercial est positionné dessus');
  end if;
  return null;
end; $$;

drop trigger if exists fiches_j_prise_contact on public.fiches;
create trigger fiches_j_prise_contact before insert or update on public.fiches
  for each row execute function public.fiches_prise_contact_auto();
drop trigger if exists fiches_z_prise_contact_journal on public.fiches;
create trigger fiches_z_prise_contact_journal after insert or update on public.fiches
  for each row execute function public.fiches_prise_contact_journal();

-- Les prospects déjà pris passent tout de suite en prise de contact.
update public.fiches set updated_at = now()
where statut = 'actif' and etape = 'prospect'
  and premier_commercial(responsable_id, intervenants) is not null;
