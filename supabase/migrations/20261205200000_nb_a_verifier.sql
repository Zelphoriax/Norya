-- Les commerciaux ne lisent pas les fiches « À vérifier », mais voient combien sont en cours.
create or replace function public.nb_a_verifier()
returns integer language sql stable security definer set search_path = public as $$
  select case when est_membre_actif()
    then (select count(*)::int from fiches where etape = 'a_verifier' and statut = 'actif')
    else 0 end;
$$;
revoke execute on function public.nb_a_verifier() from public, anon;
grant execute on function public.nb_a_verifier() to authenticated;
