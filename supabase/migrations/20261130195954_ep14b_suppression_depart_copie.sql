-- EP-14 (v35b) : départ d'une famille (F02-07), suppression de la famille (F01-10) et du compte (F01-11), famille sans Parent supprimée (R01-09),
-- copie complète des données (F01-07) : ADR-39, ADR-64, ADR-65. Additions et remplacement de protect_completion (même comportement, plus une exception pour delete_account).
-- À APPLIQUER APRÈS le script de l'éditeur SQL supabase/editeur-sql/ep14_retrait_4_contraintes.sql (delete_account remplace les auteurs par un identifiant neuf, que les anciennes clés étrangères refuseraient).
-- Compatible avec l'application en ligne (v34.1) : elle n'appelle aucune de ces fonctions ; le déclencheur family_orphan ne supprime qu'une famille restée sans Parent (aucune aujourd'hui, vérifié le 30/11/2026).

-- 1. Authentification par mot de passe de moins de 5 minutes (date « amr » du jeton) : la nouvelle connexion se fait dans l'application
create or replace function private.recent_password() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from jsonb_array_elements(coalesce(auth.jwt() -> 'amr', '[]'::jsonb)) a
    where a ->> 'method' = 'password' and to_timestamp((a ->> 'timestamp')::bigint) > now() - interval '5 minutes') $$;

-- 2. R01-09 : famille sans Parent supprimée dans la même opération, quelle qu'en soit la cause (suppression d'un compte en base, purge d'EP-02)
create or replace function private.family_orphan() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.child_devices d where d.family_id in (select distinct family_id from deleted_members)
    and not exists (select 1 from public.family_members m where m.family_id = d.family_id and m.role = 'parent');
  delete from public.families f where f.id in (select distinct family_id from deleted_members)
    and not exists (select 1 from public.family_members m where m.family_id = f.id and m.role = 'parent');
  return null;
end $$;
drop trigger if exists family_members_orphan on public.family_members;
create trigger family_members_orphan after delete on public.family_members
  referencing old table as deleted_members for each statement execute function private.family_orphan();

-- 3. ADR-64 : la mise à jour de l'auteur d'une coche est refusée en temps normal ; delete_account la permet, le temps de l'opération
create or replace function private.protect_completion() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    if pg_trigger_depth() = 1 and old.validated_at is not null and old.validated_at < now() - interval '5 minutes' then
      raise exception 'SF:already_validated_break';
    end if;
    return old;
  end if;
  if coalesce(current_setting('sf.author_swap', true), '') = 'on' then return new; end if;
  new.stars := old.stars; new.routine_id := old.routine_id; new.child_id := old.child_id;
  new.family_id := old.family_id; new.day := old.day; new.created_by := old.created_by;
  if old.validated_at is not null and new.validated_at is distinct from old.validated_at then
    raise exception 'SF:already_validated';
  end if;
  if old.validated_at is null and new.validated_at is not null then new.validated_by := auth.uid(); else new.validated_by := old.validated_by; end if;
  return new;
end $$;

-- 4. F02-07 : quitter une famille (refusé au dernier Parent par protect_member : SF:last_parent)
create or replace function public.leave_family(p_family uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'SF:login_required'; end if;
  delete from public.family_members where family_id = p_family and user_id = auth.uid();
  if not found then raise exception 'SF:access_denied'; end if;
end $$;

-- 5. F01-10 : supprimer la famille (Parent, nom saisi, mot de passe de moins de 5 minutes) ; les appareils des enfants partent avec elle (R03-05)
create or replace function public.delete_family(p_family uuid, p_name text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'SF:login_required'; end if;
  if not private.is_parent(p_family) then raise exception 'SF:parent_only'; end if;
  if not private.recent_password() then raise exception 'SF:reauth_needed'; end if;
  if trim(coalesce(p_name, '')) is distinct from (select f.name from public.families f where f.id = p_family) then raise exception 'SF:bad_family_name'; end if;
  delete from public.child_devices where family_id = p_family;
  delete from public.families where id = p_family;
end $$;

-- 6. F01-11 : supprimer mon compte ; refusé tant qu'on est le dernier Parent d'une famille (réponse {ok:false, families:[…]}, rien n'est supprimé, DEC-07)
create or replace function public.delete_account() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); orphans jsonb; fid uuid; nid uuid;
begin
  if uid is null then raise exception 'SF:login_required'; end if;
  if not private.recent_password() then raise exception 'SF:reauth_needed'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'name', f.name) order by f.name), '[]'::jsonb) into orphans
    from public.family_members m join public.families f on f.id = m.family_id
   where m.user_id = uid and m.role = 'parent'
     and not exists (select 1 from public.family_members o where o.family_id = m.family_id and o.role = 'parent' and o.user_id <> uid);
  if jsonb_array_length(orphans) > 0 then return jsonb_build_object('ok', false, 'families', orphans); end if;
  -- ADR-64 : dans chaque famille, les actions du compte passent à un identifiant neuf que plus rien ne relie à la personne
  perform set_config('sf.author_swap', 'on', true);
  for fid in select family_id from (
      select family_id from public.completions where created_by = uid or validated_by = uid
      union select family_id from public.redemptions where created_by = uid
      union select family_id from public.penalty_events where created_by = uid) x loop
    nid := gen_random_uuid();
    update public.completions set created_by = nid where family_id = fid and created_by = uid;
    update public.completions set validated_by = nid where family_id = fid and validated_by = uid;
    update public.redemptions set created_by = nid where family_id = fid and created_by = uid;
    update public.penalty_events set created_by = nid where family_id = fid and created_by = uid;
  end loop;
  perform set_config('sf.author_swap', 'off', true);
  delete from auth.users where id = uid;   -- appartenances, abonnements aux rappels et sessions partent en cascade (protect_member : profondeur > 1)
  return jsonb_build_object('ok', true);
