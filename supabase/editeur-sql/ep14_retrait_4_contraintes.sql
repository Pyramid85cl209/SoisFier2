-- Appliqué le 30/11/2026 par le pilote (éditeur SQL de Supabase).
-- EP-14 (ADR-64, ADR-07) : retrait des liens entre les auteurs des actions et les comptes, À LANCER DANS L'ÉDITEUR SQL de Supabase (rôle postgres), PAS par le connecteur.
-- Pourquoi : à la suppression d'un compte, delete_account remplace l'identifiant de l'auteur par un identifiant neuf dans les 4 colonnes ci-dessous ; une clé étrangère vers auth.users le refuserait,
-- et « mise à vide » (comportement actuel) ferait afficher « Validé automatiquement » à tort.
-- Compatible avec l'application en ligne (v34.1) : la lecture et l'écriture des coches, échanges et malus ne changent pas ; seule la suppression d'un compte en base n'efface plus (ne vide plus) ces colonnes.
-- À lancer AVANT la migration 20261130195954_ep14b_suppression_depart_copie.sql. Peut être lancé à tout moment avant la mise en ligne de la v35b.
begin;
alter table public.completions   drop constraint completions_created_by_fkey;
alter table public.completions   drop constraint completions_validated_by_fkey;
alter table public.redemptions   drop constraint redemptions_created_by_fkey;
alter table public.penalty_events drop constraint penalty_events_created_by_fkey;
-- Contrôle : doit renvoyer 0 ligne
select conrelid::regclass as table_, conname from pg_constraint
 where conname in ('completions_created_by_fkey', 'completions_validated_by_fkey', 'redemptions_created_by_fkey', 'penalty_events_created_by_fkey');
commit;
