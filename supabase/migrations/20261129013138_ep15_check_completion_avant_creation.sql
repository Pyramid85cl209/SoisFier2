-- EP-15 (DT10-15, R10-02 CA1) : une coche d'adulte sur un jour antérieur à la création d'une routine de vacances est refusée avec un message propre (SF:routine_not_yet),
-- avant le contrôle de période (SF:holiday_out_of_range). Corps identique au précédent hors le bloc ajouté.
-- Compatible avec l'application en ligne : la v33 affiche « message inconnu » pour ce nouveau code (texte srv.routine_not_yet ajouté en même temps que l'application) ; seul cas concerné : coche sur un jour antérieur à la création de la routine de vacances, auparavant déjà refusée.
create or replace function private.check_completion()
 returns trigger
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare r public.routines; today date; created date;
begin
  if coalesce(current_setting('sf.via_report', true), '') = 'on' then return new; end if;
  select * into r from public.routines where id = new.routine_id;
  if not found then return new; end if;
  today := private.family_today(new.family_id);
  if new.day > today or new.day < today - 6 then raise exception 'SF:day_locked'; end if;
  if r.kind = 'oneoff' then
    if new.day < r.start_day or new.day > r.end_day then raise exception 'SF:oneoff_out_of_range'; end if;
    if exists (select 1 from public.completions c where c.routine_id = r.id and c.day <> new.day) then raise exception 'SF:already_done'; end if;
  else
    if r.holiday_period_id is not null then
      created := (r.created_at at time zone coalesce((select f.timezone from public.families f where f.id = r.family_id), 'Europe/Paris'))::date;
      if new.day < created then raise exception 'SF:routine_not_yet'; end if;
    end if;
    if not exists (select 1 from private.routine_rules(new.child_id, new.day) rr where rr.routine_id = r.id) then
      if r.holiday_period_id is not null then raise exception 'SF:holiday_out_of_range'; end if;
      raise exception 'SF:not_due';
    end if;
  end if;
  return new;
end $function$;
