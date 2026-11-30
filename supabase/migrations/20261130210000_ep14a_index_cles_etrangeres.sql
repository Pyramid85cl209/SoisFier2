-- EP-14 (v35a, DT00-09) : 6 index sur les clés étrangères relevées par les conseillers Supabase (30/11/2026). Ajout seul, rien n'est supprimé.
-- Compatible avec l'application en ligne (v34.1) : aucun effet visible, seules les lectures et suppressions liées vont plus vite.
create index if not exists child_codes_child_family_idx on private.child_codes (child_id, family_id);
create index if not exists child_device_children_child_family_idx on public.child_device_children (child_id, family_id);
create index if not exists families_created_by_idx on public.families (created_by);
create index if not exists family_members_locale_idx on public.family_members (locale);
create index if not exists holiday_periods_created_by_idx on public.holiday_periods (created_by);
create index if not exists push_subscriptions_locale_idx on public.push_subscriptions (locale);
