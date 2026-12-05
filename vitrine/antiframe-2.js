// EP-19 v37.1 (ADR-81, remplace antiframe.js) : la page reste masquée (antiframe-2.css) tant qu'elle n'est pas au premier niveau.
// Une erreur sur window.top (cadre d'une autre origine) laisse la page masquée.
var ok = false; try { ok = window.top === window.self; } catch (e) {} if (ok) document.documentElement.classList.add("sf-top");
