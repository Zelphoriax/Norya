-- Durcissement signalé par le contrôle de sécurité de Supabase.
--
-- 1. commission_summary et ca_annuel étaient créées avec les droits de leur
--    propriétaire : elles ignoraient donc les règles RLS des tables lues, et
--    n'importe qui disposant de la clé publique pouvait les interroger.
--    security_invoker les soumet aux droits de celui qui lit.
alter view if exists commission_summary set (security_invoker = true);
alter view if exists ca_annuel          set (security_invoker = true);

-- 2. Le déclencheur de dates a un search_path figé, comme les autres fonctions.
alter function fiches_maj_dates() set search_path = public;

-- 3. Un visiteur non connecté n'a aucune raison d'appeler ces fonctions.
--    Les règles RLS, elles, s'exécutent avec les droits du membre connecté :
--    est_admin() et est_membre_actif() restent donc exécutables par « authenticated ».
revoke execute on function est_membre_actif() from public, anon;
revoke execute on function est_admin()        from public, anon;
revoke execute on function touch_presence()   from public, anon;
-- handle_new_user() ne sert que de déclencheur : personne ne l'appelle à la main.
revoke execute on function handle_new_user()  from public, anon, authenticated;
