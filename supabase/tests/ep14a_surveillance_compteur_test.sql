-- Test de ep14a_surveillance_compteur_purge (EP-14, v35a) : à lancer APRÈS la migration, ou précédée de son texte dans le même envoi. Transaction annulée : données fictives, rien n'est conservé.
-- Résultat : une ligne d'erreur « RESULT: … » (toutes les valeurs doivent être ok / celles attendues).
do $t$
declare res text := ''; u uuid := gen_random_uuid(); f uuid; c uuid; n int; r text;
begin
  insert into auth.users(id, email) values (u, 'ep14a.test@example.invalid');
  insert into public.families(name, created_by) values ('Famille test EP-14a', u) returning id into f;
  insert into public.children(family_id, name) values (f, 'Enfant test') returning id into c;
  -- 1. log_error sans compte : 25 envois, 20 gardés ; guillemets et e-mail retirés du message
  set local role anon;
  for i in 1..25 loop perform public.log_error('Échec "Léa" contact a.b@exemple.fr n°' || i, 'at x (https://h/app.js:1:2) a@b.fr', 'v35a', 'UA'); end loop;
  reset role;
  res := res || ' 1.gardees=' || (select count(*) from private.client_errors) || '/attendu20';
  res := res || ' 1b.nettoye=' || (select (message !~ 'Léa' and message !~ 'exemple' and stack !~ 'a@b.fr' and stack ~ 'app.js')::text from private.client_errors order by id limit 1);
  -- 2. health : ok ; seuil d'erreurs
  set local role anon; res := res || ' 2.health=' || public.health(); reset role;
  insert into private.client_errors(message) select 'e' from generate_series(1, 30);
  begin set local role anon; r := public.health(); reset role; res := res || ' 2b.seuil=' || r;
  exception when others then reset role; res := res || ' 2b.seuil=refuse:' || sqlerrm; end;
  delete from private.client_errors where message = 'e';
  -- 3. compteur : refusé sans compte, accepté connecté, type inconnu ignoré, lecture directe refusée
  set local role anon;
  begin perform public.count_nudge('adults', 'shown'); res := res || ' 3.anon=ok(mauvais)'; exception when others then res := res || ' 3.anon=refuse'; end;
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
  set local role authenticated;
  perform public.count_nudge('adults', 'shown'); perform public.count_nudge('adults', 'shown'); perform public.count_nudge('adults', 'tapped'); perform public.count_nudge('inconnu', 'shown'); perform public.count_nudge('adults', 'autre');
  begin perform count(*) from public.nudge_counts; res := res || ' 3b.lecture=ok(mauvais)'; exception when others then res := res || ' 3b.lecture=refusee'; end;
  reset role;
  res := res || ' 3c.compte=' || (select shown || '/' || tapped from public.nudge_counts where kind = 'adults') || '/attendu2/1 lignes=' || (select count(*) from public.nudge_counts);
  -- 4. droits
  res := res || ' 4.droits=anon_count:' || has_function_privilege('anon', 'public.count_nudge(text,text)', 'execute') || '/anon_log:' || has_function_privilege('anon', 'public.log_error(text,text,text,text)', 'execute')
     || '/anon_health:' || has_function_privilege('anon', 'public.health()', 'execute') || '/propr_postgres:' || (select pg_get_userbyid(proowner) from pg_proc where proname = 'count_nudge');
  -- 5. purge à 30 jours
  insert into public.invites(code, family_id, expires_at, role) values ('PURGE1', f, now() - interval '31 days', 'parent'), ('PURGE2', f, now() - interval '29 days', 'parent');
  insert into public.child_device_codes(code, child_id, family_id, expires_at) values ('PURGE3', c, f, now() - interval '31 days'), ('PURGE4', c, f, now() - interval '29 days');
  insert into private.client_errors(at, message) values (now() - interval '31 days', 'vieux'), (now() - interval '29 days', 'recent');
  perform private.purge_daily();
  res := res || ' 5.purge=invit:' || (select string_agg(code, ',' order by code) from public.invites where code like 'PURGE%')
     || ' codes:' || (select string_agg(code, ',' order by code) from public.child_device_codes where code like 'PURGE%')
     || ' erreurs:' || (select string_agg(message, ',' order by message) from private.client_errors where message in ('vieux', 'recent'));
  raise exception 'RESULT:%', res;
end $t$;
