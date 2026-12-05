-- EP-16 (v36) : test de 20261204105812_ep16_offre_appareils.sql dans une transaction annulée (begin ... rollback). Une erreur « Tn ... » = échec ; « TESTS OK » = réussite. Ne rien valider : tout est annulé.
begin;
-- EP-16 (v36) : migration d'ajout, sans drop ni delete (ADR-70, ADR-71 temps 1).
-- 1. Offre par défaut : toute famille créée est Gratuite (R12-02, DEC-01, DEC-02). Les familles existantes gardent leur offre.
--    Seul chemin de création : public.create_family (sans paramètre d'offre, sans politique d'insertion sur families).
alter table public.families alter column plan set default 'free';
-- 2. child_pair et child_pair_here n'écrivent plus child_devices.child_id (les enfants sont dans child_device_children).
--    Mêmes signatures : create or replace garde le propriétaire et les droits (child_pair : anon ; child_pair_here : connectés).
--    La réponse JSON garde sa clé « child_id » (lue par l'application), qui n'est pas la colonne.
create or replace function public.child_pair(p_code text, p_label text default null)
returns json language plpgsql security definer set search_path to '' as $function$
declare rec record; tok text; ck text := private.client_key(); did uuid; first_child uuid;
begin
  perform private.code_guard('pair', ck);
  select * into rec from public.child_device_codes where code = upper(trim(p_code)) and expires_at > now();
  if not found then
    perform private.code_fail('pair', ck);
    return json_build_object('error', 'bad_code');
  end if;
  tok := encode(extensions.gen_random_bytes(32), 'hex');
  insert into public.child_devices(family_id, token_hash, label)
  values (rec.family_id, encode(extensions.digest(tok, 'sha256'), 'hex'), nullif(left(trim(p_label), 60), '')) returning id into did;
  insert into public.child_device_children(device_id, child_id, family_id)
  select did, c.id, c.family_id from public.children c
  where c.family_id = rec.family_id and c.id = any(coalesce(rec.child_ids, array[rec.child_id]));
  delete from public.child_devices where id = did and not exists (select 1 from public.child_device_children where device_id = did);
  delete from public.child_device_codes where code = rec.code;
  select l.child_id into first_child from public.child_device_children l where l.device_id = did order by l.child_id limit 1;
  if first_child is null then return json_build_object('error', 'bad_code'); end if;
  return json_build_object('token', tok, 'child_id', coalesce(rec.child_id, first_child),
    'child_ids', (select json_agg(l.child_id) from public.child_device_children l where l.device_id = did));
end $function$;

create or replace function public.child_pair_here(p_child uuid, p_label text, p_children uuid[], p_token text, p_endpoint text)
returns json language plpgsql security definer set search_path to '' as $function$
declare fid uuid; tok text; did uuid; ids uuid[]; ep text := nullif(left(btrim(coalesce(p_endpoint, '')), 1000), '');
begin
  select c.family_id into fid from public.children c where c.id = p_child;
  if fid is null or not private.is_parent(fid) then raise exception 'SF:device_parent_only'; end if;
  ids := coalesce((select array_agg(distinct x.id) from public.children x
                   where x.family_id = fid and x.id = any(coalesce(p_children, array[]::uuid[]) || p_child)), array[p_child]);
  if p_token is not null then
    select d.id into did from public.child_devices d
    where d.token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex') and d.family_id = fid and d.mode_here;
  end if;
  if did is not null then
    tok := p_token;
    insert into public.child_device_children(device_id, child_id, family_id)
    select did, x, fid from unnest(ids) x on conflict do nothing;
    delete from public.child_device_children where device_id = did and child_id <> all(ids);
    update public.child_devices set here_endpoint = coalesce(ep, here_endpoint), last_seen = now() where id = did;
  else
    tok := encode(extensions.gen_random_bytes(32), 'hex');
    insert into public.child_devices(family_id, token_hash, label, mode_here, here_endpoint)
    values (fid, encode(extensions.digest(tok, 'sha256'), 'hex'), nullif(left(trim(p_label), 60), ''), true, ep) returning id into did;
  end if;
  insert into public.child_device_children(device_id, child_id, family_id)
  select did, x, fid from unnest(ids) x on conflict do nothing;
  return json_build_object('token', tok, 'child_id', p_child, 'child_ids', to_json(ids));
end $function$;

-- 3. Clé étrangère : les appareils d'une famille supprimée partent avec elle (R03-05) ; 0 ligne orpheline le 03/12/2026.
alter table public.child_devices
  add constraint child_devices_family_id_fkey foreign key (family_id) references public.families(id) on delete cascade;
do $t$
declare fid uuid; cid uuid; r json; n int; def text; pl text;
begin
  -- 1. défaut et clé
  if (select column_default from information_schema.columns where table_schema='public' and table_name='families' and column_name='plan') not like '%free%' then raise exception 'T1 défaut'; end if;
  if not exists (select 1 from pg_constraint where conname='child_devices_family_id_fkey' and confdeltype='c') then raise exception 'T1 clé'; end if;
  -- 2. familles existantes inchangées (le défaut ne touche que les nouvelles lignes)
  select count(*) into n from public.families where plan='founder'; raise notice 'founder=%', n;
  -- 3. création directe : plan par défaut
  insert into public.families default values returning id, plan into fid, pl;
  if pl <> 'free' then raise exception 'T3 plan %', pl; end if;
  -- 4. child_pair sans child_id
  insert into public.children(family_id, name) values (fid, 'Test') returning id into cid;
  insert into public.child_device_codes(code, child_id, family_id, expires_at) values ('ZZZZZZ', cid, fid, now() + interval '1 hour');
  r := public.child_pair('zzzzzz', 'Tel');
  if r->>'token' is null then raise exception 'T4 child_pair %', r; end if;
  select count(*) into n from public.child_devices d where d.family_id = fid and d.child_id is null; if n <> 1 then raise exception 'T4 child_id écrit'; end if;
  select count(*) into n from public.child_device_children where family_id = fid; if n <> 1 then raise exception 'T4 liens'; end if;
  -- 5. clé en cascade
  delete from public.families where id = fid;
  select count(*) into n from public.child_devices where family_id = fid; if n <> 0 then raise exception 'T5 cascade'; end if;
  -- 6. droits et propriétaires inchangés
  if not has_function_privilege('anon', 'public.child_pair(text,text)', 'execute') then raise exception 'T6 anon child_pair'; end if;
  if has_function_privilege('anon', 'public.child_pair_here(uuid,text,uuid[],text,text)', 'execute') then raise exception 'T6 anon pair_here'; end if;
  if (select count(*) from pg_proc where proname in ('child_pair','child_pair_here') and pg_get_userbyid(proowner)='postgres') <> 2 then raise exception 'T6 propriétaire'; end if;
  select pg_get_functiondef('public.child_pair_here(uuid,text,uuid[],text,text)'::regprocedure) into def;
  if def ~ 'child_devices\(child_id' then raise exception 'T6 pair_here écrit child_id'; end if;
  raise notice 'TOUS LES TESTS OK';
end $t$;
rollback;
select 'TESTS OK' as r, (select column_default from information_schema.columns where table_schema='public' and table_name='families' and column_name='plan') as plan_defaut_apres_rollback, (select count(*) from pg_constraint where conname='child_devices_family_id_fkey') as cle_apres_rollback;
