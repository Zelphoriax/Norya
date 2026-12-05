-- Les comptes sont créés par l'administrateur (tableau de bord Supabase) :
-- ils s'ouvrent actifs, en commercial. L'inscription publique doit rester
-- désactivée dans Authentication > Sign In / Providers.
alter table profiles alter column is_active set default true;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, email, full_name, role, is_active)
  values (new.id, new.email, new.raw_user_meta_data ->> 'full_name', 'commercial', true)
  on conflict (id) do nothing;
  return new;
end;
$$;
