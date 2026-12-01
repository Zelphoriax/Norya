-- Pipeline CRM Norya : fiches et journal d'événements.
--
-- Une fiche = une entreprise suivie du premier repérage jusqu'à la rétention.
-- Les champs communs sont de vraies colonnes ; les champs propres à chaque
-- étape vivent dans `donnees` (jsonb), clés = noms de champs de la spécification.
-- Les règles de passage d'étape sont appliquées par l'interface ; la base
-- garantit seulement ce qui ne doit jamais être contourné (étape valide,
-- motif de perte obligatoire).
--
-- Rejouable : `if not exists` / `drop ... if exists` partout.

-- Membre connecté ET actif : un compte désactivé ne lit plus rien.
create or replace function est_membre_actif()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from profiles where id = auth.uid() and is_active
  );
$$;

create table if not exists fiches (
  id                   uuid primary key default gen_random_uuid(),
  entreprise           text not null,
  metier               text,
  ville                text,
  contact_nom          text,
  telephone            text,
  email                text,
  source               text,
  probleme_visible     text,
  etape                text not null default 'prospect',
  etape_depuis         timestamptz not null default now(),
  prochaine_action     text,
  prochaine_action_date date,
  statut               text not null default 'actif',
  motif_perte          text,
  responsable_id       uuid references profiles(id) on delete set null,
  donnees              jsonb not null default '{}'::jsonb,
  created_by           uuid references profiles(id) on delete set null default auth.uid(),
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);

alter table fiches drop constraint if exists fiches_etape_valide;
alter table fiches add constraint fiches_etape_valide check (etape in (
  'prospect','contact','call','proposition','paiement',
  'onboarding','livraison','resultat','retention'
));

alter table fiches drop constraint if exists fiches_statut_valide;
alter table fiches add constraint fiches_statut_valide
  check (statut in ('actif','perdu','en_pause'));

alter table fiches drop constraint if exists fiches_source_valide;
alter table fiches add constraint fiches_source_valide
  check (source is null or source in ('linkedin','email','appel','reseaux'));

-- Un statut « perdu » exige un motif : jamais contournable, même par l'API.
alter table fiches drop constraint if exists fiches_motif_perte_requis;
alter table fiches add constraint fiches_motif_perte_requis
  check (statut <> 'perdu' or nullif(btrim(coalesce(motif_perte, '')), '') is not null);

create index if not exists fiches_etape_idx       on fiches(etape);
create index if not exists fiches_statut_idx      on fiches(statut);
create index if not exists fiches_responsable_idx on fiches(responsable_id);
create index if not exists fiches_created_idx     on fiches(created_at desc);

-- updated_at suit chaque modification ; etape_depuis repart à zéro quand la
-- fiche change d'étape (c'est lui qui déclenche l'alerte « immobile > 5 jours »).
create or replace function fiches_maj_dates()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  if tg_op = 'UPDATE' and new.etape is distinct from old.etape then
    new.etape_depuis := now();
  end if;
  return new;
end;
$$;

drop trigger if exists fiches_maj_dates on fiches;
create trigger fiches_maj_dates
  before insert or update on fiches
  for each row execute function fiches_maj_dates();

-- Journal : sert aux taux de passage et aux « nouveaux contacts qualifiés ».
-- type : creation | etape | statut | note
create table if not exists fiche_events (
  id         uuid primary key default gen_random_uuid(),
  fiche_id   uuid not null references fiches(id) on delete cascade,
  user_id    uuid references profiles(id) on delete set null default auth.uid(),
  type       text not null,
  de_etape   text,
  vers_etape text,
  note       text,
  created_at timestamptz not null default now()
);

create index if not exists fiche_events_fiche_idx   on fiche_events(fiche_id);
create index if not exists fiche_events_created_idx on fiche_events(created_at desc);

alter table fiches       enable row level security;
alter table fiche_events enable row level security;

-- Tout le monde voit et modifie toutes les fiches ; chacune porte un
-- responsable optionnel. Seul un administrateur supprime.
drop policy if exists fiches_lecture on fiches;
create policy fiches_lecture on fiches for select
  using (est_membre_actif());

drop policy if exists fiches_creation on fiches;
create policy fiches_creation on fiches for insert
  with check (est_membre_actif());

drop policy if exists fiches_maj on fiches;
create policy fiches_maj on fiches for update
  using (est_membre_actif())
  with check (est_membre_actif());

drop policy if exists fiches_suppression on fiches;
create policy fiches_suppression on fiches for delete
  using (est_admin());

drop policy if exists fiche_events_lecture on fiche_events;
create policy fiche_events_lecture on fiche_events for select
  using (est_membre_actif());

drop policy if exists fiche_events_creation on fiche_events;
create policy fiche_events_creation on fiche_events for insert
  with check (est_membre_actif() and user_id = auth.uid());
