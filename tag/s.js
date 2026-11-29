/* Sillage — balise de mesure d'audience sans cookie.
   <script defer src="https://VOTRE-WORKER/s.js"></script>

   Envoie, pour chaque page : l'adresse de la page, le site de provenance et la
   campagne (utm_*) ; à la sortie, le temps de lecture actif (page visible) et
   la part de la page parcourue. Enregistre aussi, sans aucune valeur saisie :
   clics sortants, téléchargements, formulaires envoyés, clics sur un numéro de
   téléphone ou une adresse e-mail, et les objectifs marqués data-sillage="nom"
   (ou appelés par sillage.objectif("nom")).

   Ne dépose rien sur l'appareil, sauf un refus. N'envoie rien si le navigateur
   émet Global Privacy Control, s'il est piloté par un robot (navigator.webdriver),
   ou si la mesure a été refusée : sillage.refuser() / sillage.accepter() /
   sillage.refuse. Ajouter ?sillage=exclure à une adresse du site écarte cet
   appareil (?sillage=inclure le réintègre). */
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
  function visible() { return d.visibilityState !== "hidden"; }

  var page = "", lu = 0, depuis = 0, vu = 0;

  // Temps de lecture : seulement quand la page est visible.
  function compter() { if (depuis) { lu += Date.now() - depuis; depuis = 0; } }
  function sortie() { if (page) envoyer({ p: page, d: Math.round(lu / 1000), s: vu }); }
  function mesurer() {
    var h = d.documentElement, total = h ? h.scrollHeight : 0;
    var part = total ? Math.round(Math.min(1, ((w.scrollY || 0) + (w.innerHeight || 0)) / total) * 100) : 100;
    if (part > vu) vu = part;
  }

  function vue() {
    if (location.pathname === page) return;
    compter();
    sortie();
    page = location.pathname;
    lu = 0;
    vu = 0;
    depuis = visible() ? Date.now() : 0;
    mesurer();
    var s = new URLSearchParams(location.search), c = [];
    ["utm_source", "utm_medium", "utm_campaign"].forEach(function (k) { if (s.get(k)) c.push(s.get(k)); });
    envoyer({ p: page, r: d.referrer, c: c.join(" / ") || undefined });
  }

  function evenement(type, cible) { envoyer({ p: page, e: type, t: cible ? String(cible).slice(0, 100) : undefined }); }

  d.addEventListener("visibilitychange", function () {
    if (visible()) depuis = Date.now();
    else { compter(); sortie(); }
  });
  w.addEventListener("scroll", mesurer, { passive: true });

  d.addEventListener("click", function (e) {
    var el = e.target && e.target.closest ? e.target.closest("a,[data-sillage]") : null;
    if (!el) return;
    var nom = el.getAttribute("data-sillage");
    if (nom) return evenement("objectif", nom);
    var u;
    try { u = new URL(el.getAttribute("href") || "", location.href); } catch (x) { return; }
    if (u.protocol === "tel:") evenement("telephone");
    else if (u.protocol === "mailto:") evenement("email");
    else if (el.hasAttribute("download") || /\.(pdf|zip|rar|7z|docx?|xlsx?|pptx?|odt|ods|odp|csv|txt|mp3|mp4|mov|dmg|exe|msi|apk)$/i.test(u.pathname))
      evenement("telechargement", u.pathname.split("/").pop());
    else if (/^https?:$/.test(u.protocol) && u.host !== location.host) evenement("sortant", u.host);
  }, true);

  // Formulaire envoyé : son nom seulement, jamais ce qui a été saisi.
  d.addEventListener("submit", function (e) {
    var f = e.target, action;
    try { action = new URL(f.getAttribute("action") || "", location.href).pathname; } catch (x) { action = ""; }
    evenement("formulaire", f.getAttribute("data-sillage") || f.id || f.getAttribute("name") || action);
  }, true);

  // Sites à une seule page (React, Vue…) : chaque changement d'adresse compte.
  var push = history.pushState;
  history.pushState = function () { push.apply(this, arguments); vue(); };
  w.addEventListener("popstate", vue);

  w.sillage = {
    get refuse() { return refuse(); },
    refuser: function () { if (ls) ls.setItem(CLE, "1"); },
    accepter: function () { if (ls) ls.removeItem(CLE); },
    objectif: function (nom) { evenement("objectif", nom); },
  };
  vue();
})();
