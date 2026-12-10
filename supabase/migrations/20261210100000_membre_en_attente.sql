-- Statut « En attente » : le membre est actif mais attend que l'équipe Norya
-- lui attribue un numéro. Seul l'administrateur peut poser ou lever ce statut.
alter table public.profiles add column if not exists en_attente boolean not null default false;

create or replace function public.profil_champs_proteges()
 returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if auth.uid() is null or est_admin() then return new; end if;
  if new.id is distinct from old.id
     or new.role is distinct from old.role
     or new.commission_rate is distinct from old.commission_rate
     or new.recurring_commission_rate is distinct from old.recurring_commission_rate
     or new.is_active is distinct from old.is_active
     or new.en_attente is distinct from old.en_attente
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
