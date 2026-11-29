// Comportements du site vitrine : thème, menu mobile, lien actif, ombre de l'en-tête.
import "./styles.css";

const racine = document.documentElement;
const bascule = document.querySelector<HTMLButtonElement>("[data-theme-bascule]");

function afficherTheme() {
  const sombre = racine.classList.contains("dark");
  bascule?.setAttribute("aria-label", sombre ? "Passer en mode clair" : "Passer en mode sombre");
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
  afficherTheme();
});
afficherTheme();

const menu = document.getElementById("menu-mobile");
const boutonMenu = document.querySelector<HTMLButtonElement>("[data-menu-bascule]");
const fermerMenu = () => {
  menu?.classList.add("hidden");
  boutonMenu?.setAttribute("aria-expanded", "false");
  boutonMenu?.setAttribute("aria-label", "Ouvrir le menu de navigation");
};
boutonMenu?.addEventListener("click", () => {
  const ouvert = menu?.classList.toggle("hidden") === false;
  boutonMenu.setAttribute("aria-expanded", String(ouvert));
  boutonMenu.setAttribute("aria-label", ouvert ? "Fermer le menu" : "Ouvrir le menu de navigation");
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") fermerMenu();
});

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
    b.textContent = "Copié";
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
  if (etat) etat.textContent = refuse ? "Vous avez refusé les statistiques de fréquentation sur ce navigateur." : "Les statistiques de fréquentation sont actives sur ce navigateur.";
  if (boutonRefus) boutonRefus.textContent = refuse ? "Accepter de nouveau les statistiques" : "Refuser les statistiques de fréquentation";
}
boutonRefus?.addEventListener("click", () => {
  const b = balise();
  if (!b) return;
  if (b.refuse) b.accepter();
  else b.refuser();
  afficherRefus();
});
window.addEventListener("load", afficherRefus);
