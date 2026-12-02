-- Verrou de la livraison : les étapes onboarding, livraison (Exécution),
-- resultat (Validation) et retention (Case study) appartiennent à
-- l'administrateur. Un commercial :
--   - ne lit plus ces fiches dans la table (objectif, prestataires, coût,
--     notes restent invisibles) ;
--   - ne peut ni les modifier, ni y faire entrer une fiche ;
--   - ne lit plus les événements de livraison, ni les notes de ces fiches.
-- Pour que ses chiffres restent justes (clients au palier 5, entonnoir
-- jusqu'au paiement), fiches_livrees_masquees() lui rend une version
-- réduite de ses fiches en livraison, présentée à l'étape Paiement.
--
-- Rejouable : `create or replace` et `drop ... if exists` partout.

create or replace function etape_livraison(etape text)
returns boolean
language sql
immutable
as $$
  select coalesce(etape, '') in ('onboarding', 'livraison', 'resultat', 'retention');
$$;

-- Lecture de l'étape sans passer par les politiques de fiches (sans quoi la
-- politique des événements dépendrait de ce que le commercial voit déjà).
create or replace function fiche_en_livraison(fid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from fiches where id = fid and etape_livraison(etape));
$$;

-- ---------- fiches ----------
drop policy if exists fiches_lecture on fiches;
create policy fiches_lecture on fiches for select
  using (est_membre_actif() and (est_admin() or not etape_livraison(etape)));

drop policy if exists fiches_creation on fiches;
create policy fiches_creation on fiches for insert
  with check (est_membre_actif() and (est_admin() or not etape_livraison(etape)));

drop policy if exists fiches_maj on fiches;
create policy fiches_maj on fiches for update
  using (est_membre_actif() and (est_admin() or not etape_livraison(etape)))
  with check (est_membre_actif() and (est_admin() or not etape_livraison(etape)));

-- ---------- fiche_events ----------
-- Un commercial garde les passages d'étape qui ne touchent pas la livraison
-- (dont l'arrivée au paiement, qui compte ses clients), mais rien d'autre
-- sur une fiche en livraison.
drop policy if exists fiche_events_lecture on fiche_events;
create policy fiche_events_lecture on fiche_events for select
  using (
    est_membre_actif() and (
      est_admin()
      or (
        not etape_livraison(vers_etape) and not etape_livraison(de_etape)
        and (type = 'etape' or not fiche_en_livraison(fiche_id))
      )
    )
  );

drop policy if exists fiche_events_creation on fiche_events;
create policy fiche_events_creation on fiche_events for insert
  with check (
    est_membre_actif() and user_id = auth.uid()
    and (est_admin() or not fiche_en_livraison(fiche_id))
  );

-- ---------- Version réduite pour les commerciaux ----------
-- Rien pour l'administrateur (il lit la table). Pour un membre actif : les
-- fiches en livraison, comme il voyait déjà toutes les fiches de l'équipe,
-- mais ramenées à l'étape Paiement et sans aucune donnée de livraison.
create or replace function fiches_livrees_masquees()
returns table (
  id uuid, entreprise text, metier text, ville text, responsable_id uuid,
  statut text, etape text, etape_depuis timestamptz, created_at timestamptz,
  updated_at timestamptz, donnees jsonb
)
language sql
stable
security definer
set search_path = public
as $$
  select f.id, f.entreprise, f.metier, f.ville, f.responsable_id,
         f.statut, 'paiement'::text, f.etape_depuis, f.created_at, f.updated_at,
         jsonb_build_object('masquee', true)
  from fiches f
  where etape_livraison(f.etape)
    and est_membre_actif()
    and not est_admin();
$$;

revoke all on function fiches_livrees_masquees() from public, anon;
grant execute on function fiches_livrees_masquees() to authenticated;