end $$;

-- 7. F01-07, ADR-65 : copie complète d'une famille (Parent seul) ; ni e-mail, ni code, ni jeton, ni adresse d'envoi des rappels
create or replace function public.export_family(p_family uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare j jsonb;
begin
  if auth.uid() is null then raise exception 'SF:login_required'; end if;
  if not private.is_parent(p_family) then raise exception 'SF:parent_only'; end if;
  select jsonb_build_object(
    'exported_at', now(),
    'family', (select to_jsonb(f) - 'created_by' from public.families f where f.id = p_family),
    'members', coalesce((select jsonb_agg(jsonb_build_object('user_id', m.user_id, 'display_name', m.display_name, 'relation', m.relation, 'relation_key', m.relation_key, 'role', m.role, 'created_at', m.created_at) order by m.created_at) from public.family_members m where m.family_id = p_family), '[]'),
    'children', coalesce((select jsonb_agg(to_jsonb(c) - 'stats_cache' - 'stats_day' order by c.position, c.created_at) from public.children c where c.family_id = p_family), '[]'),
    'routines', coalesce((select jsonb_agg(to_jsonb(r) order by r.created_at) from public.routines r where r.family_id = p_family), '[]'),
    'routine_settings', coalesce((select jsonb_agg(to_jsonb(r)) from public.routine_settings r where r.family_id = p_family), '[]'),
    'oneoff_templates', coalesce((select jsonb_agg(to_jsonb(o) order by o.created_at) from public.oneoff_templates o where o.family_id = p_family), '[]'),
    'rewards', coalesce((select jsonb_agg(to_jsonb(w) order by w.created_at) from public.rewards w where w.family_id = p_family), '[]'),
    'completions', coalesce((select jsonb_agg(to_jsonb(c) order by c.day, c.created_at) from public.completions c where c.family_id = p_family), '[]'),
    'redemptions', coalesce((select jsonb_agg(to_jsonb(r) order by r.created_at) from public.redemptions r where r.family_id = p_family), '[]'),
    'penalties', coalesce((select jsonb_agg(to_jsonb(p) order by p.created_at) from public.penalties p where p.family_id = p_family), '[]'),
    'penalty_events', coalesce((select jsonb_agg(to_jsonb(p) order by p.created_at) from public.penalty_events p where p.family_id = p_family), '[]'),
    'child_badges', coalesce((select jsonb_agg(to_jsonb(b)) from public.child_badges b where b.family_id = p_family), '[]'),
    'flowers', coalesce((select jsonb_agg(to_jsonb(f) order by f.period_start) from public.flowers f where f.family_id = p_family), '[]'),
    'pauses', coalesce((select jsonb_agg(to_jsonb(p) order by p.start_day) from public.pauses p where p.family_id = p_family), '[]'),
    'holiday_periods', coalesce((select jsonb_agg(to_jsonb(h) order by h.start_day) from public.holiday_periods h where h.family_id = p_family), '[]'),
    'holiday_overrides', coalesce((select jsonb_agg(to_jsonb(h)) from public.holiday_overrides h where h.family_id = p_family), '[]'),
    'devices', coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'label', d.label, 'created_at', d.created_at, 'last_seen', d.last_seen, 'child_ids', (select coalesce(jsonb_agg(l.child_id), '[]') from public.child_device_children l where l.device_id = d.id)) order by d.created_at) from public.child_devices d where d.family_id = p_family), '[]')
  ) into j;
  return j;
end $$;

-- 8. Droits : comptes connectés seulement (DT00-46 : les droits d'anon par défaut sont retirés)
revoke all on function public.leave_family(uuid), public.delete_family(uuid, text), public.delete_account(), public.export_family(uuid) from public, anon;
grant execute on function public.leave_family(uuid), public.delete_family(uuid, text), public.delete_account(), public.export_family(uuid) to authenticated;
revoke all on function private.recent_password(), private.family_orphan() from public, anon, authenticated;
