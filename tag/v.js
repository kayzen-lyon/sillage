/* Sillage — module facultatif : performances (Web Vitals) et erreurs JavaScript.
   <script defer src="https://VOTRE-WORKER/v.js"></script>  (en plus de s.js)

   À la sortie de la page, envoie le LCP (affichage du plus grand élément), l'INP
   (réactivité au clic) et le CLS (stabilité de la mise en page), mesurés par le
   navigateur. Envoie aussi les 5 premières erreurs JavaScript de la page (leur
   message, coupé à 100 caractères). Mêmes règles que la balise : rien avec
   Global Privacy Control, après un refus, ou dans un navigateur piloté. */
(function () {
  var script = document.currentScript;
  if (!script) return;
  var point = new URL("/api/collect", script.src).href;
  var n = navigator, d = document;

  function autorise() {
    try { if (localStorage.getItem("sillage-refus")) return false; } catch (e) { /* stockage indisponible */ }
    return !n.webdriver && !n.globalPrivacyControl && !!n.sendBeacon;
  }
  function envoyer(o) { if (autorise()) n.sendBeacon(point, JSON.stringify(o)); }
  function observer(type, f, options) {
    try {
      var o = { type: type, buffered: true };
      for (var k in options) o[k] = options[k];
      new PerformanceObserver(function (liste) { liste.getEntries().forEach(f); }).observe(o);
    } catch (e) { /* mesure non prise en charge par ce navigateur */ }
  }

  var lcp = 0, cls = 0, inp = 0, envoye = false;
  observer("largest-contentful-paint", function (e) { lcp = e.startTime; });
  observer("layout-shift", function (e) { if (!e.hadRecentInput) cls += e.value; });
  observer("event", function (e) { if (e.interactionId && e.duration > inp) inp = e.duration; }, { durationThreshold: 40 });

  d.addEventListener("visibilitychange", function () {
    if (d.visibilityState !== "hidden" || envoye || !lcp) return;
    envoye = true;
    envoyer({ p: location.pathname, v: { lcp: Math.round(lcp), inp: Math.round(inp), cls: Math.round(cls * 1000) / 1000 } });
  });

  var erreurs = 0;
  window.addEventListener("error", function (e) {
    if (erreurs++ < 5) envoyer({ p: location.pathname, e: "erreur", t: String(e.message || "Erreur").slice(0, 100) });
  });
})();
