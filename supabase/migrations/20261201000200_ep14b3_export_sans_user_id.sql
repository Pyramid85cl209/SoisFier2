-- EP-14 v35b3 (C3, R01-05, F01-07, DEC-21) : la copie de la famille ne contient plus aucun identifiant de compte : ni user_id des membres, ni created_by / validated_by des lignes (familles, routines, validations, échanges, pénalités, périodes de vacances).
-- Remplacement de la fonction (create or replace, sans drop) : droits d'exécution inchangés ; le reste de la copie est identique.
create or replace function public.export_family(p_family uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare j jsonb;
begin
  if auth.uid() is null then raise exception 'SF:login_required'; end if;
  if not private.is_parent(p_family) then raise exception 'SF:parent_only'; end if;
  select jsonb_build_object(
    'exported_at', now(),
    'family', (select to_jsonb(f) - 'created_by' from public.families f where f.id = p_family),
    'members', coalesce((select jsonb_agg(jsonb_build_object('display_name', m.display_name, 'relation', m.relation, 'relation_key', m.relation_key, 'role', m.role, 'created_at', m.created_at) order by m.created_at) from public.family_members m where m.family_id = p_family), '[]'),
    'children', coalesce((select jsonb_agg(to_jsonb(c) - 'stats_cache' - 'stats_day' order by c.position, c.created_at) from public.children c where c.family_id = p_family), '[]'),
    'routines', coalesce((select jsonb_agg(to_jsonb(r) - 'created_by' order by r.created_at) from public.routines r where r.family_id = p_family), '[]'),
    'routine_settings', coalesce((select jsonb_agg(to_jsonb(r)) from public.routine_settings r where r.family_id = p_family), '[]'),
    'oneoff_templates', coalesce((select jsonb_agg(to_jsonb(o) order by o.created_at) from public.oneoff_templates o where o.family_id = p_family), '[]'),
    'rewards', coalesce((select jsonb_agg(to_jsonb(w) order by w.created_at) from public.rewards w where w.family_id = p_family), '[]'),
    'completions', coalesce((select jsonb_agg(to_jsonb(c) - 'created_by' - 'validated_by' order by c.day, c.created_at) from public.completions c where c.family_id = p_family), '[]'),
    'redemptions', coalesce((select jsonb_agg(to_jsonb(r) - 'created_by' order by r.created_at) from public.redemptions r where r.family_id = p_family), '[]'),
    'penalties', coalesce((select jsonb_agg(to_jsonb(p) order by p.created_at) from public.penalties p where p.family_id = p_family), '[]'),
    'penalty_events', coalesce((select jsonb_agg(to_jsonb(p) - 'created_by' order by p.created_at) from public.penalty_events p where p.family_id = p_family), '[]'),
    'child_badges', coalesce((select jsonb_agg(to_jsonb(b)) from public.child_badges b where b.family_id = p_family), '[]'),
    'flowers', coalesce((select jsonb_agg(to_jsonb(f) order by f.period_start) from public.flowers f where f.family_id = p_family), '[]'),
    'pauses', coalesce((select jsonb_agg(to_jsonb(p) order by p.start_day) from public.pauses p where p.family_id = p_family), '[]'),
    'holiday_periods', coalesce((select jsonb_agg(to_jsonb(h) - 'created_by' order by h.start_day) from public.holiday_periods h where h.family_id = p_family), '[]'),
    'holiday_overrides', coalesce((select jsonb_agg(to_jsonb(h)) from public.holiday_overrides h where h.family_id = p_family), '[]'),
    'devices', coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'label', d.label, 'created_at', d.created_at, 'last_seen', d.last_seen, 'child_ids', (select coalesce(jsonb_agg(l.child_id), '[]') from public.child_device_children l where l.device_id = d.id)) order by d.created_at) from public.child_devices d where d.family_id = p_family), '[]')
  ) into j;
  return j;
end $function$;
