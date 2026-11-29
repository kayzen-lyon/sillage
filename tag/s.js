/* Sillage — balise de mesure d'audience sans cookie.
   <script defer src="https://VOTRE-WORKER/s.js"></script>
   Envoie la page, le site de provenance, la campagne (utm_*) et, à la sortie
   de la page, le temps passé. Ne dépose rien sur l'appareil, sauf un refus.
   N'envoie rien si le navigateur émet Global Privacy Control, s'il est piloté
   par un robot (navigator.webdriver), ou si la mesure a été refusée :
     sillage.refuser() / sillage.accepter() / sillage.refuse (booléen)
   Ajouter ?sillage=exclure à une adresse du site écarte cet appareil
   (?sillage=inclure le réintègre) : pratique pour ne pas compter ses propres visites. */
(function () {
  var script = document.currentScript;
  if (!script) return;
  var point = new URL("/api/collect", script.src).href;
  var CLE = "sillage-refus";
  var w = window, d = document, n = navigator, ls;
  try { ls = w.localStorage; } catch (e) { ls = null; }

  var q = new URLSearchParams(location.search).get("sillage");
  if (ls && q === "exclure") ls.setItem(CLE, "1");
  if (ls && q === "inclure") ls.removeItem(CLE);

  function refuse() { return !!(ls && ls.getItem(CLE)); }
  function actif() { return !n.webdriver && !n.globalPrivacyControl && !refuse(); }
  function envoyer(o) { if (actif() && n.sendBeacon) n.sendBeacon(point, JSON.stringify(o)); }

  var page = "", debut = 0;
  function vue() {
    if (location.pathname === page) return;
    page = location.pathname;
    debut = Date.now();
    var s = new URLSearchParams(location.search), c = [];
    ["utm_source", "utm_medium", "utm_campaign"].forEach(function (k) { if (s.get(k)) c.push(s.get(k)); });
    envoyer({ p: page, r: d.referrer, c: c.join(" / ") || undefined });
  }

  d.addEventListener("visibilitychange", function () {
    if (d.visibilityState === "hidden" && page) envoyer({ p: page, d: Math.round((Date.now() - debut) / 1000) });
  });

  // Sites à une seule page (React, Vue…) : chaque changement d'adresse compte.
  var push = history.pushState;
  history.pushState = function () { push.apply(this, arguments); vue(); };
  w.addEventListener("popstate", vue);

  w.sillage = {
    get refuse() { return refuse(); },
    refuser: function () { if (ls) ls.setItem(CLE, "1"); },
    accepter: function () { if (ls) ls.removeItem(CLE); },
  };
  vue();
})();
