-- EP-14 v35b : départ (F02-07), suppression de la famille (F01-10), copie (F01-07), crochet de session (R01-08, T01-23/T01-24 côté serveur).
-- À lancer dans l'éditeur SQL de Supabase (rôle postgres) APRÈS les migrations ep14b. Données fictives créées dans la transaction, annulée à la fin.
-- Résultat : une ligne d'erreur « RESULT: … » ; chaque valeur doit être celle indiquée après « attendu ».
do $t$
declare res text := ''; p1 uuid := gen_random_uuid(); p2 uuid := gen_random_uuid(); h1 uuid := gen_random_uuid(); o1 uuid := gen_random_uuid(); f uuid; g uuid; c uuid; cg uuid; r uuid; dev uuid := gen_random_uuid();
  cl text; j jsonb; s1 uuid := gen_random_uuid(); s2 uuid := gen_random_uuid(); s3 uuid := gen_random_uuid(); ev jsonb;
begin
  insert into auth.users(id, email) values (p1, 'dep.p1@example.invalid'), (p2, 'dep.p2@example.invalid'), (h1, 'dep.h1@example.invalid'), (o1, 'dep.o1@example.invalid');
  insert into public.families(name, created_by) values ('Famille fictive F', p1) returning id into f;
  insert into public.families(name, created_by) values ('Famille témoin G', o1) returning id into g;
  insert into public.family_members(family_id, user_id, role, display_name) values (f, p1, 'parent', 'Prénom Un'), (f, p2, 'parent', 'Prénom Deux'), (f, h1, 'helper', 'Prénom Proche'), (g, o1, 'parent', 'Prénom Témoin');
  insert into public.children(family_id, name) values (f, 'Enfant F') returning id into c;
  insert into public.children(family_id, name) values (g, 'Enfant G') returning id into cg;
  insert into public.routines(family_id, child_id, title, moment, stars, days, kind) values (f, c, 'Routine F', 'matin', 1, '{1,2,3,4,5,6,7}', 'regular') returning id into r;
  insert into public.child_devices(id, family_id, label, token_hash, here_endpoint) values (dev, f, 'Téléphone fictif', 'SECRET-HASH', 'https://secret.invalid/endpoint');
  insert into public.child_device_children(device_id, child_id, family_id) values (dev, c, f);
  insert into private.child_codes(child_id, family_id, verifier) values (c, f, '{"secret":"VERIFIER"}');
  insert into public.invites(code, family_id, expires_at, role) values ('EXPOR1', f, now() + interval '1 day', 'parent');
  insert into public.push_subscriptions(family_id, user_id, endpoint, p256dh, auth, reminder_times) values (f, h1, 'https://secret.invalid/push', 'SECRET-P256', 'SECRET-AUTH', '{07:30}');
  cl := json_build_object('sub', p1, 'role', 'authenticated', 'amr', json_build_array(json_build_object('method', 'password', 'timestamp', extract(epoch from now())::bigint)))::text;
  -- 1. Copie : Parent seul, contenu, aucun secret ni e-mail, une seule famille
  perform set_config('request.jwt.claims', cl, true); set local role authenticated;
  j := public.export_family(f); reset role;
  res := res || ' 1a.parent=' || (jsonb_array_length(j -> 'members') = 3 and jsonb_array_length(j -> 'children') = 1 and jsonb_array_length(j -> 'routines') = 1 and jsonb_array_length(j -> 'devices') = 1) || '/attendu true';
  res := res || ' 1b.aucun_secret=' || (j::text !~ 'SECRET|VERIFIER|token_hash|here_endpoint|example.invalid|p256dh|verifier') || '/attendu true';
  res := res || ' 1c.autre_famille_absente=' || (j::text !~ 'Enfant G|témoin') || '/attendu true';
  perform set_config('request.jwt.claims', json_build_object('sub', h1, 'role', 'authenticated')::text, true); set local role authenticated;
  begin perform public.export_family(f); res := res || ' 1d.proche=ok(MAUVAIS)'; exception when others then res := res || ' 1d.proche=' || sqlerrm || '/attendu SF:parent_only'; end;
  set local role anon; begin perform public.export_family(f); res := res || ' 1e.anon=ok(MAUVAIS)'; exception when others then res := res || ' 1e.anon=refuse'; end; reset role;
  -- 2. Départ : un Proche part, ses abonnements aux rappels partent ; un Parent avec un autre Parent part ; le dernier Parent est refusé
  perform set_config('request.jwt.claims', json_build_object('sub', h1, 'role', 'authenticated')::text, true); set local role authenticated;
  perform public.leave_family(f); reset role;
  res := res || ' 2a.proche_parti=' || (select count(*) from public.family_members where family_id = f and user_id = h1) || ' rappels=' || (select count(*) from public.push_subscriptions where user_id = h1) || '/attendu 0 0';
  perform set_config('request.jwt.claims', json_build_object('sub', p2, 'role', 'authenticated')::text, true); set local role authenticated;
  perform public.leave_family(f); reset role;
  res := res || ' 2b.parent_parti=' || (select count(*) from public.family_members where family_id = f and user_id = p2) || ' famille_gardee=' || (select count(*) from public.families where id = f) || '/attendu 0 1';
  perform set_config('request.jwt.claims', json_build_object('sub', p1, 'role', 'authenticated')::text, true); set local role authenticated;
  begin perform public.leave_family(f); res := res || ' 2c.dernier_parent=ok(MAUVAIS)'; exception when others then res := res || ' 2c.dernier_parent=' || sqlerrm || '/attendu SF:last_parent'; end;
  begin perform public.leave_family(g); res := res || ' 2d.pas_membre=ok(MAUVAIS)'; exception when others then res := res || ' 2d.pas_membre=' || sqlerrm || '/attendu SF:access_denied'; end;
  reset role;
  -- 3. Suppression de la famille : Proche refusé, mot de passe ancien refusé, nom faux refusé, bon cas accepté
  insert into public.family_members(family_id, user_id, role) values (f, h1, 'helper');
  perform set_config('request.jwt.claims', json_build_object('sub', h1, 'role', 'authenticated', 'amr', json_build_array(json_build_object('method', 'password', 'timestamp', extract(epoch from now())::bigint)))::text, true); set local role authenticated;
  begin perform public.delete_family(f, 'Famille fictive F'); res := res || ' 3a.proche=ok(MAUVAIS)'; exception when others then res := res || ' 3a.proche=' || sqlerrm || '/attendu SF:parent_only'; end;
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', p1, 'role', 'authenticated', 'amr', json_build_array(json_build_object('method', 'password', 'timestamp', extract(epoch from now() - interval '6 minutes')::bigint)))::text, true); set local role authenticated;
  begin perform public.delete_family(f, 'Famille fictive F'); res := res || ' 3b.mdp_6min=ok(MAUVAIS)'; exception when others then res := res || ' 3b.mdp_6min=' || sqlerrm || '/attendu SF:reauth_needed'; end;
  reset role;
  perform set_config('request.jwt.claims', cl, true); set local role authenticated;
  begin perform public.delete_family(f, 'Autre nom'); res := res || ' 3c.nom_faux=ok(MAUVAIS)'; exception when others then res := res || ' 3c.nom_faux=' || sqlerrm || '/attendu SF:bad_family_name'; end;
  reset role;
  res := res || ' 3d.rien_supprime=' || (select count(*) from public.families where id = f) || '/attendu1';
  perform set_config('request.jwt.claims', cl, true); set local role authenticated;
  perform public.delete_family(f, ' Famille fictive F ');
  reset role;
  res := res || ' 3e.supprimee=familles:' || (select count(*) from public.families where id = f) || ' enfants:' || (select count(*) from public.children where family_id = f) || ' routines:' || (select count(*) from public.routines where family_id = f)
     || ' appareils:' || (select count(*) from public.child_devices where family_id = f) || '+' || (select count(*) from public.child_device_children where family_id = f) || ' code_enfant:' || (select count(*) from private.child_codes where family_id = f)
     || ' invitations:' || (select count(*) from public.invites where family_id = f) || ' membres:' || (select count(*) from public.family_members where family_id = f) || '/attendu 0 partout';
  res := res || ' 3f.temoin_intact=' || (select count(*) from public.families where id = g) || '/' || (select count(*) from public.children where family_id = g) || '/attendu1/1';
  -- 4. Crochet de session : 30 jours, 14 jours sans usage, session récente, session inconnue
  insert into auth.sessions(id, user_id, created_at, updated_at, refreshed_at) values
    (s1, p1, now() - interval '31 days', now() - interval '1 day', now() - interval '1 day'),
    (s2, p1, now() - interval '20 days', now() - interval '15 days', now() - interval '15 days'),
    (s3, p1, now() - interval '10 days', now() - interval '1 day', now() - interval '1 day');
  ev := public.session_guard(jsonb_build_object('user_id', p1, 'claims', jsonb_build_object('session_id', s1)));
  res := res || ' 4a.31_jours=' || coalesce(ev -> 'error' ->> 'message', 'ACCEPTEE(MAUVAIS)') || '/attendu SF:session_expired';
  ev := public.session_guard(jsonb_build_object('user_id', p1, 'claims', jsonb_build_object('session_id', s2)));
  res := res || ' 4b.15_jours_sans_usage=' || coalesce(ev -> 'error' ->> 'message', 'ACCEPTEE(MAUVAIS)') || '/attendu SF:session_expired';
  ev := public.session_guard(jsonb_build_object('user_id', p1, 'claims', jsonb_build_object('session_id', s3)));
  res := res || ' 4c.recente=' || (ev -> 'error' is null) || '/attendu true';
  ev := public.session_guard(jsonb_build_object('user_id', p1, 'claims', jsonb_build_object('session_id', gen_random_uuid())));
  res := res || ' 4d.session_inconnue_acceptee=' || (ev -> 'error' is null) || '/attendu true';
  res := res || ' 4e.droits=auth_admin:' || has_function_privilege('supabase_auth_admin', 'public.session_guard(jsonb)', 'execute') || ' anon:' || has_function_privilege('anon', 'public.session_guard(jsonb)', 'execute') || ' authenticated:' || has_function_privilege('authenticated', 'public.session_guard(jsonb)', 'execute') || '/attendu true false false';
  res := res || ' 5.droits_fonctions=anon:' || has_function_privilege('anon', 'public.leave_family(uuid)', 'execute') || has_function_privilege('anon', 'public.delete_family(uuid,text)', 'execute') || has_function_privilege('anon', 'public.delete_account()', 'execute') || has_function_privilege('anon', 'public.export_family(uuid)', 'execute')
     || ' authenticated:' || has_function_privilege('authenticated', 'public.leave_family(uuid)', 'execute') || '/attendu falsefalsefalsefalse true';
  raise exception 'RESULT:%', res;
end $t$;
