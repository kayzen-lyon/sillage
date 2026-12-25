// Comportements du site vitrine : thème, menu mobile, lien actif, ombre de l'en-tête.
import "./styles.css";
import "./vitrine.css";

const racine = document.documentElement;
// Textes produits par ce script, dans la langue de la page (<html lang>).
const EN = racine.lang === "en";
const T = EN
  ? { ouvrirMenu: "Open the navigation menu", fermerMenu: "Close the menu", tailles: ["Normal", "Large", "Extra large"], copie: "Copied", refuse: "You have opted out of audience statistics on this browser.", actif: "Audience statistics are active on this browser.", accepter: "Accept statistics again", refuser: "Opt out of audience statistics" }
  : { ouvrirMenu: "Ouvrir le menu de navigation", fermerMenu: "Fermer le menu", tailles: ["Normal", "Grand", "Très grand"], copie: "Copié", refuse: "Vous avez refusé les statistiques de fréquentation sur ce navigateur.", actif: "Les statistiques de fréquentation sont actives sur ce navigateur.", accepter: "Accepter de nouveau les statistiques", refuser: "Refuser les statistiques de fréquentation" };
const bascule = document.querySelector<HTMLButtonElement>("[data-theme-bascule]");

function afficherTheme() {
  const sombre = racine.classList.contains("dark");
  bascule?.setAttribute("aria-pressed", String(sombre));
  bascule?.querySelector("[data-icone-lune]")?.classList.toggle("hidden", sombre);
  bascule?.querySelector("[data-icone-soleil]")?.classList.toggle("hidden", !sombre);
}
bascule?.addEventListener("click", () => {
  const sombre = racine.classList.toggle("dark");
  try {
    localStorage.setItem("sillage-theme", sombre ? "sombre" : "clair");
  } catch {
    /* stockage indisponible : le choix vaut pour cette page */
  }
  document.documentElement.style.colorScheme = sombre ? "dark" : "light";
  afficherTheme();
  afficherA11y();
});
afficherTheme();

const menu = document.getElementById("menu-mobile");
const boutonMenu = document.querySelector<HTMLButtonElement>("[data-menu-bascule]");
const fermerMenu = () => {
  menu?.classList.add("hidden");
  boutonMenu?.setAttribute("aria-expanded", "false");
  boutonMenu?.setAttribute("aria-label", T.ouvrirMenu);
};
boutonMenu?.addEventListener("click", () => {
  const ouvert = menu?.classList.toggle("hidden") === false;
  boutonMenu.setAttribute("aria-expanded", String(ouvert));
  boutonMenu.setAttribute("aria-label", ouvert ? T.fermerMenu : T.ouvrirMenu);
});
document.addEventListener("keydown", (e) => {
  // Échap ferme le menu ouvert et rend le focus à son bouton (sinon il se perd sur le corps de la page).
  if (e.key === "Escape" && menu && !menu.classList.contains("hidden")) {
    fermerMenu();
    boutonMenu?.focus();
  }
});

// ── Carte de contact numérique (DigitalContactCard de kayzen-lyon.com) ─────────
// <dialog> natif : focus piégé, Échap et retour du focus au bouton par le navigateur.
const carte = document.querySelector<HTMLDialogElement>("[data-carte]");
document.querySelector("[data-carte-ouvrir]")?.addEventListener("click", () => carte?.showModal());
carte?.querySelector("[data-carte-fermer]")?.addEventListener("click", () => carte.close());
// Un clic sur le fond (le dialogue lui-même, hors de la carte) ferme.
carte?.addEventListener("click", (e) => {
  if (e.target === carte) carte.close();
});
for (const b of carte?.querySelectorAll<HTMLButtonElement>("[data-carte-panneau]") ?? []) {
  b.addEventListener("click", () => {
    for (const autre of carte?.querySelectorAll<HTMLButtonElement>("[data-carte-panneau]") ?? []) {
      const actif = autre === b;
      autre.setAttribute("aria-pressed", String(actif));
      autre.classList.toggle("vcard-tab--active", actif);
      autre.classList.toggle("vcard-tab--idle", !actif);
    }
    const qr = carte?.querySelector<HTMLImageElement>("[data-carte-qr]");
    if (qr) {
      qr.src = b.dataset.qr ?? qr.src;
      qr.alt = (qr.dataset.alt ?? "") + (b.dataset.libelle ?? "");
    }
    const lien = carte?.querySelector<HTMLAnchorElement>("[data-carte-lien]");
    if (lien) lien.href = b.dataset.cible ?? lien.href;
    const texte = carte?.querySelector("[data-carte-texte]");
    if (texte) texte.textContent = b.dataset.texte ?? "";
  });
}

