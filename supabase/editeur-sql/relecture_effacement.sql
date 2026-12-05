-- EP-19 (R13-14 CA3, DEC-03) : effacer les relectures d'une langue, ou d'un seul code. À lancer dans l'éditeur SQL de Supabase (rôle postgres), APRÈS la migration ep19_relecture.
-- Seulement si l'outil de Claude refuse d'appeler private.review_purge (mot « delete »). Les relectures partent avec leur code (cascade) ; les autres langues ne sont pas touchées.
-- 1. Regarder d'abord ce qui sera effacé (ne change rien) : une ligne par code de la langue.
select c.id, c.lang, c.label, c.active, c.created_at, count(r.*) as relectures
from private.review_codes c left join private.reviews r on r.code_id = c.id
where c.lang = 'ar'                                   -- remplacer 'ar' par la langue concernée
group by c.id order by c.created_at;
-- 2. Effacer toute la langue (changer 'ar') : rend le nombre de codes effacés.
select private.review_purge('ar');
-- 2 bis. Ou effacer un seul code (remplacer l'identifiant par celui lu à l'étape 1), par exemple un code de test :
-- select private.review_purge('ar', '00000000-0000-0000-0000-000000000000');
-- 3. Vérifier : doit rendre 0 pour la langue effacée.
select count(*) as codes_restants from private.review_codes where lang = 'ar';
select count(*) as relectures_restantes from private.reviews r join private.review_codes c on c.id = r.code_id where c.lang = 'ar';
