# Modèle pour votre politique de confidentialité

Texte à adapter et à faire valider : il décrit le fonctionnement de Sillage, il ne remplace pas un avis juridique.

## Paragraphe à ajouter

> **Statistiques de fréquentation sans cookie.** Pour mesurer la fréquentation du site, nous enregistrons pour chaque page vue : la ville approximative et le réseau d'accès à Internet (opérateur ou organisation) déduits par notre hébergeur, le type d'appareil et de navigateur, la page consultée, le temps passé, le site de provenance et la campagne d'un lien. Pour relier les pages vues au cours d'une même journée, notre serveur calcule une empreinte à partir de votre adresse IP et de votre navigateur, avec une clé tirée au hasard chaque jour et effacée le lendemain : votre adresse IP n'est pas enregistrée et rien n'est déposé sur votre appareil. Fondement : notre intérêt légitime à mesurer la fréquentation du site. Données conservées 13 mois. Vous pouvez vous y opposer avec le bouton ci-dessous ; le signal Global Privacy Control est aussi respecté.

## Bouton d'opposition

À placer sous ce paragraphe, sur une page qui charge la balise :

```html
<p>
  <span id="sillage-etat"></span>
  <button type="button" id="sillage-bouton"></button>
</p>
<script>
  (function () {
    var etat = document.getElementById("sillage-etat");
    var bouton = document.getElementById("sillage-bouton");
    function afficher() {
      var refuse = window.sillage && window.sillage.refuse;
      etat.textContent = refuse
        ? "Vous avez refusé les statistiques de fréquentation sur ce navigateur."
        : "Les statistiques de fréquentation sont actives sur ce navigateur.";
      bouton.textContent = refuse ? "Accepter de nouveau les statistiques" : "Refuser les statistiques de fréquentation";
    }
    bouton.addEventListener("click", function () {
      if (!window.sillage) return;
      window.sillage.refuse ? window.sillage.accepter() : window.sillage.refuser();
      afficher();
    });
    window.addEventListener("load", afficher);
  })();
</script>
```

Le refus est gardé dans le navigateur (clé `sillage-refus` du stockage local) : c'est la seule chose que Sillage écrit sur l'appareil, et seulement à la demande du visiteur.