// ── Sélecteur de langue (LanguageSwitcher de kayzen-lyon.com) ──────────────────
// Flèches haut et bas dans la liste, Échap ferme et rend le focus, clic dehors ferme.
const zoneLangue = document.querySelector<HTMLElement>("[data-langue]");
const boutonLangue = zoneLangue?.querySelector<HTMLButtonElement>("button");
const menuLangue = document.getElementById("menu-langue");
const choixLangue = () => Array.from(menuLangue?.querySelectorAll<HTMLAnchorElement>("[role='menuitem']") ?? []);
function ouvrirLangue(ouvert: boolean, rendreFocus = false) {
  if (!menuLangue || !boutonLangue) return;
  menuLangue.hidden = !ouvert;
  boutonLangue.setAttribute("aria-expanded", String(ouvert));
  if (ouvert) choixLangue()[0]?.focus();
  else if (rendreFocus) boutonLangue.focus();
}
boutonLangue?.addEventListener("click", () => ouvrirLangue(menuLangue?.hidden ?? false));
zoneLangue?.addEventListener("keydown", (e) => {
  if (!menuLangue || menuLangue.hidden) return;
  if (e.key === "Escape") {
    ouvrirLangue(false, true);
    return;
  }
  if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
  e.preventDefault();
  const items = choixLangue();
  const i = items.indexOf(document.activeElement as HTMLAnchorElement);
  items[(i + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length]?.focus();
});
zoneLangue?.addEventListener("focusout", (e) => {
  const suivant = e.relatedTarget as Node | null;
  if (suivant && !zoneLangue.contains(suivant)) ouvrirLangue(false);
});
document.addEventListener("mousedown", (e) => {
  if (zoneLangue && !zoneLangue.contains(e.target as Node)) ouvrirLangue(false);
});
// Le choix fait ici vaut aussi pour le tableau de bord (même clé que dashboard/src/i18n.ts).
for (const a of choixLangue()) {
  a.addEventListener("click", () => {
    try {
      localStorage.setItem("sillage-langue", a.dataset.langueChoix ?? "fr");
    } catch {
      /* stockage indisponible : le lien suffit */
    }
  });
}

for (const lien of document.querySelectorAll<HTMLAnchorElement>("[data-nav]")) {
  if (location.pathname.startsWith(new URL(lien.href).pathname)) {
    lien.setAttribute("aria-current", "page");
    lien.classList.add("text-primary", "border-primary");
    lien.classList.remove("text-foreground", "border-transparent");
  }
}

// Ombre de l'en-tête dès que le haut de page n'est plus visible (sans écouter le défilement).
const entete = document.querySelector("[data-entete]");
const repere = document.createElement("div");
repere.setAttribute("aria-hidden", "true");
repere.style.cssText = "position:absolute;top:0;height:16px;width:1px";
document.body.prepend(repere);
// Comme sur kayzen-lyon.com : un filet de 1 px, jamais de halo, seulement quand du contenu passe dessous.
new IntersectionObserver(([e]) => {
  entete?.classList.toggle("border-border", !e.isIntersecting);
  entete?.classList.toggle("border-transparent", e.isIntersecting);
}).observe(repere);

// ── En-tête intelligent, méga-menu, retour en haut, bandeau (Header, MegaMenu, ScrollToTop, TopBanner de kayzen-lyon.com) ──
const enteteFixe = document.querySelector<HTMLElement>("[data-entete]");
const zoneMega = document.querySelector<HTMLElement>("[data-mega-zone]");
const declencheur = document.querySelector<HTMLAnchorElement>("[data-mega-declencheur]");
const panneauMega = document.querySelector<HTMLElement>("[data-mega]");
const megaOuvert = () => panneauMega?.hidden === false;
let minuteurMega: number | undefined;
function ouvrirMega(ouvert: boolean) {
  if (!panneauMega || !declencheur) return;
  panneauMega.hidden = !ouvert;
  declencheur.setAttribute("aria-expanded", String(ouvert));
  declencheur.querySelector("[data-mega-chevron]")?.classList.toggle("rotate-180", ouvert);
  if (ouvert) enteteFixe?.setAttribute("data-masque", "false");
}
const survolMega = () => {
  window.clearTimeout(minuteurMega);
  ouvrirMega(true);
};
const sortieMega = () => {
  minuteurMega = window.setTimeout(() => ouvrirMega(false), 200);
};
zoneMega?.addEventListener("mouseenter", survolMega);
zoneMega?.addEventListener("mouseleave", sortieMega);
panneauMega?.addEventListener("mouseenter", survolMega);
panneauMega?.addEventListener("mouseleave", sortieMega);
// Flèche bas ou Entrée sur le lien : le panneau s'ouvre et le focus y entre ; Échap ferme et rend le focus.
declencheur?.addEventListener("keydown", (e) => {
  if (e.key === "ArrowDown" || (e.key === "Enter" && !megaOuvert())) {
    e.preventDefault();
    ouvrirMega(true);
    panneauMega?.querySelector<HTMLElement>("a")?.focus();
  }
});
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape" || !megaOuvert()) return;
  const dedans = panneauMega?.contains(document.activeElement);
  ouvrirMega(false);
  if (dedans) declencheur?.focus();
});
// Le panneau se ferme quand le focus quitte l'en-tête (pas de panneau oublié derrière la tabulation).
enteteFixe?.addEventListener("focusout", (e) => {
  const suivant = e.relatedTarget as Node | null;
  if (suivant && !enteteFixe.contains(suivant)) ouvrirMega(false);
});
// Aperçu : le lien survolé ou ciblé au clavier remplace l'image, le titre et la description.
const apercu = document.querySelector<HTMLElement>("[data-apercu]");
let minuteurApercu: number | undefined;
function montrerApercu(lien: HTMLElement) {
  if (!apercu) return;
  const img = apercu.querySelector<HTMLImageElement>("[data-apercu-image]");
  const nouvelle = lien.dataset.apercuImage ?? "";
  const logo = nouvelle.endsWith("/kayzen/logo.webp");
  if (img && nouvelle && !img.src.endsWith(nouvelle)) img.src = nouvelle;
  img?.classList.toggle("object-contain", logo);
  img?.classList.toggle("p-10", logo);
  img?.classList.toggle("object-cover", !logo);
  img?.classList.toggle("object-top", !logo);
  const titre = apercu.querySelector("[data-apercu-titre]");
  const desc = apercu.querySelector("[data-apercu-desc]");
  if (titre) titre.textContent = lien.dataset.apercuTitre ?? "";
  if (desc) desc.textContent = lien.dataset.apercuDesc ?? "";
  apercu.classList.remove("mega-apercu-entree");
  void apercu.offsetWidth;
  apercu.classList.add("mega-apercu-entree");
}
for (const lien of panneauMega?.querySelectorAll<HTMLElement>("[data-mega-lien]") ?? []) {
  // Court délai au survol : traverser la liste en diagonale ne rejoue pas chaque aperçu croisé. Le clavier est immédiat.
  lien.addEventListener("mouseenter", () => {
    window.clearTimeout(minuteurApercu);
    minuteurApercu = window.setTimeout(() => montrerApercu(lien), 90);
  });
  lien.addEventListener("focus", () => {
    window.clearTimeout(minuteurApercu);
    montrerApercu(lien);
  });
}

