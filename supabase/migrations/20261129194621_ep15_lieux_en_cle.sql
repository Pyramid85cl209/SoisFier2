-- APPLIQUÉE le 29/11/2026 ; à rejouer à J+7 (6/12)
-- EP-15 (DT04-15, R13-04, ADR-62) : le lieu d'une routine devient une clé (bedroom, bathroom, kitchen, living, hallway, outside, school), traduite à l'affichage.
-- À APPLIQUER JUSTE APRÈS LA PUBLICATION de la version (la v33 en ligne affiche la clé brute), puis À REJOUER À J+7 (sans effet sur les clés) pour les lieux écrits en v33 entre-temps.
-- Aucune suppression ; les valeurs inconnues (texte libre ancien) restent telles quelles. Compatible avec l'application en ligne : la v33 affiche une clé brute et la garde dans son formulaire, d'où le moment.
update public.routines r
set place = k.key
from (values
  ('Chambre','bedroom'),('Bedroom','bedroom'),('غرفة النوم','bedroom'),
  ('Salle de bain','bathroom'),('Bathroom','bathroom'),('الحمّام','bathroom'),
  ('Cuisine','kitchen'),('Kitchen','kitchen'),('المطبخ','kitchen'),
  ('Salon','living'),('Living room','living'),('غرفة الجلوس','living'),
  ('Entrée','hallway'),('Hallway','hallway'),('المدخل','hallway'),
  ('Dehors','outside'),('Outside','outside'),('في الخارج','outside'),
  ('École','school'),('School','school'),('المدرسة','school')
) as k(txt, key)
where r.place = k.txt;
