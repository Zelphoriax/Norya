-- SMS de confirmation envoyé à l'artisan quand un rendez-vous est pris (Brevo, fonction sms-rdv).
create extension if not exists pg_net;

alter table public.rdv
  add column if not exists sms_confirme_le timestamptz,
  add column if not exists sms_essais integer not null default 0,
  add column if not exists sms_erreur text;

create or replace function public.rdv_sms_appel(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform net.http_post(
    url := 'https://byrmapbnxnsxifpafbds.supabase.co/functions/v1/sms-rdv',
    body := jsonb_build_object('id', p_id),
    headers := '{"Content-Type":"application/json"}'::jsonb,
    timeout_milliseconds := 10000);
end $$;
revoke all on function public.rdv_sms_appel(uuid) from public, anon, authenticated;

create or replace function public.rdv_sms_confirmation()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform rdv_sms_appel(new.id);
  return new;
exception when others then
  return new; -- un souci d'envoi ne doit jamais bloquer la prise du RDV
end $$;
revoke all on function public.rdv_sms_confirmation() from public, anon, authenticated;

drop trigger if exists rdv_sms_confirmation on public.rdv;
create trigger rdv_sms_confirmation after insert on public.rdv
  for each row execute function public.rdv_sms_confirmation();

-- Relance des SMS non partis (Brevo indisponible, clé ajoutée après coup) pendant 2 heures.
create or replace function public.rdv_sms_relancer()
returns integer language plpgsql security definer set search_path = public as $$
declare r record; n integer := 0;
begin
  for r in select id from rdv
    where sms_confirme_le is null and sms_essais < 3 and statut in ('a_attribuer', 'attribue')
      and debut > now() and created_at > now() - interval '2 hours' and created_at < now() - interval '2 minutes'
  loop
    perform rdv_sms_appel(r.id); n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.rdv_sms_relancer() from public, anon, authenticated;

select cron.unschedule(jobid) from cron.job where jobname = 'rdv_sms_relancer';
select cron.schedule('rdv_sms_relancer', '*/10 * * * *', 'select public.rdv_sms_relancer()');
