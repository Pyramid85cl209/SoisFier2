-- EP-21 (A3, DT02-12, M3) : private.member_label n'est appelée par rien (aucune dépendance, aucune source). Sans cascade : échoue s'il reste une dépendance.
drop function private.member_label(uuid, uuid);