// Repli au défilement : 8 px de mouvement pour filtrer les tremblements, 96 px depuis le haut avant d'autoriser
// le repli, deux lectures consécutives vers le bas ; le retour est immédiat. Jamais replié si un menu est ouvert
// ou si le focus clavier est dans l'en-tête.
{
  const DELTA = 8;
  const ZONE_HAUT = 96;
  let dernierY = window.scrollY;
  let descentes = 0;
  let enAttente = false;
  const menuMobileOuvert = () => menu?.classList.contains("hidden") === false;
  const surDefilement = () => {
    if (enAttente) return;
    enAttente = true;
    requestAnimationFrame(() => {
      const y = window.scrollY;
      const delta = y - dernierY;
      if (y <= ZONE_HAUT) {
        descentes = 0;
        enteteFixe?.setAttribute("data-masque", "false");
      } else if (delta > DELTA) {
        descentes += 1;
        if (descentes >= 2 && !megaOuvert() && !menuMobileOuvert() && !enteteFixe?.contains(document.activeElement)) enteteFixe?.setAttribute("data-masque", "true");
      } else if (delta < -DELTA) {
        descentes = 0;
        enteteFixe?.setAttribute("data-masque", "false");
      }
      dernierY = y;
      enAttente = false;
    });
  };
  window.addEventListener("scroll", surDefilement, { passive: true });
  enteteFixe?.addEventListener("focusin", () => enteteFixe.setAttribute("data-masque", "false"));
}

