-- Rappels SMS à l'artisan : la veille à 18 h et 1 h avant le rendez-vous (fonction sms-rdv).
alter table public.rdv
  add column if not exists sms_veille_le timestamptz,
  add column if not exists sms_heure_le timestamptz;

create or replace function public.rdv_sms_appel(p_id uuid, p_type text default 'confirmation')
returns void language plpgsql security definer set search_path = public as $$
begin
  perform net.http_post(
    url := 'https://byrmapbnxnsxifpafbds.supabase.co/functions/v1/sms-rdv',
    body := jsonb_build_object('id', p_id, 'type', p_type),
    headers := '{"Content-Type":"application/json"}'::jsonb,
    timeout_milliseconds := 10000);
end $$;
drop function if exists public.rdv_sms_appel(uuid);
revoke all on function public.rdv_sms_appel(uuid, text) from public, anon, authenticated;

create or replace function public.rdv_sms_rappels()
returns integer language plpgsql security definer set search_path = public as $$
declare r record; n integer := 0; paris timestamp := now() at time zone 'Europe/Paris';
begin
  -- La veille, entre 18 h et 21 h (heure de Paris), pour les RDV du lendemain.
  if extract(hour from paris) between 18 and 20 then
    for r in select id from rdv
      where sms_veille_le is null and statut in ('a_attribuer', 'attribue')
        and (debut at time zone 'Europe/Paris')::date = paris::date + 1
        and created_at < now() - interval '2 hours'
        and coalesce(sms_erreur, '') not like 'Numéro%'
    loop
      perform rdv_sms_appel(r.id, 'veille'); n := n + 1;
    end loop;
  end if;
  -- Une heure avant.
  for r in select id from rdv
    where sms_heure_le is null and statut in ('a_attribuer', 'attribue')
      and debut > now() + interval '50 minutes' and debut <= now() + interval '65 minutes'
      and created_at < now() - interval '2 hours'
      and coalesce(sms_erreur, '') not like 'Numéro%'
  loop
    perform rdv_sms_appel(r.id, 'heure'); n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.rdv_sms_rappels() from public, anon, authenticated;

select cron.unschedule(jobid) from cron.job where jobname = 'rdv_sms_rappels';
select cron.schedule('rdv_sms_rappels', '*/5 * * * *', 'select public.rdv_sms_rappels()');
