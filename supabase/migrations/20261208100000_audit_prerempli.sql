-- Audit client pré-réglé
-- Chaque fiche porte dans donnees.audit_client les points d'audit tirés de
-- ce que la prospection a relevé (donnees.audit : codes, preuves, note et
-- avis Google, site) et du « problème visible ». Le commercial génère le
-- PDF d'un clic. Un audit retouché à la main (sans « auto ») n'est jamais
-- écrasé ; un audit encore automatique suit les nouvelles informations.

create or replace function public.audit_prerempli(d jsonb, pv text, em text)
returns jsonb
language plpgsql
immutable
set search_path = public
as $$
declare
  a jsonb := case when jsonb_typeof(d -> 'audit') = 'object' then d -> 'audit' else '{}'::jsonb end;
  codes text[] := array(select upper(x) from jsonb_array_elements_text(
                    case when jsonb_typeof(a -> 'problemes') = 'array' then a -> 'problemes' else '[]'::jsonb end) x);
  t text := lower(
              coalesce((select string_agg(x, ' ; ') from jsonb_array_elements_text(
                case when jsonb_typeof(a -> 'preuves') = 'array' then a -> 'preuves' else '[]'::jsonb end) x), '')
              || ' ; ' || coalesce(pv, '') || ' ; ' || coalesce(em, ''));
  site text := nullif(btrim(coalesce(a ->> 'site', '')), '');
  ng numeric;
  ag int;
  m text;
  s jsonb := '{}'::jsonb;
  forts jsonb := '[]'::jsonb;
  cles_site text[] := array['site_absent','site_erreur','site_mobile','site_devis','site_date','site_lent','site_zone','site_recherche'];
