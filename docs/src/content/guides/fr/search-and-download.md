---
title: Rechercher et télécharger des vidéos Bilibili dans l'app (sans URL) — Guide {year}
description: "Oubliez le navigateur : cherchez sur bilibili depuis Bilibili Downloader GUI, prévisualisez les vidéos et téléchargez-les au même endroit. Couvre la recherche par mot-clé, le fil populaire, l'étagère « Pour vous », les aperçus et l'historique de recherche."
pubDate: 2026-10-08
updated: 2027-01-01
keywords:
  [
    "recherche bilibili",
    "bilibili recherche téléchargement",
    "chercher bilibili dans l'app",
    "bilibili vidéos populaires",
  ]
order: 6
---

Télécharger une vidéo bilibili revenait à jongler entre applications : trouver la vidéo dans le navigateur, copier l'URL, la coller dans le téléchargeur. La **recherche intégrée** de Bilibili Downloader GUI supprime ce va-et-vient — tapez un mot-clé, parcourez le catalogue, prévisualisez et téléchargez sans quitter l'app.

Ce guide couvre toute la recherche intégrée : recherche par mot-clé, fil populaire, étagère personnalisée « Pour vous », les aperçus et l'historique de recherche, plus quand l'utiliser plutôt que le classique copier-coller d'URL. Pour l'installation et les bases, commencez par le [guide de téléchargement](/bilibili-downloader-gui/fr/guides/how-to-download/).

## Ce que la recherche intégrée permet

La recherche intégrée interroge les mêmes API bilibili que le site web, directement depuis l'app. Trois fonctions l'accompagnent :

- **Recherche par mot-clé** — trouvez des vidéos par titre ou créateur, avec des suggestions en direct pendant la frappe
- **Fil populaire** — avec une recherche vide, les vidéos tendance de tout bilibili (综合热门) se chargent en défilement infini
- **« Pour vous »** — connecté, le vrai moteur de recommandations de bilibili choisit des vidéos pour vous

Cliquez sur la miniature d'une carte de résultat pour la prévisualiser, pour n'envoyer à la file de téléchargement que ce que vous voulez vraiment.

## Rechercher par mot-clé

1. Lancez l'app et tapez un mot-clé (p. ex. « VOCALOID » ou un nom de jeu)
2. Des suggestions apparaissent à la frappe — cliquez-en une ou appuyez sur Entrée
3. Les résultats se chargent dans une liste qui s'allonge au défilement (infini)

Cliquer sur une miniature ouvre un aperçu court. Un bon candidat ? Ouvrez la carte pour passer à la page Récupérer par URL, choisissez-y la qualité et les sous-titres, puis enregistrez. Les limites de qualité dépendent de votre connexion et de votre abonnement — voir la section qualité du [guide de téléchargement](/bilibili-downloader-gui/fr/guides/how-to-download/).

Les résultats par mot-clé n'ont pas de raccourcis de sélection. Pour les enregistrements par lots, **Ctrl+A** et **Ctrl+Enter** fonctionnent sur la page Récupérer par URL et l'écran de liste de lecture : Ctrl+A bascule toutes les parties sur la page Récupérer par URL et sélectionne toutes les vidéos sur l'écran de liste de lecture — y compris les vidéos dont les parties ne sont pas encore chargées, si bien que Ctrl+Enter peut mettre en file plus de parties que celles chargées. Ctrl+Enter envoie toute la sélection dans la file de téléchargement.

## Suivre les tendances avec le fil populaire

Laissez la recherche vide et l'app affiche ce qui trend sur tout bilibili. C'est l'outil adapté sans vidéo précise en tête : « sauvegarder ce qui est chaud » ou « trouver quelque chose de bien ce soir ».

Le fil continue de charger au défilement et chaque carte s'ouvre dans Récupérer par URL, comme les résultats par mot-clé.

## L'étagère « Pour vous », une fois connecté

Connectez-vous par n'importe quelle méthode et une section **Pour vous** apparaît au-dessus du fil populaire. Elle s'appuie sur le même moteur de recommandations que l'accueil web de bilibili — une vraie personnalisation basée sur vos visionnages — et affiche 12 vidéos en cartes plus grandes que d'habitude.

Non connecté ou en cas d'échec, la section n'apparaît tout simplement pas.

Un bouton d'actualisation sur l'étagère recharge les recommandations à la demande — elles ne prennent pas la poussière pendant que vous restez sur la page.

La configuration de la connexion est couverte dans la section dédiée du [guide de téléchargement](/bilibili-downloader-gui/fr/guides/how-to-download/).

## Prévisualiser avant de télécharger

Le plus grand gain de la recherche intégrée, c'est **vérifier avant d'enregistrer** :

- Cliquez sur la miniature d'une carte et la vidéo se lance dans une fenêtre d'aperçu
- Les vidéos indisponibles ou bloquées par région affichent un message dédié d'emblée
- Vous collez une URL ? Cliquer une miniature de partie sur la page de la vidéo ouvre le même aperçu dans un dialogue

Fini de télécharger un contenu qui ne payait que de mine dans la miniature.

## Historique de recherche et changement de mots-clés

Vos mots-clés restent en historique et se reflètent dans l'URL de l'app — rouvrir l'URL (ou partager l'écran) restaure l'état de recherche. Les résultats de plusieurs mots-clés s'empilent et restent commutables : revenir à « cette recherche d'avant » prend un clic.

## Recherche intégrée ou copier-coller d'URL ?

| Situation                                    | Meilleur outil                                                                                           |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| La vidéo est déjà ouverte dans le navigateur | Coller l'URL                                                                                             |
| Rien de précis en tête / envie de tendances  | Recherche intégrée (fil populaire)                                                                       |
| Le sujet est connu                           | Recherche intégrée (mot-clé)                                                                             |
| Découvrir selon vos goûts                    | Recherche intégrée (connexion + Pour vous)                                                               |
| Sauver une saison d'anime                    | URL + téléchargement par lot ([guide anime](/bilibili-downloader-gui/fr/guides/download-bangumi-batch/)) |

Dans tous les cas, le post-traitement (sous-titres, extraction MP3, fusion) est identique.

## Questions fréquentes

### Faut-il être connecté pour chercher ?

Non. La recherche par mot-clé et le fil populaire fonctionnent sans connexion. Seule l'étagère « Pour vous » l'exige.

### Un résultat ne se télécharge pas

Il peut être bloqué par région (Chine continentale uniquement) ou votre session a expiré. Consultez la [page FAQ](/bilibili-downloader-gui/fr/faq/) pour les étapes de dépannage.

### Peut-on chercher des animes ?

La recherche couvre actuellement les vidéos publiées par les utilisateurs (UGC). Pour les animes (bangumi), utilisez le téléchargement par lot via URL.

## Résumé

La recherche intégrée transforme « trouver → vérifier → enregistrer » en un seul flux dans Bilibili Downloader GUI :

- **Recherche par mot-clé** avec suggestions et défilement infini — sans copier d'URL
- Le **fil populaire** pour les tendances du moment
- L'étagère **Pour vous**, une fois connecté
- **Aperçus** pour ne télécharger que le nécessaire

Installez l'app via le [guide de téléchargement](/bilibili-downloader-gui/fr/guides/how-to-download/), puis tapez un mot-clé et voyez ce qui revient.
