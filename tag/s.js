/* Sillage — balise de mesure d'audience sans cookie.
   <script defer src="https://VOTRE-WORKER/s.js"></script>

   Envoie, pour chaque page : l'adresse de la page, le site de provenance et la
   campagne (utm_*) ; à la sortie, le temps de lecture actif (page visible) et
   la part de la page parcourue. Enregistre aussi, sans aucune valeur saisie :
   clics sortants, téléchargements, formulaires envoyés, clics sur un numéro de
   téléphone ou une adresse e-mail, et les objectifs marqués data-sillage="nom"
   (ou appelés par sillage.objectif("nom")), les achats : sillage.achat(49.90, "Offre"),
   le terme des recherches internes (?q=, ?s=, ?search=…), les pages introuvables
   (titre « 404 » ou « introuvable », ou sillage.introuvable()) avec la page qui y
   menait, et les formulaires commencés puis quittés sans envoi (leur nom et celui du
   dernier champ touché, jamais son contenu). sillage.evenement(type, cible) sert aux
   modules facultatifs (c.js) et aux types d'événements connus du serveur.

   Ne dépose rien sur l'appareil, sauf un refus. N'envoie rien si le navigateur
   émet Global Privacy Control, s'il est piloté par un robot (navigator.webdriver),
   ou si la mesure a été refusée : sillage.refuser() / sillage.accepter() /
   sillage.refuse. Ajouter ?sillage=exclure à une adresse du site écarte cet
   appareil (?sillage=inclure le réintègre).

   Mode « avec consentement » (facultatif) : data-consentement="requis" sur la
   balise. Rien n'est alors envoyé ni écrit avant sillage.consentir(), à appeler
   par votre bandeau quand le visiteur accepte. Un identifiant aléatoire, valable
   13 mois, relie ensuite ses visites d'un jour à l'autre ; sillage.retirer()
   l'efface et coupe la mesure. */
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

  var requis = script.getAttribute("data-consentement") === "requis", ID = "sillage-id", TREIZE_MOIS = 395 * 864e5;
  function refuse() { return !!(ls && ls.getItem(CLE)); }
  /** Identifiant de consentement encore valable, ou "". */
  function identifiant() {
    var v = ls && ls.getItem(ID), m = v && v.split(".");
    if (m && +m[1] + TREIZE_MOIS > Date.now()) return m[0];
    if (v && ls) ls.removeItem(ID); // expiré : effacé
    return "";
  }
  function actif() { return !n.webdriver && !n.globalPrivacyControl && !refuse() && (!requis || !!identifiant()); }
  function envoyer(o) {
    if (!actif() || !n.sendBeacon) return;
    if (requis) o.i = identifiant();
    n.sendBeacon(point, JSON.stringify(o));
  }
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

  // Formulaires commencés (un champ touché) et pas encore envoyés.
  var entames = {};
  function nomForm(f) {
    var action;
    try { action = new URL(f.getAttribute("action") || "", location.href).pathname; } catch (x) { action = ""; }
    return f.getAttribute("data-sillage") || f.id || f.getAttribute("name") || action;
  }
  function abandons() { for (var k in entames) evenement("abandon", k + " · " + entames[k]); entames = {}; }
  function introuvable() {
    var c;
    try { var u = new URL(d.referrer); c = u.host === location.host ? u.pathname : u.host; } catch (x) { c = ""; }
    evenement("introuvable", c);
  }

  function vue() {
    if (location.pathname === page) return;
    compter();
    sortie();
    abandons();
    page = location.pathname;
    lu = 0;
    vu = 0;
    depuis = visible() ? Date.now() : 0;
    mesurer();
    var s = new URLSearchParams(location.search), c = [];
    ["utm_source", "utm_medium", "utm_campaign"].forEach(function (k) { if (s.get(k)) c.push(s.get(k)); });
    envoyer({ p: page, r: d.referrer, c: c.join(" / ") || undefined });
    var k = ["q", "s", "search", "query", "recherche"].map(function (x) { return s.get(x); }).filter(Boolean)[0];
    if (k) evenement("recherche", k);
    if (d.querySelector("meta[name=sillage-404]") || /\b404\b|introuvable|not found/i.test(d.title)) introuvable();
  }

  function evenement(type, cible, m) { envoyer({ p: page, e: type, t: cible ? String(cible).slice(0, 100) : undefined, m: m }); }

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
    var nom = nomForm(e.target);
    delete entames[nom];
    evenement("formulaire", nom);
  }, true);
  d.addEventListener("focusin", function (e) {
    var el = e.target;
    if (el && el.form && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) entames[nomForm(el.form)] = el.name || el.id || el.type;
  }, true);
  w.addEventListener("pagehide", abandons);

  // Sites à une seule page (React, Vue…) : chaque changement d'adresse compte.
  var push = history.pushState;
  history.pushState = function () { push.apply(this, arguments); vue(); };
  w.addEventListener("popstate", vue);

  w.sillage = {
    get refuse() { return refuse(); },
    refuser: function () { if (ls) ls.setItem(CLE, "1"); },
    accepter: function () { if (ls) ls.removeItem(CLE); },
    objectif: function (nom) { evenement("objectif", nom); },
    introuvable: introuvable,
    evenement: function (type, cible) { evenement(type, cible); },
    achat: function (montant, produit) { if (+montant >= 0) evenement("achat", produit, +montant); },
    consentir: function () {
      if (!requis || !ls || identifiant()) return;
      var a = new Uint8Array(16);
      crypto.getRandomValues(a);
      ls.setItem(ID, Array.prototype.map.call(a, function (x) { return (x + 256).toString(16).slice(1); }).join("") + "." + Date.now());
      page = "";
      vue();
    },
    retirer: function () { if (ls) ls.removeItem(ID); },
  };
  vue();
})();
