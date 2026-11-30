-- EP-14 (v35b, DT01-05, R01-08, ADR-35) : crochet « Custom Access Token » : une session d'adulte dure 30 jours au plus et prend fin après 14 jours sans usage.
-- Additions seulement. NE FAIT RIEN TANT QUE LE CROCHET N'EST PAS ACTIVÉ à la main (tableau de bord Supabase : Authentication › Hooks › Custom Access Token › fonction public.session_guard).
-- Compatible avec l'application en ligne (v34.1) : une fois activé, un adulte dont la session est trop vieille voit une erreur de connexion à son prochain renouvellement (la v34.1 le ramène à l'écran de connexion sans message) ; activer de préférence après la mise en ligne de la v35b.
create or replace function public.session_guard(event jsonb)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare sid uuid; s record;
begin
  begin sid := (event -> 'claims' ->> 'session_id')::uuid; exception when others then sid := null; end;
  select created_at, updated_at, refreshed_at into s from auth.sessions where id = sid;
  if found and (s.created_at < now() - interval '30 days' or coalesce(s.refreshed_at::timestamptz, s.updated_at, s.created_at) < now() - interval '14 days') then
    return jsonb_build_object('error', jsonb_build_object('http_code', 401, 'message', 'SF:session_expired'));
  end if;
  return event;
end $$;
revoke all on function public.session_guard(jsonb) from public, anon, authenticated;
grant execute on function public.session_guard(jsonb) to supabase_auth_admin;
