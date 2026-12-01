-- EP-14 (v35a) : suivi des erreurs (PI00-01, ADR-67, DEC-15), sonde de santé, compteur anonyme des incitations Premium (R12-09, ADR-66),
-- purge à 30 jours des invitations, codes d'appareil et erreurs (DT01-10 partie, ADR-38, ADR-47).
-- Additions seulement. Compatible avec l'application en ligne (v34.1) : elle n'appelle aucune de ces fonctions ; purge_daily ne supprime que des lignes expirées depuis 30 jours.

-- 1. Erreurs de l'application : ni adresse IP, ni identifiant, ni texte saisi (le message est nettoyé ici aussi) ; lecture par requête SQL seulement
create table if not exists private.client_errors (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  version text, message text, stack text, agent text
);
alter table private.client_errors enable row level security;   -- aucune politique : seul le propriétaire (fonctions) y accède
create index if not exists client_errors_at_idx on private.client_errors (at);
-- Limitation de log_error : table à part (code_failures n'accepte que 'invite' et 'pair') ; effacée par purge_daily après 1 jour
create table if not exists private.log_error_rate (k text not null, at timestamptz not null default now());
alter table private.log_error_rate enable row level security;
create index if not exists log_error_rate_k_idx on private.log_error_rate (k, at);

-- log_error : avec ou sans compte ; au plus 20 envois par heure et par téléphone (empreinte de l'adresse, ADR-36, effacée par purge_daily après 1 jour)
create or replace function public.log_error(p_message text, p_stack text default null, p_version text default null, p_agent text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare ck text := private.client_key(); n int; mail constant text := '[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+\.[A-Za-z]{2,}';
begin
  if p_message is null or length(trim(p_message)) = 0 then return; end if;
  select count(*) into n from private.log_error_rate f where f.k = ck and f.at > now() - interval '1 hour';
  if n >= 20 then return; end if;
  insert into private.log_error_rate(k) values (ck);
  insert into private.client_errors(version, message, stack, agent) values (
    left(p_version, 40),
    left(regexp_replace(regexp_replace(p_message, '"[^"]*"|''[^'']*''', '""', 'g'), mail, '', 'g'), 2000),
    left(regexp_replace(coalesce(p_stack, ''), mail, '', 'g'), 2000),
    left(p_agent, 200));
end $$;
revoke all on function public.log_error(text, text, text, text) from public;
grant execute on function public.log_error(text, text, text, text) to anon, authenticated;

-- 2. Sonde de santé (Better Stack) : « ok » seulement si la base répond, si aucune tâche planifiée n'a échoué depuis 26 h et si les erreurs de la dernière heure restent sous 30
create or replace function public.health()
returns text language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.languages limit 1;
  if exists (select 1 from cron.job_run_details d where d.status = 'failed' and d.start_time > now() - interval '26 hours') then raise exception 'SF:unhealthy_cron'; end if;
  if (select count(*) from private.client_errors e where e.at > now() - interval '1 hour') >= 30 then raise exception 'SF:unhealthy_errors'; end if;
  return 'ok';
end $$;
revoke all on function public.health() from public;
grant execute on function public.health() to anon, authenticated;

-- 3. Compteur anonyme des incitations (R12-09) : date, type, nombre ; aucune lecture ni écriture directe
create table if not exists public.nudge_counts (
  day date not null default current_date, kind text not null,
  shown integer not null default 0, tapped integer not null default 0,
  primary key (day, kind)
);
alter table public.nudge_counts enable row level security;
revoke all on public.nudge_counts from anon, authenticated;

create or replace function public.count_nudge(p_kind text, p_action text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'SF:login_required'; end if;
  if p_kind not in ('children','adults','helpers','malus','oneoff','garden','badges','holidays','report','reminder','plan','nudge-flower','nudge-year') or p_action not in ('shown','tapped') then return; end if;
  insert into public.nudge_counts(day, kind, shown, tapped) values (current_date, p_kind, (p_action = 'shown')::int, (p_action = 'tapped')::int)
  on conflict (day, kind) do update set shown = public.nudge_counts.shown + (p_action = 'shown')::int, tapped = public.nudge_counts.tapped + (p_action = 'tapped')::int;
end $$;
revoke all on function public.count_nudge(text, text) from public, anon;
grant execute on function public.count_nudge(text, text) to authenticated;

-- 4. Purge quotidienne (ADR-47) : en plus de l'existant, invitations et codes d'appareil expirés depuis plus de 30 jours, erreurs de plus de 30 jours
create or replace function private.purge_daily()
returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from private.code_failures where at < now() - interval '1 day';
  delete from private.log_error_rate where at < now() - interval '1 day';
  delete from public.child_devices where coalesce(last_seen, created_at) < now() - interval '3 months';
  delete from public.invites where expires_at < now() - interval '30 days';
  delete from public.child_device_codes where expires_at < now() - interval '30 days';
  delete from private.client_errors where at < now() - interval '30 days';
end $$;
