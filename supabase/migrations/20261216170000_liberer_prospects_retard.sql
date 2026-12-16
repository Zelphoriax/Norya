-- Une fiche en « Prise de contact » dont l'action prévue est dépassée de plus
-- de 3 jours revient dans les prospects, sans commercial : un autre peut la
-- reprendre. Vérifié toutes les heures par pg_cron.

-- Pendant la remise, le commercial qui déclencherait l'opération n'est pas
-- ajouté aux intervenants.
create or replace function public.fiches_intervenants()
 returns trigger language plpgsql security definer set search_path to 'public'
as $function$
declare uid uuid := auth.uid(); garder boolean; change boolean;
  ignore text[] := array['updated_at', 'etape_depuis', 'intervenants'];
begin
  if current_setting('norya.liberation', true) = '1' then return new; end if;
  if uid is null or not est_commercial(uid) then return new; end if;
  if tg_op = 'INSERT' then
    new.intervenants := array[uid];
    return new;
  end if;
  -- Le commercial se retire lui-même : on respecte son choix.
  if uid = any(old.intervenants) and not uid = any(coalesce(new.intervenants, '{}')) then
    new.intervenants := array_remove(old.intervenants, uid);
    return new;
  end if;
  change := (to_jsonb(new) - ignore) || jsonb_build_object('donnees', coalesce(new.donnees, '{}'::jsonb) - 'audit_client')
         is distinct from
            (to_jsonb(old) - ignore) || jsonb_build_object('donnees', coalesce(old.donnees, '{}'::jsonb) - 'audit_client');
  garder := uid = any(old.intervenants) or change;
  new.intervenants := array_remove(old.intervenants, uid)
    || case when garder then array[uid] else '{}'::uuid[] end;
  return new;
end;
$function$;

create or replace function public.liberer_prospects_en_retard()
returns integer language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  perform set_config('norya.liberation', '1', true);
  with l as (
    update fiches set etape = 'prospect', responsable_id = null, intervenants = '{}',
      prochaine_action_date = current_date
    where statut = 'actif' and etape = 'contact'
      and prochaine_action_date < current_date - 3
    returning id
  ), ev as (
    insert into fiche_events (fiche_id, user_id, type, de_etape, vers_etape, note)
    select id, null, 'etape', 'contact', 'prospect',
      'Remise dans les prospects : action dépassée de plus de 3 jours' from l
    returning 1
  )
  select count(*) into n from ev;
  perform set_config('norya.liberation', '', true);
  return n;
end; $$;
revoke all on function public.liberer_prospects_en_retard() from public, anon, authenticated;

create extension if not exists pg_cron;
select cron.unschedule(jobid) from cron.job where jobname = 'liberer_prospects_en_retard';
select cron.schedule('liberer_prospects_en_retard', '7 * * * *', 'select public.liberer_prospects_en_retard()');
