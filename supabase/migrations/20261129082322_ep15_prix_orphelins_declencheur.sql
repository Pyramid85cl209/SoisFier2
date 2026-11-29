-- EP-15 (DT06-07) : quand un enfant est supprimé, sa clé est retirée de rewards.costs de sa famille (déclencheur children_costs_clean).
-- Appliquée à la base le 29/11/2026 (version 20261129082322, ep15_prix_orphelins_declencheur) ; le nettoyage des 21 prix orphelins (11 récompenses) a été joué à part (supabase/editeur-sql/ep15_prix_orphelins.sql).
-- Compatible avec l'application en ligne : l'application ne lit que les clés des enfants existants ; reward_price_cap ne contrôle que les montants.
create or replace function private.children_costs_clean()
 returns trigger
 language plpgsql
 security definer
 set search_path to ''
as $function$
begin
  update public.rewards set costs = costs - old.id::text
  where family_id = old.family_id and costs ? old.id::text;
  return old;
end $function$;
alter function private.children_costs_clean() owner to postgres;
revoke all on function private.children_costs_clean() from public, anon, authenticated;

create trigger children_costs_clean after delete on public.children
  for each row execute function private.children_costs_clean();
