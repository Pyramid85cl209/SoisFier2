-- EP-14 v35b3 (ADR-69, F02-03 CA11) : lire le droit, le lien et le nom de la famille d'une invitation sans la consommer.
-- Même compteur d'essais que join_family (private.code_guard / code_fail, type 'invite', clé = compte) : un code faux compte une fois, un code juste ne compte jamais.
-- Réservée aux comptes connectés ; additive (aucune fonction existante modifiée) : sans effet pour une version de l'application qui ne l'appelle pas.
create or replace function public.peek_invite(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare inv record; uid uuid := auth.uid(); fam text;
begin
  if uid is null then raise exception 'SF:login_required'; end if;
  perform private.code_guard('invite', uid::text);
  select * into inv from public.invites where code = upper(trim(p_code)) and used_at is null and expires_at > now();
  if not found then
    perform private.code_fail('invite', uid::text);
    return null;                                    -- code faux : l'échec doit rester enregistré (pas d'erreur levée), comme join_family
  end if;
  if exists (select 1 from public.family_members m where m.family_id = inv.family_id and m.user_id = uid) then
    raise exception 'SF:already_member';            -- CA6 : rien n'est compté
  end if;
  select f.name into fam from public.families f where f.id = inv.family_id;
  return jsonb_build_object('role', inv.role, 'relation', inv.relation, 'relation_key', inv.relation_key, 'family_name', fam);
end $function$;

revoke all on function public.peek_invite(text) from public, anon;
grant execute on function public.peek_invite(text) to authenticated;
