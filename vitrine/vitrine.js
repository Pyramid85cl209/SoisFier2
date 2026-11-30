// Ferme le menu de langue au clic à l'extérieur
document.addEventListener("click", e => { const m = document.querySelector(".lang-menu"); if (m && m.open && !m.contains(e.target)) m.open = false; });
