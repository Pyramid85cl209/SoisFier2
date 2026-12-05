-- EP-16 (ADR-71, temps 2), À LANCER DANS L'ÉDITEUR SQL de Supabase (rôle postgres), PAS par le connecteur (suppression, ADR-07).
-- Retire la colonne child_devices.child_id (la table child_device_children est la seule source des enfants d'un appareil).
-- Pose aussi la limite de 35 caractères du nom d'une routine et d'un modèle d'exceptionnelle (R04-13, DEC-10, ADR-74), au serveur : contrainte validée, dans la même transaction.
-- Si un nom de plus de 35 caractères existe (un téléphone encore en v35 en a écrit un), le contrôle avant le montre et la pose échoue : toute la transaction est annulée, child_id compris.
-- À lancer SEULEMENT quand la v36 est en ligne ET diffusée aux téléphones actifs (mise à jour automatique, ADR-26) :
-- la v35 lit encore cette colonne (retirée de la lecture en v36). Compter au moins une semaine après la fusion et regarder la version affichée sur chaque téléphone.
-- Avant : la migration 20261204105812_ep16_offre_appareils.sql doit être appliquée (child_pair et child_pair_here n'écrivent plus la colonne).
begin;
-- Contrôle avant : nombre d'appareils (ne doit pas changer)
select count(*) as appareils_avant from public.child_devices;
alter table public.child_devices drop column if exists child_id;
-- Contrôle après : même nombre d'appareils, et plus de colonne child_id
select count(*) as appareils_apres from public.child_devices;
select column_name from information_schema.columns where table_schema = 'public' and table_name = 'child_devices' order by ordinal_position;
-- Contrôle avant : noms au-dessus de 35 caractères (attendu 0 et 0)
select (select count(*) from public.routines where char_length(title) > 35) as routines_trop_longues,
       (select count(*) from public.oneoff_templates where char_length(title) > 35) as modeles_trop_longs;
alter table public.routines drop constraint routines_title_check, add constraint routines_title_check check (char_length(title) between 1 and 35);
alter table public.oneoff_templates drop constraint oneoff_templates_title_check, add constraint oneoff_templates_title_check check (char_length(title) between 1 and 35);
-- Contrôle après : les deux contraintes en 1 à 35, validées
select conrelid::regclass as table_, conname, convalidated, pg_get_constraintdef(oid) as regle from pg_constraint where conname in ('routines_title_check', 'oneoff_templates_title_check') order by 1;
commit;
