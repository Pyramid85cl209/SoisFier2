-- T13-23, T13-24, T13-25, T13-26 (EP-19, R13-10, R13-12, R13-14, R13-15) : codes, refus, limite d'essais, geste le plus récent, droits.
-- À lancer dans l'éditeur SQL de Supabase (rôle postgres) APRÈS la migration ep19_relecture. Données créées dans la transaction, annulées à la fin (l'erreur finale « RESULT: … » est voulue) ; aucune donnée réelle touchée.
-- Résultat : chaque valeur doit être celle indiquée après « attendu ». review_purge n'est pas jouée ici (effacement : par l'orchestrateur ou l'éditeur SQL).
do $t$
declare res text := ''; a jsonb; b jsonb; e jsonb; o jsonb; s jsonb; i int; row record; locked text := 'non';
begin
  a := private.review_code_create('ar', 'Test EP-19 A'); b := private.review_code_create('en', 'Test EP-19 B'); e := private.review_code_create('ar', 'Test EP-19 E');
  -- 1. ouverture normale
  o := public.review_open(a ->> 'code', 'ar');
  res := res || ' 1.label=' || (o ->> 'label') || '/attendu Test EP-19 A lignes=' || jsonb_array_length(o -> 'rows') || '/0 astuces_ar=' || jsonb_array_length(o -> 'tips') || '/15 astuces_fr=' || jsonb_array_length(o -> 'tips_fr') || '/15';
  -- 2. autre langue, code désactivé : refus sans échec compté
  o := public.review_open(a ->> 'code', 'en'); res := res || ' 2.autre_langue=' || (o ->> 'error') || '/attendu bad_code';
  perform private.review_code_disable((b ->> 'id')::uuid);
  o := public.review_open(b ->> 'code', 'en'); res := res || ' desactive=' || (o ->> 'error') || '/attendu bad_code';
  for i in 1..8 loop o := public.review_open(b ->> 'code', 'en'); end loop;
  res := res || ' echecs_comptes=' || (select count(*) from private.code_failures where k like 'review:%') || '/attendu 0';
  -- 3. enregistrement, geste le plus récent
  s := public.review_save(a ->> 'code', 'ar', jsonb_build_array(
    jsonb_build_object('kind','app','key','common.ok','form','','g','status','status','validated','reviewed','نعم','t','2026-12-04T10:00:00Z'),
    jsonb_build_object('kind','app','key','common.ok','form','','g','status','status','corrected','reviewed','نعم','correction','حسنا','t','2026-12-04T09:00:00Z'),
    jsonb_build_object('kind','app','key','common.no','form','one','g','status','status','corrected','reviewed','لا','correction','كلا','vars_warning','{n}','t','2026-12-04T11:00:00Z'),
    jsonb_build_object('kind','app','key','common.no','form','one','g','remark','remark','à revoir','t','2026-12-04T08:00:00Z'),
    jsonb_build_object('kind','tip','key','3','g','status','status','validated','reviewed','x','t','2999-01-01T00:00:00Z'),
    jsonb_build_object('kind','nope','key','z','g','status','status','validated','t','2026-12-04T10:00:00Z'),
    jsonb_build_object('kind','app','key','z','g','remark','remark',repeat('x',501),'t','2026-12-04T10:00:00Z'),
    jsonb_build_object('kind','app','key','z','g','status','status','validated','t','pas une date')));
  res := res || ' 3.resultats=' || (s ->> 'results') || '/attendu ["ok", "stale", "ok", "ok", "ok", "bad", "bad", "bad"]';
  select status, correction into row from private.reviews where code_id = (a ->> 'id')::uuid and key = 'common.ok';
  res := res || ' ok=' || row.status || '/attendu validated';
  select status_at <= now() as pas_futur into row from private.reviews where code_id = (a ->> 'id')::uuid and key = '3';
  res := res || ' heure_future_ramenee=' || row.pas_futur || '/attendu true';
  -- retrait de statut : la ligne reste, statut vide ; un geste plus ancien ne le rétablit pas
  s := public.review_save(a ->> 'code', 'ar', jsonb_build_array(jsonb_build_object('kind','app','key','common.ok','form','','g','status','status',null,'t','2026-12-04T12:00:00Z'),
    jsonb_build_object('kind','app','key','common.ok','form','','g','status','status','validated','t','2026-12-04T11:30:00Z')));
  res := res || ' retrait=' || (s ->> 'results') || '/attendu ["ok", "stale"] statut=' || coalesce((select status from private.reviews where code_id = (a ->> 'id')::uuid and key = 'common.ok'), 'vide') || '/attendu vide';
  -- 4. deux codes de la même langue : chacun son travail
  perform public.review_save(e ->> 'code', 'ar', jsonb_build_array(jsonb_build_object('kind','app','key','common.ok','form','','g','status','status','corrected','correction','y','t','2026-12-04T10:00:00Z')));
  o := public.review_open(a ->> 'code', 'ar'); res := res || ' 4.lignes_A=' || jsonb_array_length(o -> 'rows') || '/attendu 3';
  o := public.review_open(e ->> 'code', 'ar'); res := res || ' lignes_E=' || jsonb_array_length(o -> 'rows') || '/attendu 1';
  -- 5. plus de 100 gestes
  begin
    perform public.review_save(a ->> 'code', 'ar', (select jsonb_agg('{}'::jsonb) from generate_series(1, 101)));
  exception when others then res := res || ' 5.101_gestes=' || sqlerrm || '/attendu SF:bad_input'; end;
  -- 6. code désactivé : plus d'écriture
  perform private.review_code_disable((e ->> 'id')::uuid);
  s := public.review_save(e ->> 'code', 'ar', jsonb_build_array(jsonb_build_object('kind','app','key','k','form','','g','status','status','validated','t','2026-12-04T10:00:00Z')));
  res := res || ' 6.desactive_ecriture=' || (s ->> 'error') || '/attendu bad_code lignes_gardees=' || (select count(*) from private.reviews where code_id = (e ->> 'id')::uuid) || '/attendu 1';
  -- 7. limite d'essais : 5 codes faux, puis blocage même avec un bon code
  for i in 1..5 loop o := public.review_open('FAUXCODE' || i, 'ar'); end loop;
  res := res || ' 7.echecs=' || (select count(*) from private.code_failures where k like 'review:%') || '/attendu 5';
  begin o := public.review_open(a ->> 'code', 'ar'); exception when others then locked := sqlerrm; end;
  res := res || ' 6e_essai=' || locked || '/attendu SF:code_locked:15';
  -- 8. droits
  res := res || ' 8.anon_open=' || has_function_privilege('anon', 'public.review_open(text,text)', 'execute') || '/true anon_save=' || has_function_privilege('anon', 'public.review_save(text,text,jsonb)', 'execute') || '/true'
    || ' auth_open=' || has_function_privilege('authenticated', 'public.review_open(text,text)', 'execute') || '/false auth_save=' || has_function_privilege('authenticated', 'public.review_save(text,text,jsonb)', 'execute') || '/false'
    || ' anon_create=' || has_function_privilege('anon', 'private.review_code_create(text,text)', 'execute') || '/false anon_purge=' || has_function_privilege('anon', 'private.review_purge(text,uuid)', 'execute') || '/false auth_purge=' || has_function_privilege('authenticated', 'private.review_purge(text,uuid)', 'execute') || '/false anon_check=' || has_function_privilege('anon', 'private.review_check(text,text)', 'execute') || '/false'
    || ' anon_tables=' || (has_table_privilege('anon', 'private.reviews', 'select,insert,update,delete') or has_table_privilege('anon', 'private.review_codes', 'select,insert,update,delete')) || '/false auth_tables=' || (has_table_privilege('authenticated', 'private.reviews', 'select,insert,update,delete') or has_table_privilege('authenticated', 'private.review_codes', 'select,insert,update,delete')) || '/false'
    || ' rls=' || (select bool_and(relrowsecurity) from pg_class where oid in ('private.reviews'::regclass, 'private.review_codes'::regclass)) || '/true proprietaire=' || (select string_agg(distinct pg_get_userbyid(proowner), ',') from pg_proc where proname in ('review_open','review_save','review_check','review_code_create','review_code_disable','review_purge')) || '/postgres';
  raise exception 'RESULT:%', res;
end $t$;
