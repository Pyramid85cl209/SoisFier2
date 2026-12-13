-- EP-21 (PI00-06, M1) : le lieu d'une routine et la couleur d'un enfant ne prennent que les clés de l'application (PLACE_KEYS, COLORS de core.js).
-- Vérifié avant : 0 ligne hors liste (12/12/2026).
alter table public.routines add constraint routines_place_check
  check (place is null or place in ('bedroom','bathroom','kitchen','living','hallway','outside','school'));
alter table public.children add constraint children_color_check
  check (color in ('#2E8B57','#E8484F','#3D7BD9','#F29E1F','#8E5BD0','#1FA5A0'));
