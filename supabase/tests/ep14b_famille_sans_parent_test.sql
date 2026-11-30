-- T01-31 (R01-09, DT01-11, C-24) : une famille restée sans Parent est supprimée avec ses données, quelle que soit la cause.
-- À lancer dans l'éditeur SQL de Supabase (rôle postgres) APRÈS la migration ep14b_suppression_depart_copie. Données fictives créées dans la transaction, aucune donnée réelle touchée, rien n'est conservé.
-- Résultat : une ligne d'erreur « RESULT: … » ; chaque valeur doit être celle indiquée après « attendu ».
do $t$
declare res text := ''; u1 uuid := gen_random_uuid(); u2 uuid := gen_random_uuid(); u3 uuid := gen_random_uuid(); fa uuid; fb uuid; fc uuid; ca uuid; cb uuid; dev uuid := gen_random_uuid(); rid uuid;
begin
  insert into auth.users(id, email) values (u1, 'orphelin.p1@example.invalid'), (u2, 'orphelin.p2@example.invalid'), (u3, 'orphelin.p3@example.invalid');
  -- Famille A : un seul Parent (u1) et un Proche (u2), un enfant, une routine, une coche, un appareil ; famille B : Parent u3 (témoin) ; famille C : deux Parents (u1, u3)
  insert into public.families(name, created_by) values ('Famille fictive A', u1) returning id into fa;
  insert into public.families(name, created_by) values ('Famille fictive B', u3) returning id into fb;
  insert into public.families(name, created_by) values ('Famille fictive C', u1) returning id into fc;
  insert into public.family_members(family_id, user_id, role) values (fa, u1, 'parent'), (fa, u2, 'helper'), (fb, u3, 'parent'), (fc, u1, 'parent'), (fc, u3, 'parent');
  insert into public.children(family_id, name) values (fa, 'Enfant A') returning id into ca;
  insert into public.children(family_id, name) values (fb, 'Enfant B') returning id into cb;
  insert into public.routines(family_id, child_id, title, moment, stars, days, kind) values (fa, ca, 'Routine A', 'matin', 1, '{1,2,3,4,5,6,7}', 'regular') returning id into rid;
  perform set_config('sf.via_report', 'on', true);
  insert into public.completions(family_id, child_id, routine_id, day, source) values (fa, ca, rid, current_date, 'parent');
  perform set_config('sf.via_report', 'off', true);
  insert into public.child_devices(id, family_id, label, token_hash) values (dev, fa, 'Appareil fictif', 'hash-fictif');
  insert into public.child_device_children(device_id, child_id, family_id) values (dev, ca, fa);
  insert into public.invites(code, family_id, expires_at, role) values ('ORPH01', fa, now() + interval '1 day', 'parent');
  res := res || ' 0.avant=familles:' || (select count(*) from public.families where id in (fa, fb, fc)) || '/attendu3';
  -- 1. Suppression du compte du seul Parent par le serveur (cascade, hors protection du dernier Parent)
  delete from auth.users where id = u1;
  res := res || ' 1.A_supprimee=' || (not exists (select 1 from public.families where id = fa)) || '/attendu true'
     || ' membres=' || (select count(*) from public.family_members where family_id = fa)
     || ' enfants=' || (select count(*) from public.children where family_id = fa)
     || ' routines=' || (select count(*) from public.routines where family_id = fa)
     || ' coches=' || (select count(*) from public.completions where family_id = fa)
     || ' appareils=' || (select count(*) from public.child_devices where family_id = fa) || '+' || (select count(*) from public.child_device_children where family_id = fa)
     || ' invitations=' || (select count(*) from public.invites where family_id = fa) || '/attendu 0 partout';
  res := res || ' 2.Proche_sans_famille=' || (select count(*) from public.family_members where user_id = u2) || '/attendu0';
  -- 3. Les autres familles restent : B (témoin) et C (u3 reste Parent)
  res := res || ' 3.B=' || (select count(*) from public.families where id = fb) || ' C=' || (select count(*) from public.families where id = fc) || ' enfantB=' || (select count(*) from public.children where family_id = fb) || '/attendu1/1/1';
  -- 4. Le dernier Parent de C supprimé à son tour : C disparaît
  delete from auth.users where id = u3;
  res := res || ' 4.C_et_B=' || (select count(*) from public.families where id in (fb, fc)) || '/attendu0';
  raise exception 'RESULT:%', res;
end $t$;
