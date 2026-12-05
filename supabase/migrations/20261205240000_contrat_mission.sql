-- Conditions particulières du contrat : mission et date de début, fixées
-- par l'administrateur sur le profil, recopiées dans le contrat à la signature.
alter table profiles add column if not exists mission text check (mission in ('setter', 'closer', 'both'));
alter table profiles add column if not exists date_debut date;
alter table contrats_commerciaux add column if not exists mission text check (mission in ('setter', 'closer', 'both'));
alter table contrats_commerciaux add column if not exists date_debut date;

create or replace function public.profil_champs_proteges()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or est_admin() then return new; end if;
  if new.id is distinct from old.id
     or new.role is distinct from old.role
     or new.commission_rate is distinct from old.commission_rate
     or new.recurring_commission_rate is distinct from old.recurring_commission_rate
     or new.is_active is distinct from old.is_active
     or new.deleted_at is distinct from old.deleted_at
     or new.email is distinct from old.email
     or new.stripe_account_id is distinct from old.stripe_account_id
     or new.stripe_payouts_enabled is distinct from old.stripe_payouts_enabled
     or new.mission is distinct from old.mission
     or new.date_debut is distinct from old.date_debut
     or new.created_at is distinct from old.created_at then
    raise exception 'Modification réservée à l''administrateur.' using errcode = '42501';
  end if;
  return new;
end;
$$;

-- À la signature, la mission et la date de début viennent du profil,
-- jamais de ce que le navigateur envoie.
create or replace function public.contrat_date_serveur()
returns trigger language plpgsql security definer set search_path = public as $$
declare p profiles%rowtype;
begin
  select * into p from profiles where id = new.profile_id;
  new.signe_le := now();
  new.mission := coalesce(p.mission, 'both');
  new.date_debut := coalesce(p.date_debut, current_date);
  return new;
end;
$$;
revoke execute on function public.contrat_date_serveur() from public, anon, authenticated;