// Retour en haut : visible après 600 px, anneau qui se remplit avec la lecture, focus rendu au contenu.
const haut = document.querySelector<HTMLButtonElement>("[data-haut]");
const anneau = document.querySelector<SVGCircleElement>("[data-haut-anneau]");
if (haut) {
  const CIRCONFERENCE = 2 * Math.PI * 20;
  let enAttente = false;
  const majHaut = () => {
    if (enAttente) return;
    enAttente = true;
    requestAnimationFrame(() => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const part = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
      anneau?.setAttribute("stroke-dashoffset", String(CIRCONFERENCE * (1 - part)));
      const visible = window.scrollY > 600;
      haut.dataset.visible = String(visible);
      haut.tabIndex = visible ? 0 : -1;
      haut.setAttribute("aria-hidden", String(!visible));
      enAttente = false;
    });
  };
  window.addEventListener("scroll", majHaut, { passive: true });
  window.addEventListener("resize", majHaut, { passive: true });
  majHaut();
  haut.addEventListener("click", () => {
    const doux = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: doux ? "smooth" : "auto" });
    const contenu = document.getElementById("contenu");
    if (contenu) {
      contenu.setAttribute("tabindex", "-1");
      contenu.focus({ preventScroll: true });
    }
  });
}

// Remise de fin d'année du bandeau : elle disparaît seule à la date de fin (le HTML garde l'état du dernier déploiement).
for (const promo of document.querySelectorAll<HTMLElement>("[data-promo-fin]")) {
  if (Date.now() >= Date.parse(promo.dataset.promoFin ?? "")) promo.remove();
}

// ── Options d'accessibilité (AccessibilityToggle de kayzen-lyon.com) ──────────
// Mêmes clés et classes que public/theme.js, qui les applique avant l'affichage.
type A11y = { fontSize: number; highContrast: boolean; dyslexicFont: boolean; oled: boolean };
const CLE_A11Y = "sillage-a11y";
const A11Y_DEFAUT: A11y = { fontSize: 0, highContrast: false, dyslexicFont: false, oled: false };
const TAILLES = ["100%", "112%", "125%"];
const LIBELLES_TAILLE = T.tailles;
function lireA11y(): A11y {
  try {
    return { ...A11Y_DEFAUT, ...JSON.parse(localStorage.getItem(CLE_A11Y) ?? "{}") };
  } catch {
    return { ...A11Y_DEFAUT };
  }
}
let a11y = lireA11y();
const zoneA11y = document.querySelector<HTMLElement>("[data-a11y]");
const boutonA11y = document.getElementById("a11y-bouton");
const panneauA11y = document.getElementById("a11y-panneau");

