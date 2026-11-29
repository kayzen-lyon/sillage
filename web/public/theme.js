// Thème avant le premier affichage (clair par défaut, sombre si choisi) : pas de flash.
try { if (localStorage.getItem("sillage-theme") === "sombre") document.documentElement.classList.add("dark"); } catch (e) {}
