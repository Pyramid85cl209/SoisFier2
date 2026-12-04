-- EP-16 (ADR-71, temps 2), À LANCER DANS L'ÉDITEUR SQL de Supabase (rôle postgres), PAS par le connecteur (suppression, ADR-07).
-- Retire la colonne child_devices.child_id (la table child_device_children est la seule source des enfants d'un appareil).
-- À lancer SEULEMENT quand la v36 est en ligne ET diffusée aux téléphones actifs (mise à jour automatique, ADR-26) :
-- la v35 lit encore cette colonne (retirée de la lecture en v36). Compter au moins une semaine après la fusion et regarder la version affichée sur chaque téléphone.
-- Avant : la migration 20261204120000_ep16_offre_appareils.sql doit être appliquée (child_pair et child_pair_here n'écrivent plus la colonne).
begin;
-- Contrôle avant : nombre d'appareils (ne doit pas changer)
select count(*) as appareils_avant from public.child_devices;
alter table public.child_devices drop column if exists child_id;
-- Contrôle après : même nombre d'appareils, et plus de colonne child_id
select count(*) as appareils_apres from public.child_devices;
select column_name from information_schema.columns where table_schema = 'public' and table_name = 'child_devices' order by ordinal_position;
commit;
