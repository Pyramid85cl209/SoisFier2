-- APPLIQUÉ le 29/11/2026 (accord du pilote) : déclencheur enregistré comme migration 20261129082322 (supabase/migrations/20261129082322_ep15_prix_orphelins_declencheur.sql) ; nettoyage des 21 prix (11 récompenses) joué à part ; contrôle : 0 orphelin. Script conservé pour mémoire, ne plus lancer.
-- EP-15 (DT06-07) : à lancer par la personne qui pilote dans l'éditeur SQL de Supabase (contient une suppression de clés) ; réexécutable sans effet la seconde fois.
-- 1) Déclencheur : quand un enfant est supprimé, sa clé est retirée de rewards.costs de sa famille.
-- 2) Nettoyage : retire les clés d'enfants supprimés (21 au 29/11/2026) de rewards.costs.
-- Compatible avec l'application en ligne : l'application ne lit que les clés des enfants existants ; reward_price_cap ne contrôle que les montants (vérifié).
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

drop trigger if exists children_costs_clean on public.children;
create trigger children_costs_clean after delete on public.children
  for each row execute function private.children_costs_clean();

-- Nettoyage des 21 prix orphelins
update public.rewards r
set costs = (select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb)
             from jsonb_each(r.costs) e
             where exists (select 1 from public.children c where c.id::text = e.key))
where exists (select 1 from jsonb_object_keys(coalesce(r.costs, '{}'::jsonb)) k
              where not exists (select 1 from public.children c where c.id::text = k));
