// Avant le premier affichage, comme sur kayzen-lyon.com (script initial d'index.html) :
// thème (clair par défaut, sombre seulement s'il a été choisi) et réglages
// d'accessibilité (taille du texte, contraste renforcé, police lisible, noir OLED).
// Clés et classes partagées avec web/site.ts et le tableau de bord (dashboard/src/a11y.ts).
(function () {
  var racine = document.documentElement;
  try {
    if (localStorage.getItem("sillage-theme") === "sombre") {
      racine.classList.add("dark");
      racine.style.colorScheme = "dark";
    }
  } catch (e) {}
  try {
    var a11y = JSON.parse(localStorage.getItem("sillage-a11y") || "null");
    if (a11y) {
      var tailles = ["100%", "112%", "125%"];
      if (a11y.fontSize > 0 && tailles[a11y.fontSize]) racine.style.fontSize = tailles[a11y.fontSize];
      if (a11y.highContrast) racine.classList.add("high-contrast");
      if (a11y.dyslexicFont) racine.classList.add("dyslexic-font");
      if (a11y.oled) racine.classList.add("oled");
    }
  } catch (e) {}
})();
