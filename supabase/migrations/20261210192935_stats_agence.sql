-- Statistiques d'une agence partenaire : uniquement l'activité de ses setters.
-- Les fiches sont désignées par un identifiant opaque ; seuls l'entreprise,
-- l'étape et le montant sortent, jamais de téléphone ni d'e-mail.
create or replace function public.stats_agence(p_agence uuid default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare a uuid; res jsonb;
begin
  a := agence_cible(p_agence);
  with s as (
    select id, coalesce(nullif(btrim(full_name), ''), split_part(email, '@', 1)) as nom, is_active, created_at
    from profiles where agence_id = a and deleted_at is null
  ),
  ev as (
    select e.* from fiche_events e join s on s.id = e.user_id
    where e.created_at > now() - interval '730 days'
  ),
  fx as (
    select distinct f.id from fiches f
    where exists (select 1 from fiche_events e join s on s.id = e.user_id where e.fiche_id = f.id)
       or exists (select 1 from s where s.id = f.responsable_id or s.id = any(coalesce(f.intervenants, '{}')))
  )
  select jsonb_build_object(
    'taux', (select taux_setters from profiles where id = a),
    'disponibles', (select count(*) from fiches where statut = 'actif' and etape = 'prospect'),
    'a_verifier', (select count(*) from fiches where statut = 'actif' and etape = 'a_verifier'),
    'setters', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'nom', nom, 'actif', is_active, 'depuis', created_at) order by nom) from s), '[]'::jsonb),
    'events', coalesce((select jsonb_agg(jsonb_build_object('f', left(md5(fiche_id::text), 16), 'u', user_id, 't', type,
               'v', vers_etape, 'p', (type = 'statut' and note ilike 'perdu%'), 'at', created_at)) from ev), '[]'::jsonb),
    'fiches', coalesce((select jsonb_agg(jsonb_build_object('f', left(md5(f.id::text), 16), 'entreprise', f.entreprise,
               'etape', f.etape, 'statut', f.statut,
               'montant', case when (f.donnees ->> 'offre_montant') ~ '^\d+(\.\d+)?$'
                               then (f.donnees ->> 'offre_montant')::numeric else 2500 end,
               'resp', case when f.responsable_id in (select id from s) then f.responsable_id end,
               'inter', coalesce((select jsonb_agg(x) from unnest(coalesce(f.intervenants, '{}')) x where x in (select id from s)), '[]'::jsonb),
               'etapes', coalesce((select jsonb_agg(distinct e.vers_etape) from fiche_events e where e.fiche_id = f.id and e.vers_etape is not null), '[]'::jsonb)))
             from fiches f join fx on fx.id = f.id), '[]'::jsonb),
    'rdv', coalesce((select jsonb_agg(jsonb_build_object('u', r.setter_id, 'cree', r.created_at, 'debut', r.debut, 'statut', r.statut))
             from rdv r join s on s.id = r.setter_id), '[]'::jsonb)
  ) into res;
  return res;
end;
$$;
revoke all on function public.stats_agence(uuid) from public, anon;
grant execute on function public.stats_agence(uuid) to authenticated;
