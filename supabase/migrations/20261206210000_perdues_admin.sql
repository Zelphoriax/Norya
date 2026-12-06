-- Les fiches perdues ne se lisent que côté administrateur. Un commercial
-- peut encore marquer une fiche perdue (mise à jour), mais ne la relit plus.
drop policy if exists fiches_lecture on fiches;
create policy fiches_lecture on fiches for select
  using (est_membre_actif() and (est_admin() or (not etape_livraison(etape) and etape <> 'a_verifier' and statut <> 'perdu')));

-- Marquer perdue : la base refuse qu'un commercial écrive une fiche qu'il ne
-- pourra plus relire. Cette fonction le fait pour lui, sur une fiche qu'il voit.
create or replace function public.marquer_perdue(p_fiche uuid, p_motif text)
returns void language plpgsql security definer set search_path = public as $$
declare f fiches%rowtype; v_motif text := coalesce(nullif(left(btrim(coalesce(p_motif, '')), 200), ''), 'Non précisé');
begin
  if not est_membre_actif() then raise exception 'Accès refusé.'; end if;
  select * into f from fiches where id = p_fiche for update;
  if not found then raise exception 'Prospect introuvable.'; end if;
  if not est_admin() and (etape_livraison(f.etape) or f.etape = 'a_verifier' or f.statut = 'perdu') then
    raise exception 'Accès refusé.';
  end if;
  update fiches set statut = 'perdu', motif_perte = v_motif where id = p_fiche;
  insert into fiche_events (fiche_id, user_id, type, note) values (p_fiche, auth.uid(), 'statut', 'Perdue : ' || v_motif);
end;
$$;
revoke execute on function public.marquer_perdue(uuid, text) from public, anon;
grant execute on function public.marquer_perdue(uuid, text) to authenticated;
