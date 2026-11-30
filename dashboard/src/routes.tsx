// Arbre des écrans (TanStack Router), servi sous /app.
import { createRootRoute, createRoute, createRouter } from "@tanstack/react-router";
import { BASE_APP } from "./base";
import Coque from "./Coque";
import { Connexion, Entreprises, Installer, Journal, Messages, TempsReel } from "./ecrans/Autres";
import Assistant from "./ecrans/Assistant";
import Comportement from "./ecrans/Comportement";
import Objectifs from "./ecrans/Objectifs";
import Parcours from "./ecrans/Parcours";
import Rapport from "./ecrans/Rapport";
import Qualite from "./ecrans/Qualite";
import Conformite from "./ecrans/Conformite";
import Partage from "./ecrans/Partage";
import Synthese from "./ecrans/Synthese";
import { validerRecherche } from "./recherche";

const racine = createRootRoute({ component: Coque, validateSearch: validerRecherche });

const ecran = (path: string, component: () => React.ReactNode) => createRoute({ getParentRoute: () => racine, path, component });

const arbre = racine.addChildren([
  ecran("/", Synthese),
  ecran("/temps-reel", TempsReel),
  ecran("/parcours", Parcours),
  ecran("/clics", Comportement),
  ecran("/objectifs", Objectifs),
  ecran("/rapport", Rapport),
  ecran("/qualite", Qualite),
  ecran("/conformite", Conformite),
  ecran("/assistant", Assistant),
  ecran("/entreprises", Entreprises),
  ecran("/journal", Journal),
  ecran("/messages", Messages),
  ecran("/installer", Installer),
  ecran("/connexion", Connexion),
  ecran("/partage", Partage),
]);

export const router = createRouter({ routeTree: arbre, basepath: BASE_APP, defaultPreload: "intent", scrollRestoration: true });
