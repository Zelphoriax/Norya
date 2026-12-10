-- L'audit client est préparé et publié par l'administrateur seul.
-- Un commercial peut demander un audit (donnees.audit_demande) mais ne peut
-- pas modifier donnees.audit_client : sa valeur est conservée telle quelle.
create or replace function public.fiches_audit_admin()
 returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if auth.uid() is null or est_admin() then return new; end if;
  if jsonb_typeof(new.donnees) = 'object' then
    if old.donnees ? 'audit_client' then
      new.donnees := jsonb_set(new.donnees, '{audit_client}', old.donnees -> 'audit_client');
    else
      new.donnees := new.donnees - 'audit_client';
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists fiches_audit_admin on public.fiches;
-- Nommé pour passer avant fiches_audit_prerempli (ordre alphabétique).
create trigger fiches_audit_admin before update on public.fiches
  for each row execute function public.fiches_audit_admin();
