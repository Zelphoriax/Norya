-- Durcissement et performances (conseiller Supabase, 7 décembre 2026).

-- 1. Fonctions sans search_path fixe : un schéma piégé ne peut plus s'intercaler.
do $$ declare r record; begin for r in select oid::regprocedure sig from pg_proc where proname='est_jour_appel' and pronamespace='public'::regnamespace loop execute format('alter function %s set search_path = public', r.sig); end loop; end $$;
do $$ declare r record; begin for r in select oid::regprocedure sig from pg_proc where proname='fiche_jour_appel' and pronamespace='public'::regnamespace loop execute format('alter function %s set search_path = public', r.sig); end loop; end $$;
do $$ declare r record; begin for r in select oid::regprocedure sig from pg_proc where proname='horaires_defaut' and pronamespace='public'::regnamespace loop execute format('alter function %s set search_path = public', r.sig); end loop; end $$;
do $$ declare r record; begin for r in select oid::regprocedure sig from pg_proc where proname='jour_appel' and pronamespace='public'::regnamespace loop execute format('alter function %s set search_path = public', r.sig); end loop; end $$;
do $$ declare r record; begin for r in select oid::regprocedure sig from pg_proc where proname='paques' and pronamespace='public'::regnamespace loop execute format('alter function %s set search_path = public', r.sig); end loop; end $$;

-- 2. Mêmes règles, mais auth.uid(), est_admin() et est_membre_actif() sont
--    évalués une fois par requête au lieu d'une fois par ligne.
--    (transfers_lecture et payments_lecture : le test « role = 'admin' » en
--    sous-requête devient est_admin(), identique et plus rapide.)
alter policy activities_creation on public.activities with check (((select public.est_membre_actif()) AND (user_id = (select auth.uid()))));
alter policy sessions_creation on public.activity_sessions with check (((select public.est_membre_actif()) AND (user_id = (select auth.uid()))));
alter policy sessions_lecture on public.activity_sessions using (((user_id = (select auth.uid())) OR (select public.est_admin())));
alter policy sessions_maj on public.activity_sessions using ((user_id = (select auth.uid()))) with check ((user_id = (select auth.uid())));
alter policy transfers_lecture on public.commission_transfers using (((commercial_id = (select auth.uid())) OR (select public.est_admin())));
alter policy contrats_lecture on public.contrats_commerciaux using (((profile_id = (select auth.uid())) OR (select public.est_admin())));
alter policy contrats_signature on public.contrats_commerciaux with check (((select public.est_membre_actif()) AND (profile_id = (select auth.uid()))));
alter policy fiche_events_creation on public.fiche_events with check (((select public.est_membre_actif()) AND (user_id = (select auth.uid())) AND ((select public.est_admin()) OR (NOT fiche_en_livraison(fiche_id)))));
alter policy reactions_ecriture on public.message_reactions with check (((select public.est_membre_actif()) AND (user_id = (select auth.uid()))));
alter policy reactions_retrait on public.message_reactions using ((user_id = (select auth.uid())));
alter policy messages_envoi on public.messages with check (((select public.est_membre_actif()) AND (user_id = (select auth.uid()))));
alter policy messages_suppression on public.messages using (((user_id = (select auth.uid())) OR (select public.est_admin())));
alter policy payments_lecture on public.payments using (((commercial_id = (select auth.uid())) OR (select public.est_admin())));
alter policy profiles_lecture on public.profiles using (((id = (select auth.uid())) OR (select public.est_membre_actif())));
alter policy profiles_maj on public.profiles using (((id = (select auth.uid())) OR (select public.est_admin()))) with check (((id = (select auth.uid())) OR (select public.est_admin())));
alter policy prospects_maj on public.prospects using (((select public.est_admin()) OR ((select public.est_membre_actif()) AND (assigned_to = (select auth.uid()))))) with check (((select public.est_admin()) OR ((select public.est_membre_actif()) AND (assigned_to = (select auth.uid())))));
alter policy rib_creation on public.rib_commerciaux with check (((select public.est_membre_actif()) AND (profile_id = (select auth.uid()))));
alter policy rib_lecture on public.rib_commerciaux using (((profile_id = (select auth.uid())) OR (select public.est_admin())));
alter policy rib_maj on public.rib_commerciaux using ((profile_id = (select auth.uid()))) with check (((select public.est_membre_actif()) AND (profile_id = (select auth.uid()))));
alter policy rib_suppression on public.rib_commerciaux using (((profile_id = (select auth.uid())) OR (select public.est_admin())));

-- 3. goals et dispos_closers : la politique d'écriture « FOR ALL » doublait
--    la lecture. On la découpe en ajout / modification / suppression.
drop policy goals_ecriture on public.goals;
create policy goals_ajout on public.goals for insert with check (((select public.est_admin()) OR ((select public.est_membre_actif()) AND (created_by = (select auth.uid())))));
create policy goals_maj on public.goals for update using (((select public.est_admin()) OR ((select public.est_membre_actif()) AND (created_by = (select auth.uid()))))) with check (((select public.est_admin()) OR ((select public.est_membre_actif()) AND (created_by = (select auth.uid())))));
create policy goals_suppression on public.goals for delete using (((select public.est_admin()) OR ((select public.est_membre_actif()) AND (created_by = (select auth.uid())))));
drop policy dispos_ecriture on public.dispos_closers;
create policy dispos_ajout on public.dispos_closers for insert with check (((select public.est_admin()) OR ((select public.est_membre_actif()) AND (closer_id = (select auth.uid())))));
create policy dispos_maj on public.dispos_closers for update using (((select public.est_admin()) OR ((select public.est_membre_actif()) AND (closer_id = (select auth.uid()))))) with check (((select public.est_admin()) OR ((select public.est_membre_actif()) AND (closer_id = (select auth.uid())))));
create policy dispos_suppression on public.dispos_closers for delete using (((select public.est_admin()) OR ((select public.est_membre_actif()) AND (closer_id = (select auth.uid())))));
