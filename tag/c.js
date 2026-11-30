/* Sillage — module facultatif : comportement sur la page.
   <script defer src="https://VOTRE-WORKER/s.js"></script>
   <script defer src="https://VOTRE-WORKER/c.js"></script>  (après s.js)

   Passe par la balise s.js, donc suit ses règles : rien avec Global Privacy Control,
   après un refus, dans un navigateur piloté, ni avant le consentement en mode
   « avec consentement ». Ne lit jamais ce qui est saisi dans un champ.

   Relève :
   - les clics sur les liens internes (page de destination) ;
   - la position des clics, pour la carte des clics : pourcentage de la largeur de
     la fenêtre et hauteur dans la page, arrondis, et le type d'écran ;
   - les clics répétés (trois clics en moins d'une seconde au même endroit) ;
   - les clics sans effet (élément qui a l'air cliquable et ne réagit pas) ;
   - la lecture des vidéos <video> : début, 25, 50, 75 et 100 % ;
   - les copies de texte (leur nombre, jamais le texte), les impressions et les
     partages par le bouton de partage du navigateur. */
(function () {
  var w = window, d = document;

  function evenement(type, cible) {
    if (w.sillage && w.sillage.evenement) w.sillage.evenement(type, cible);
  }
  /** Nom lisible d'un élément : balise et texte visible court, jamais une valeur saisie. */
  function nom(el) {
    var t = el.tagName.toLowerCase();
    var texte = /^(input|textarea|select)$/.test(t) ? el.getAttribute("name") || el.type : el.getAttribute("aria-label") || el.getAttribute("alt") || el.textContent || "";
    return (t + " " + String(texte).replace(/\s+/g, " ").trim()).slice(0, 60);
  }
  var INTERACTIF = "a,button,input,select,textarea,label,summary,[role=button],[role=link],[onclick],[tabindex]";

  var recents = [];
  d.addEventListener("click", function (e) {
    var el = e.target;
    if (!el || !el.closest) return;
    var lien = el.closest("a[href]");
    if (lien) {
      var u;
      try { u = new URL(lien.getAttribute("href"), location.href); } catch (x) { u = null; }
      if (u && u.host === location.host && /^https?:$/.test(u.protocol) && u.pathname !== location.pathname) evenement("lien", u.pathname);
    }

    // Carte des clics : x en % de la largeur, y en pixels depuis le haut de la page (par 10).
    var largeur = d.documentElement.clientWidth || w.innerWidth || 1;
    var x = Math.min(100, Math.max(0, Math.round((e.clientX / largeur) * 100)));
    var y = Math.max(0, Math.round((e.clientY + (w.scrollY || 0)) / 10) * 10);
    evenement("clic", x + "," + y + "," + (largeur < 768 ? "m" : "o"));

    // Clics répétés : trois clics en moins d'une seconde dans un rayon de 30 pixels.
    var maintenant = Date.now();
    recents = recents.filter(function (c) { return maintenant - c.t < 1000 && Math.abs(c.x - e.clientX) < 30 && Math.abs(c.y - e.clientY) < 30; });
    recents.push({ t: maintenant, x: e.clientX, y: e.clientY });
    if (recents.length === 3) { evenement("rage", nom(el)); recents = []; }

    // Clic sans effet : élément au curseur de main, qui n'est pas un contrôle, et après
    // lequel ni la page ni l'adresse ne changent pendant 800 ms.
    if (el.closest(INTERACTIF) || !w.getComputedStyle || w.getComputedStyle(el).cursor !== "pointer" || !w.MutationObserver) return;
    var adresse = location.href, change = false;
    var obs = new MutationObserver(function () { change = true; });
    obs.observe(d.body, { childList: true, subtree: true, attributes: true, characterData: true });
    setTimeout(function () {
      obs.disconnect();
      if (!change && location.href === adresse) evenement("mort", nom(el));
    }, 800);
  }, true);

  // Vidéos : les événements des médias ne remontent pas, mais passent par la capture.
  function video(e) {
    var v = e.target;
    if (!v || v.tagName !== "VIDEO" || !v.duration) return;
    var source = v.getAttribute("title") || v.getAttribute("aria-label") || (v.currentSrc || "").split("/").pop().split("?")[0] || "video";
    var vus = v.sillageVus || (v.sillageVus = {});
    var part = e.type === "ended" ? 100 : Math.floor(((v.currentTime / v.duration) * 100) / 25) * 25;
    var paliers = e.type === "play" ? [0] : [25, 50, 75, 100].filter(function (p) { return p <= part; });
    paliers.forEach(function (p) {
      if (vus[p]) return;
      vus[p] = 1;
      evenement("video", source.slice(0, 80) + " · " + p);
    });
  }
  ["play", "timeupdate", "ended"].forEach(function (t) { d.addEventListener(t, video, true); });

  d.addEventListener("copy", function () { evenement("copie"); });
  w.addEventListener("beforeprint", function () { evenement("impression"); });
  var n = navigator;
  if (n.share) {
    var partager = n.share.bind(n);
    n.share = function (donnees) {
      evenement("partage", donnees && donnees.url ? String(donnees.url).split("?")[0] : "");
      return partager(donnees);
    };
  }
})();