function afficherA11y() {
  const racine = document.documentElement;
  racine.style.fontSize = TAILLES[a11y.fontSize] ?? "100%";
  racine.classList.toggle("high-contrast", a11y.highContrast);
  racine.classList.toggle("dyslexic-font", a11y.dyslexicFont);
  racine.classList.toggle("oled", a11y.oled);
  const sombre = racine.classList.contains("dark");
  const valeur = zoneA11y?.querySelector("[data-a11y-taille-valeur]");
  if (valeur) valeur.textContent = LIBELLES_TAILLE[a11y.fontSize] ?? "Normal";
  for (const b of zoneA11y?.querySelectorAll<HTMLButtonElement>("[data-a11y-taille]") ?? []) {
    b.disabled = Number(b.dataset.a11yTaille) < 0 ? a11y.fontSize === 0 : a11y.fontSize === 2;
  }
  for (const b of zoneA11y?.querySelectorAll<HTMLButtonElement>("[data-a11y-option]") ?? []) {
    const cle = b.dataset.a11yOption as keyof A11y;
    const oled = cle === "oled";
    // Le noir pur n'agit qu'en thème sombre : ailleurs le bouton est désactivé.
    b.disabled = oled && !sombre;
    b.setAttribute("aria-pressed", String(!!a11y[cle] && !(oled && !sombre)));
    if (oled) {
      if (sombre) b.removeAttribute("aria-describedby");
      else b.setAttribute("aria-describedby", "a11y-oled-indice");
      document.getElementById("a11y-oled-indice")?.classList.toggle("hidden", sombre);
    }
  }
}
function changerA11y(nouveau: A11y) {
  a11y = nouveau;
  try {
    localStorage.setItem(CLE_A11Y, JSON.stringify(a11y));
  } catch {
    /* stockage indisponible : le réglage vaut pour cette page */
  }
  afficherA11y();
}
function ouvrirA11y(ouvert: boolean) {
  if (!panneauA11y || !boutonA11y) return;
  panneauA11y.hidden = !ouvert;
  boutonA11y.setAttribute("aria-expanded", String(ouvert));
}
boutonA11y?.addEventListener("click", () => ouvrirA11y(panneauA11y?.hidden ?? false));
zoneA11y?.addEventListener("click", (e) => {
  const cible = (e.target as HTMLElement).closest<HTMLButtonElement>("button");
  if (!cible) return;
  if (cible.dataset.a11yTaille) changerA11y({ ...a11y, fontSize: Math.min(2, Math.max(0, a11y.fontSize + Number(cible.dataset.a11yTaille))) });
  else if (cible.dataset.a11yOption) {
    const cle = cible.dataset.a11yOption as "highContrast" | "dyslexicFont" | "oled";
    changerA11y({ ...a11y, [cle]: !a11y[cle] });
  } else if (cible.hasAttribute("data-a11y-reinitialiser")) changerA11y({ ...A11Y_DEFAUT });
});
// Échap ferme et rend le focus au bouton ; un clic hors du panneau le ferme.
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && panneauA11y && !panneauA11y.hidden) {
    ouvrirA11y(false);
    boutonA11y?.focus();
  }
});
document.addEventListener("mousedown", (e) => {
  if (zoneA11y && !zoneA11y.contains(e.target as Node)) ouvrirA11y(false);
});
afficherA11y();

// Révélations du kit KAYZEN : un groupe déjà visible au chargement n'est jamais masqué.
if ("IntersectionObserver" in window) {
  const io = new IntersectionObserver(
    (entrees) => {
      for (const e of entrees) {
        if (!e.isIntersecting) continue;
        (e.target as HTMLElement).dataset.inview = "true";
        io.unobserve(e.target);
      }
    },
    { rootMargin: "0px 0px -6% 0px" },
  );
  for (const el of document.querySelectorAll<HTMLElement>("[data-reveal]")) {
    // Déjà à l'écran au chargement : jamais masqué, mais ses faisceaux jouent quand même.
    if (el.getBoundingClientRect().top < innerHeight) {
      if (el.querySelector(".faisceau")) el.dataset.inview = "true";
      continue;
    }
    el.dataset.inview = "false";
    io.observe(el);
  }
}

