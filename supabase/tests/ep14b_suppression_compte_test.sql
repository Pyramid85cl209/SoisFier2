-- T01-26 (F01-11, R01-10, ADR-39, ADR-64) : suppression d'un compte. À lancer dans l'éditeur SQL de Supabase (rôle postgres) APRÈS le script ep14_retrait_4_contraintes et la migration ep14b_suppression_depart_copie.
-- Comptes, familles, enfants et actions fictifs créés dans la transaction (jamais un compte réel ni la famille de test) ; transaction annulée à la fin.
-- Résultat : une ligne d'erreur « RESULT: … » ; chaque valeur doit être celle indiquée après « attendu ».
do $t$
declare res text := ''; u1 uuid := gen_random_uuid(); u2 uuid := gen_random_uuid(); f1 uuid; f2 uuid; c1 uuid; c2 uuid; r1 uuid; r2 uuid; w1 uuid; pen uuid; j jsonb;
  claims_old text; claims_new text; claims_none text; a1 uuid; a2 uuid; bal_before int; bal_after int;
begin
  insert into auth.users(id, email) values (u1, 'suppr.p1@example.invalid'), (u2, 'suppr.p2@example.invalid');
  claims_none := json_build_object('sub', u1, 'role', 'authenticated')::text;
  claims_old  := json_build_object('sub', u1, 'role', 'authenticated', 'amr', json_build_array(json_build_object('method', 'password', 'timestamp', extract(epoch from now() - interval '10 minutes')::bigint)))::text;
  claims_new  := json_build_object('sub', u1, 'role', 'authenticated', 'amr', json_build_array(json_build_object('method', 'password', 'timestamp', extract(epoch from now())::bigint)))::text;
  -- F1 : deux Parents (u1, u2) ; F2 : u1 seul Parent, u2 Proche
  insert into public.families(name, created_by) values ('Famille fictive 1', u1) returning id into f1;
  insert into public.families(name, created_by) values ('Famille fictive 2', u1) returning id into f2;
  insert into public.family_members(family_id, user_id, role) values (f1, u1, 'parent'), (f1, u2, 'parent'), (f2, u1, 'parent'), (f2, u2, 'helper');
  insert into public.children(family_id, name) values (f1, 'Enfant 1') returning id into c1;
  insert into public.children(family_id, name) values (f2, 'Enfant 2') returning id into c2;
  insert into public.routines(family_id, child_id, title, moment, stars, days, kind) values (f1, c1, 'Routine 1', 'matin', 2, '{1,2,3,4,5,6,7}', 'regular') returning id into r1;
  insert into public.routines(family_id, child_id, title, moment, stars, days, kind) values (f2, c2, 'Routine 2', 'matin', 3, '{1,2,3,4,5,6,7}', 'regular') returning id into r2;
  insert into public.rewards(family_id, child_id, title, cost) values (f1, c1, 'Récompense 1', 1) returning id into w1;
  insert into public.penalties(family_id, title, stars) values (f1, 'Malus 1', 1) returning id into pen;
  -- Actions de u1 (auteur et validateur), d'u2 (témoin), de l'enfant (auteur vide)
  perform set_config('sf.via_report', 'on', true);
  insert into public.completions(family_id, child_id, routine_id, day, source) values (f1, c1, r1, current_date, 'parent'), (f1, c1, r1, current_date - 1, 'parent'), (f1, c1, r1, current_date - 2, 'child'), (f2, c2, r2, current_date, 'parent');
  perform set_config('sf.via_report', 'off', true);
  perform set_config('sf.author_swap', 'on', true);   -- pose des auteurs d'origine (le déclencheur d'insertion les fixe à vide hors connexion)
  update public.completions set created_by = u1, validated_by = u1 where family_id = f1 and day = current_date;
  update public.completions set created_by = u2, validated_by = u1 where family_id = f1 and day = current_date - 1;
  update public.completions set created_by = null, validated_by = null where family_id = f1 and day = current_date - 2;
  update public.completions set created_by = u1, validated_by = u1 where family_id = f2;
  perform set_config('sf.author_swap', 'off', true);
  insert into public.redemptions(family_id, child_id, reward_id, title, cost) values (f1, c1, w1, 'Échange 1', 1), (f1, c1, w1, 'Échange enfant', 1);
  update public.redemptions set created_by = u1 where family_id = f1 and title = 'Échange 1';
  insert into public.penalty_events(family_id, child_id, penalty_id, title, stars, created_by) values (f1, c1, pen, 'Malus appliqué', 1, u1);
  insert into public.push_subscriptions(family_id, user_id, endpoint, p256dh, auth, reminder_times) values (f1, u1, 'https://push.invalid/suppr1', 'p', 'a', '{07:30}'), (f2, u1, 'https://push.invalid/suppr2', 'p', 'a', '{07:30}');
  bal_before := (select coalesce(sum(stars), 0) from public.completions where family_id in (f1, f2)) - (select coalesce(sum(cost), 0) from public.redemptions where family_id in (f1, f2));
  -- 1. Sans authentification par mot de passe récente : refus (jeton sans « amr », puis « amr » de 10 minutes)
  perform set_config('request.jwt.claims', claims_none, true); set local role authenticated;
  begin perform public.delete_account(); res := res || ' 1a.sans_mdp=ok(MAUVAIS)'; exception when others then res := res || ' 1a.sans_mdp=' || sqlerrm || '/attendu SF:reauth_needed'; end;
  reset role; perform set_config('request.jwt.claims', claims_old, true); set local role authenticated;
  begin perform public.delete_account(); res := res || ' 1b.mdp_10min=ok(MAUVAIS)'; exception when others then res := res || ' 1b.mdp_10min=' || sqlerrm || '/attendu SF:reauth_needed'; end;
  reset role;
  -- 2. Dernier Parent de F2 : refus, liste des familles, rien supprimé
  perform set_config('request.jwt.claims', claims_new, true); set local role authenticated;
  j := public.delete_account(); reset role;
  res := res || ' 2.dernier_parent=ok:' || (j ->> 'ok') || ' familles:' || jsonb_array_length(j -> 'families') || ' nom:' || (j -> 'families' -> 0 ->> 'name') || '/attendu false, 1, Famille fictive 2'
     || ' compte_present=' || exists (select 1 from auth.users where id = u1);
  -- 3. Droits : anon refusé
  set local role anon; begin perform public.delete_account(); res := res || ' 3.anon=ok(MAUVAIS)'; exception when others then res := res || ' 3.anon=refuse'; end; reset role;
  -- 4. u2 devient Parent de F2 : la suppression est acceptée
  delete from public.family_members where family_id = f2 and user_id = u2;   -- rôle changé par suppression et insertion (le déclencheur de droits exige un Parent connecté)
  insert into public.family_members(family_id, user_id, role) values (f2, u2, 'parent');
  perform set_config('request.jwt.claims', claims_new, true); set local role authenticated;
  j := public.delete_account(); reset role;
  res := res || ' 4.suppression=ok:' || (j ->> 'ok') || '/attendu true';
  res := res || ' 4b.compte=' || (select count(*) from auth.users where id = u1) || ' appartenances=' || (select count(*) from public.family_members where user_id = u1) || ' abonnements_rappels=' || (select count(*) from public.push_subscriptions where user_id = u1) || '/attendu 0 0 0';
  res := res || ' 4c.familles_gardees=' || (select count(*) from public.families where id in (f1, f2)) || ' enfants=' || (select count(*) from public.children where id in (c1, c2)) || '/attendu 2 2';
  -- 5. Auteurs : identifiant neuf, le même dans une famille, différent d'une famille à l'autre, jamais vide ni l'ancien ; auteur d'u2 et enfant inchangés
  a1 := (select created_by from public.completions where family_id = f1 and day = current_date);
  a2 := (select created_by from public.completions where family_id = f2);
  res := res || ' 5a.nouvel_id_F1=' || (a1 is not null and a1 <> u1) || ' F2=' || (a2 is not null and a2 <> u1) || ' distincts=' || (a1 <> a2) || '/attendu true true true';
  res := res || ' 5b.F1_cohérent=' || (select (count(distinct x) = 1) from (select created_by x from public.completions where family_id = f1 and day = current_date union all select validated_by from public.completions where family_id = f1 and day = current_date - 1 union all select created_by from public.redemptions where family_id = f1 and title = 'Échange 1' union all select created_by from public.penalty_events where family_id = f1) q) || '/attendu true';
  res := res || ' 5c.u2_inchange=' || (select created_by = u2 from public.completions where family_id = f1 and day = current_date - 1) || ' enfant_vide=' || (select (created_by is null and validated_by is null) from public.completions where family_id = f1 and day = current_date - 2) || ' echange_enfant_vide=' || (select created_by is null from public.redemptions where family_id = f1 and title = 'Échange enfant') || '/attendu true true true';
  -- 6. Étoiles inchangées
  bal_after := (select coalesce(sum(stars), 0) from public.completions where family_id in (f1, f2)) - (select coalesce(sum(cost), 0) from public.redemptions where family_id in (f1, f2));
  res := res || ' 6.solde=' || bal_before || '->' || bal_after || '/attendu identique';
  raise exception 'RESULT:%', res;
end $t$;
