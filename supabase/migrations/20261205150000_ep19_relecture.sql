-- EP-19 v37 (ADR-76, ADR-79) : page de relecture des traductions, accès par code, sans compte.
-- Que des créations : 2 tables de private (RLS sans politique, aucun droit pour anon ni authenticated), 2 fonctions sans compte (review_open, review_save),
-- 3 fonctions d'administration dans private (Claude, rôle postgres). Aucun lien avec les familles.
-- Essais limités : compteur existant private.code_guard / code_fail, type 'pair' avec la clé préfixée « review: » (le contrôle de private.code_failures.kind n'accepte que 'invite' et 'pair' ; pas de modification de la table).
-- Un échec doit rester enregistré : un code faux ne lève donc pas d'erreur (comme peek_invite et child_pair) mais rend {"error":"bad_code"} ; seul le blocage lève SF:code_locked:<minutes>.

create table if not exists private.review_codes (
  id          uuid primary key default gen_random_uuid(),
  lang        text not null check (lang ~ '^[a-z]{2,3}$'),
  label       text not null check (char_length(label) between 1 and 60),
  code_hash   text not null unique,
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  disabled_at timestamptz
);

create table if not exists private.reviews (
  code_id      uuid not null references private.review_codes(id) on delete cascade,
  kind         text not null check (kind in ('app', 'tip', 'reminder', 'guide')),
  key          text not null check (char_length(key) between 1 and 200),
  form         text not null default '' check (char_length(form) <= 20),
  status       text check (status in ('validated', 'corrected')),
  reviewed     text check (char_length(reviewed) <= 2000),
  correction   text check (char_length(correction) <= 1000),
  vars_warning text check (char_length(vars_warning) <= 300),
  status_at    timestamptz,
  remark       text check (char_length(remark) <= 500),
  remark_at    timestamptz,
  received_at  timestamptz not null default now(),
  primary key (code_id, kind, key, form)
);

alter table private.review_codes enable row level security;   -- aucune politique : inaccessibles par l'API
alter table private.reviews enable row level security;
revoke all on private.review_codes, private.reviews from public, anon, authenticated;

-- ============================================================================
-- Contrôle du code (commun à review_open et review_save) : rend l'identifiant du code, ou null (échec compté ou refus sans échec)
-- ============================================================================
create or replace function private.review_check(p_code text, p_lang text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare ck text := 'review:' || private.client_key(); rec record; h text;
begin
  perform private.code_guard('pair', ck);
  if p_lang is null or p_lang !~ '^[a-z]{2,3}$' then return null; end if;     -- appel mal formé : refus sans compter
  h := encode(extensions.digest(upper(trim(coalesce(p_code, ''))), 'sha256'), 'hex');
  select c.id, c.lang, c.active into rec from private.review_codes c where c.code_hash = h;
  if not found then
    perform private.code_fail('pair', ck);                                        -- code inconnu : essai au hasard
    return null;
  end if;
  if not rec.active or rec.lang <> p_lang then return null; end if;               -- code connu mais désactivé ou d'une autre langue : refus sans échec
  return rec.id;
end $function$;

-- ============================================================================
-- review_open : relectures du code et astuces fr + langue (appariées par rang dans l'ordre des id)
-- ============================================================================
create or replace function public.review_open(p_code text, p_lang text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare cid uuid := private.review_check(p_code, p_lang); lab text;
begin
  if cid is null then return jsonb_build_object('error', 'bad_code'); end if;
  select c.label into lab from private.review_codes c where c.id = cid;
  return jsonb_build_object(
    'label', lab,
    'rows', coalesce((select jsonb_agg(jsonb_build_object('kind', r.kind, 'key', r.key, 'form', r.form, 'status', r.status, 'reviewed', r.reviewed,
              'correction', r.correction, 'vars_warning', r.vars_warning, 'status_at', r.status_at, 'remark', r.remark, 'remark_at', r.remark_at)
              order by r.kind, r.key, r.form) from private.reviews r where r.code_id = cid), '[]'::jsonb),
    'tips_fr', coalesce((select jsonb_agg(t.text order by t.id) from public.tips t where t.locale = 'fr'), '[]'::jsonb),
    'tips', coalesce((select jsonb_agg(t.text order by t.id) from public.tips t where t.locale = p_lang), '[]'::jsonb));
end $function$;

-- ============================================================================
-- review_save : au plus 100 gestes, dans l'ordre ; deux groupes par phrase (g = 'status' ou 'remark'), chacun avec l'heure du geste (t) ;
-- un geste n'écrase la ligne que si son heure est plus récente ; heure future ramenée à l'heure du serveur.
-- Résultat par geste : ok | stale (plus ancien que la ligne) | bad (forme) | limit (5 000 lignes par code)
-- ============================================================================
create or replace function public.review_save(p_code text, p_lang text, p_items jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare cid uuid := private.review_check(p_code, p_lang); it jsonb; res jsonb := '[]'::jsonb; r text;
  k text; kd text; fm text; g text; ts timestamptz; st text; n int; cur record;
begin
  if cid is null then return jsonb_build_object('error', 'bad_code'); end if;
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) > 100 then raise exception 'SF:bad_input'; end if;
  for it in select * from jsonb_array_elements(p_items) loop
    r := 'ok';
    begin
      kd := it ->> 'kind'; k := it ->> 'key'; fm := coalesce(it ->> 'form', ''); g := it ->> 'g'; st := nullif(it ->> 'status', '');
      ts := least((it ->> 't')::timestamptz, now());
      if kd is null or kd not in ('app', 'tip', 'reminder', 'guide') or k is null or char_length(k) not between 1 and 200 or char_length(fm) > 20
         or g not in ('status', 'remark') or ts is null
         or (g = 'status' and (st is not null and st not in ('validated', 'corrected')
              or char_length(coalesce(it ->> 'reviewed', '')) > 2000 or char_length(coalesce(it ->> 'correction', '')) > 1000 or char_length(coalesce(it ->> 'vars_warning', '')) > 300))
         or (g = 'remark' and char_length(coalesce(it ->> 'remark', '')) > 500) then
        r := 'bad';
      else
        select s.status_at, s.remark_at into cur from private.reviews s where s.code_id = cid and s.kind = kd and s.key = k and s.form = fm;
        if not found then
          select count(*) into n from private.reviews s where s.code_id = cid;
          if n >= 5000 then r := 'limit'; end if;
        end if;
        if r = 'ok' then
          if g = 'status' then
            insert into private.reviews as s (code_id, kind, key, form, status, reviewed, correction, vars_warning, status_at)
              values (cid, kd, k, fm, st, nullif(it ->> 'reviewed', ''), nullif(it ->> 'correction', ''), nullif(it ->> 'vars_warning', ''), ts)
            on conflict (code_id, kind, key, form) do update
              set status = excluded.status, reviewed = excluded.reviewed, correction = excluded.correction, vars_warning = excluded.vars_warning,
                  status_at = excluded.status_at, received_at = now()
              where s.status_at is null or excluded.status_at > s.status_at;
          else
            insert into private.reviews as s (code_id, kind, key, form, remark, remark_at)
              values (cid, kd, k, fm, nullif(it ->> 'remark', ''), ts)
            on conflict (code_id, kind, key, form) do update
              set remark = excluded.remark, remark_at = excluded.remark_at, received_at = now()
              where s.remark_at is null or excluded.remark_at > s.remark_at;
          end if;
          get diagnostics n = row_count;
          if n = 0 then r := 'stale'; end if;
        end if;
      end if;
    exception when others then r := 'bad';
    end;
    res := res || to_jsonb(r);
  end loop;
  return jsonb_build_object('results', res);
end $function$;

-- ============================================================================
-- Administration (Claude, rôle postgres) : aucun droit pour anon ni authenticated
-- ============================================================================
create or replace function private.review_code_create(p_lang text, p_label text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare c text := private.random_code(26); i uuid;
begin
  if p_lang !~ '^[a-z]{2,3}$' then raise exception 'SF:bad_input'; end if;
  insert into private.review_codes (lang, label, code_hash) values (p_lang, p_label, encode(extensions.digest(c, 'sha256'), 'hex')) returning id into i;
  return jsonb_build_object('id', i, 'lang', p_lang, 'label', p_label, 'code', c);   -- le code en clair n'est rendu qu'ici, une seule fois
end $function$;

create or replace function private.review_code_disable(p_id uuid)
returns void
language sql
security definer
set search_path = ''
as $function$
  update private.review_codes set active = false, disabled_at = coalesce(disabled_at, now()) where id = p_id;
$function$;

-- Effacement (R13-14 CA3) : les relectures partent avec leur code (cascade) ; p_code_id null = tous les codes de la langue
create or replace function private.review_purge(p_lang text, p_code_id uuid default null)
returns int
language plpgsql
security definer
set search_path = ''
as $function$
declare n int;
begin
  delete from private.review_codes where lang = p_lang and (p_code_id is null or id = p_code_id);
  get diagnostics n = row_count;
  return n;
end $function$;

revoke all on function private.review_check(text, text), private.review_code_create(text, text), private.review_code_disable(uuid), private.review_purge(text, uuid) from public, anon, authenticated;
revoke all on function public.review_open(text, text), public.review_save(text, text, jsonb) from public, anon, authenticated;
grant execute on function public.review_open(text, text), public.review_save(text, text, jsonb) to anon;