begin
  if (a ->> 'note_google') ~ '^\s*\d+([.,]\d+)?\s*$' then ng := replace(btrim(a ->> 'note_google'), ',', '.')::numeric; end if;
  if ng is null then
    m := substring(t from 'google[^;]{0,60}?(\d[,.]\d) ?/ ?5');
    if m is not null then ng := replace(m, ',', '.')::numeric; end if;
  end if;
  if (a ->> 'avis_google') ~ '^\s*\d+\s*$' then ag := btrim(a ->> 'avis_google')::int; end if;
  if ag is null then
    m := substring(t from '\m(\d{1,4}) (?:seul )?avis');
    if m is not null then ag := m::int; end if;
  end if;

  /* Site internet */
  if site is not null and t ~ '(erreur|inaccessible|hors ligne|en construction|expiré|ne répond plus)' then
    s := s || '{"site_erreur":""}';
  elsif ('SITE' = any(codes) and site is null)
     or t ~ '(aucun site|pas de site|sans site|pas2site|sans lien « site|n.a pas de site)' then
    s := s || '{"site_absent":""}';
  elsif 'SITE' = any(codes) or 'CONTENU' = any(codes)
     or t ~ '(lorem|quasi vide|site daté|site ancien|site dépass|site obsolète)' then
    if t ~ '(mobile|smartphone|illisible sur téléphone)' then s := s || '{"site_mobile":""}'; end if;
    if t ~ '(aucun|sans|ni|pas de)[^;]{0,25}(devis|formulaire)' then s := s || '{"site_devis":""}'; end if;
    if t ~ '(site lent|\mlent à)' then s := s || '{"site_lent":""}'; end if;
    if t ~ '(zone d.intervention|villes? d.intervention)' then s := s || '{"site_zone":""}'; end if;
    if t ~ '(daté|ancien|dépass|vieux|obsolète|lorem|quasi vide|caractères|[@©] ?20[01][0-9]|webador|solocal|jamais personnalisé)'
       or not (s ?| cles_site) then
      s := s || '{"site_date":""}';
    end if;
  end if;

  /* Fiche Google */
  if t ~ '((pas de|aucune|sans) fiche google|absent de google|introuvable sur (google|maps)|pas sur google)' then
    s := s || '{"g_absente":""}';
    if 'AVIS' = any(codes) then s := s || '{"p_temoignages":""}'; end if;
  else
    if ng is not null and ng < 4 then
      s := s || jsonb_build_object('g_note', replace(to_char(ng, 'FM0.0'), '.', ',') || '/5');
    end if;
    if ag is not null and ag < 10 then
      s := s || jsonb_build_object('g_avis_peu', case ag when 0 then 'aucun avis' when 1 then '1 seul avis' else ag || ' avis' end);
    elsif 'AVIS' = any(codes) or t ~ '(peu d.avis|avis faibles?|pas d.avis|aucun avis)' then
      s := s || '{"g_avis_peu":""}';
    end if;
    if not s ? 'g_note' and t ~ '(note (basse|faible)|mauvaise note|avis négatifs nombreux)' then
      s := s || '{"g_note":""}';
    end if;
    if t ~ '(catégor|classé «|mots-clés)' then s := s || '{"g_categorie":""}'; end if;
    if t ~ 'avis négatif' then s := s || '{"g_avis_negatifs":""}'; end if;
  end if;

  /* Réseaux et image */
  if t ~ '(numéros? différents?|adresse différente|nom différent|deux domaines|différent selon|selon la plateforme|au nom de «|« [^»]+ » sur pagesjaunes, « [^»]+ » sur google)'
     or ('INCOHERENCE' = any(codes) and not s ? 'g_categorie') then
    s := s || '{"c_coordonnees":""}';
  end if;
  if t ~ '(réseaux? inactifs?|abandonn|dernière publication|plus publié|aucune publication depuis)' then
    s := s || '{"r_inactif":""}';
  elsif ('RESEAUX' = any(codes) or t ~ '(aucun réseau|ni facebook|aucun lien facebook|sans réseau|ni réseau)')
     and t !~ '(seulement une page facebook|présent sur (instagram|facebook))' then
    s := s || '{"r_aucun":""}';
  end if;
  if t ~ '@(gmail|hotmail|orange|wanadoo|yahoo|laposte|free|sfr|neuf|outlook|live|aol|icloud)\.'
     or t ~ 'adresse (gmail|hotmail|orange|yahoo|wanadoo|free|outlook)' then
    s := s || '{"i_email":""}';
  end if;
  if t ~ 'logo' then s := s || '{"i_logo":""}'; end if;
  if 'BRANDING' = any(codes) and not (s ?| array['i_email','i_logo']) and site is not null then
    s := s || '{"site_date":""}';
  end if;

  /* Preuves et confiance */
  if 'PREUVES' = any(codes)
     or t ~ '(aucune photo|presque aucune photo|aucune réalisation|pas de réalisation|sans photo\M|ni photo)' then
    s := s || '{"p_realisations":""}';
  end if;
  if t ~ 'avant[ /-]après' then s := s || '{"p_avant_apres":""}'; end if;
  if t ~ '((aucune|sans|pas de) (mention de la )?(décennale|garantie)|(décennale|garantie)[^;]{0,30}(absente|non affichée|introuvable))' then
    s := s || '{"p_garanties":""}';
  end if;

  /* Ce qui fonctionne déjà */
  if ng is not null and ng >= 4.5 and coalesce(ag, 0) >= 10 then forts := forts || '["f_avis"]'; end if;
  if site is not null and not (s ?| cles_site) and 'SITE' <> all(codes) then forts := forts || '["f_site"]'; end if;

  return jsonb_build_object('sel', s, 'forts', forts, 'auto', true);
end;
$$;

create or replace function public.fiches_audit_prerempli()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if jsonb_typeof(new.donnees) is distinct from 'object' then return new; end if;
  if jsonb_typeof(new.donnees -> 'audit_client') is distinct from 'object'
     or ((new.donnees -> 'audit_client' ->> 'auto') = 'true'
         and (tg_op = 'INSERT'
              or new.donnees -> 'audit' is distinct from old.donnees -> 'audit'
              or new.probleme_visible is distinct from old.probleme_visible
              or new.email is distinct from old.email)) then
    new.donnees := jsonb_set(new.donnees, '{audit_client}',
                     public.audit_prerempli(new.donnees, new.probleme_visible, new.email));
  end if;
  return new;
end;
$$;

drop trigger if exists fiches_audit_prerempli on public.fiches;
create trigger fiches_audit_prerempli
  before insert or update on public.fiches
  for each row execute function public.fiches_audit_prerempli();

-- Fiches déjà présentes : pré-réglage, sans toucher à leur date de mise à jour.
alter table public.fiches disable trigger fiches_maj_dates;
update public.fiches
   set donnees = jsonb_set(donnees, '{audit_client}', public.audit_prerempli(donnees, probleme_visible, email))
 where jsonb_typeof(donnees) = 'object'
   and jsonb_typeof(donnees -> 'audit_client') is distinct from 'object';
alter table public.fiches enable trigger fiches_maj_dates;
