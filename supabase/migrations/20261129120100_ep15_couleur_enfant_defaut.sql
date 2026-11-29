-- EP-15 (DEC-29, F03-02 CA4) : défaut de children.color aligné sur le premier code de l'application (COLORS[0]) ; aucune donnée modifiée (la grille écrit toujours un des 6 codes).
-- Compatible avec l'application en ligne : elle écrit toujours la couleur ; aucune ligne existante ne change.
alter table public.children alter column color set default '#2E8B57';