// Boutons « Copier » des extraits de code.
for (const b of document.querySelectorAll<HTMLButtonElement>("[data-copier]")) {
  b.addEventListener("click", async () => {
    const cible = document.getElementById(b.dataset.copier ?? "");
    if (!cible) return;
    await navigator.clipboard.writeText(cible.textContent ?? "");
    const avant = b.textContent;
    b.textContent = T.copie;
    setTimeout(() => (b.textContent = avant), 1600);
  });
}

// Bouton d'opposition de la page confidentialité (window.sillage vient de /s.js).
const etat = document.getElementById("sillage-etat");
const boutonRefus = document.getElementById("sillage-bouton");
type Balise = { refuse: boolean; refuser: () => void; accepter: () => void };
const balise = () => (window as unknown as { sillage?: Balise }).sillage;
function afficherRefus() {
  const refuse = !!balise()?.refuse;
  if (etat) etat.textContent = refuse ? T.refuse : T.actif;
  if (boutonRefus) boutonRefus.textContent = refuse ? T.accepter : T.refuser;
}
boutonRefus?.addEventListener("click", () => {
  const b = balise();
  if (!b) return;
  if (b.refuse) b.accepter();
  else b.refuser();
  afficherRefus();
});
window.addEventListener("load", afficherRefus);

// ── Formulaire de contact (/contact/) ─────────────────────────────────────────
// Sans JavaScript, le formulaire s'envoie normalement et le serveur redirige ici
// avec ?envoye=1 ou ?erreur=1. Avec JavaScript : envoi en JSON, message en place.
const formulaire = document.querySelector<HTMLFormElement>("[data-contact]");
if (formulaire) {
  const succes = document.querySelector<HTMLElement>("[data-contact-succes]");
  const echec = document.querySelector<HTMLElement>("[data-contact-erreur]");
  const affiche = formulaire.querySelector<HTMLInputElement>("[data-contact-affiche]");
  if (affiche) affiche.value = String(Date.now());
  const objet = new URLSearchParams(location.search).get("objet");
  const choix = formulaire.querySelector<HTMLSelectElement>("select[name='objet']");
  if (objet && choix && [...choix.options].some((o) => o.value === objet)) choix.value = objet;
  const montrer = (ok: boolean, texte?: string) => {
    succes?.classList.toggle("hidden", !ok);
    echec?.classList.toggle("hidden", ok);
    if (!ok && echec && texte) echec.textContent = texte;
  };
  const etat = new URLSearchParams(location.search);
  if (etat.has("envoye")) montrer(true);
  else if (etat.has("erreur")) montrer(false);
  formulaire.addEventListener("submit", async (e) => {
    e.preventDefault();
    let valide = true;
    for (const champ of formulaire.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("input[required], textarea[required]")) {
      const ok = champ.checkValidity();
      champ.setAttribute("aria-invalid", String(!ok));
      if (!ok && valide) champ.focus();
      valide &&= ok;
    }
    if (!valide) return;
    const bouton = formulaire.querySelector<HTMLButtonElement>("[data-contact-envoyer]");
    if (bouton) bouton.disabled = true;
    try {
      const r = await fetch("/api/contact", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(Object.fromEntries(new FormData(formulaire).entries())),
      });
      const corps = (await r.json().catch(() => ({}))) as { erreur?: string };
      if (r.ok) {
        formulaire.reset();
        montrer(true);
        succes?.focus();
      } else montrer(false, corps.erreur);
    } catch {
      montrer(false);
    } finally {
      if (bouton) bouton.disabled = false;
    }
  });
}

// Apparition douce des images paresseuses (vignettes du pied de page) : floues et
// transparentes tant qu'elles ne sont pas arrivées, nettes dès leur chargement.
for (const image of document.querySelectorAll<HTMLImageElement>("img.fondu")) {
  if (image.complete && image.naturalWidth) continue;
  image.classList.add("en-charge");
  const fin = () => image.classList.remove("en-charge");
  image.addEventListener("load", fin, { once: true });
  image.addEventListener("error", fin, { once: true });
}

// Plan d'eau du haut de page (accueil seulement).
const planEau = document.querySelector<HTMLElement>("[data-eau]");
if (planEau) void import("./eau").then((m) => m.eau(planEau));
