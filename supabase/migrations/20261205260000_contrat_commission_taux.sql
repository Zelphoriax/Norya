-- Le taux de commission du profil est recopié dans le contrat à la signature.
alter table contrats_commerciaux add column if not exists commission_taux numeric check (commission_taux between 0 and 100);

create or replace function public.contrat_date_serveur()
returns trigger language plpgsql security definer set search_path = public as $$
declare p profiles%rowtype;
begin
  select * into p from profiles where id = new.profile_id;
  new.signe_le := now();
  new.mission := coalesce(p.mission, 'both');
  new.date_debut := coalesce(p.date_debut, current_date);
  new.commission_taux := coalesce(p.commission_rate, 40);
  return new;
end;
$$;
revoke execute on function public.contrat_date_serveur() from public, anon, authenticated;
