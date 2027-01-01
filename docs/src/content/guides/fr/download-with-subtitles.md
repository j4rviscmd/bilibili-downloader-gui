---
title: Télécharger des vidéos Bilibili avec sous-titres
description: Comment enregistrer des vidéos Bilibili avec sous-titres intégrés ou incrustés. Différence entre sous-titres soft et hard, sous-titres IA, et comment exporter des fichiers de sous-titres autonomes.
pubDate: 2026-10-07
updated: 2027-01-01
keywords:
  [
    "bilibili sous-titres télécharger",
    "télécharger bilibili avec sous-titres",
    "sous-titres bilibili français",
  ]
order: 3
---

Les vidéos Bilibili portent souvent des sous-titres en chinois et dans d'autres langues, ajoutés par les auteurs ou la communauté. Les enregistrer avec la vidéo les garde disponibles hors ligne et permet d'utiliser les fonctions de sous-titres de votre lecteur. Ce guide explique comment enregistrer des vidéos avec sous-titres via l'app gratuite [Bilibili Downloader GUI](/bilibili-downloader-gui/fr/).

## Sous-titres soft ou hard

Deux modes d'enregistrement existent ; [Bilibili Downloader GUI](/bilibili-downloader-gui/fr/) gère les deux.

| Mode | Fonctionnement                                                                           | Pour qui                                            |
| ---- | ---------------------------------------------------------------------------------------- | --------------------------------------------------- |
| Soft | Intégrés au MP4 en pistes commutables ; le lecteur peut les activer et changer de langue | Ceux qui veulent changer de sous-titres plus tard   |
| Hard | Incrustés dans la vidéo ; toujours visibles, partout                                     | Mobiles, TV et lecteurs sans gestion de sous-titres |

Un téléchargement sans sous-titres reste bien sûr possible.

## Étapes (réglages des sous-titres dans l'app)

1. Lancez l'app et collez l'URL de la vidéo Bilibili
2. Avec la qualité, choisissez le mode de sous-titres (soft / hard / aucun) ; en hard sub, la langue est décidée par priorité (voir ci-dessous)
3. Lancez le téléchargement : le mode soft intègre les langues de sous-titres choisies en pistes commutables, le mode hard grave la langue choisie dans la vidéo et le mode aucun n'ajoute de sous-titres
4. La progression s'affiche en direct

**À noter** : le téléchargement des sous-titres exige d'être connecté à Bilibili — cookie Firefox, code QR et collage manuel du cookie fonctionnent tous. Détails dans le [guide principal](/bilibili-downloader-gui/fr/guides/how-to-download/).

### Définir un mode de sous-titres par défaut, une seule fois

Dans Paramètres → Téléchargements, « Mode de Sous-titres par Défaut » présélectionne votre choix (aucun / soft / hard) pour chaque vidéo chargée, si bien que l'écran de téléchargement est prêt sans rien toucher. Avec **Hard Sub** actif, la liste « Priorité des Langues pour Hard Sub » décide quelle langue est gravée : vos langues sont essayées dans l'ordre choisi et la première disponible dans la partie est utilisée. Ajouter « Toutes les autres langues » à la liste couvre les parties qui n'ont aucune de vos langues.

## Langues prises en charge et sous-titres IA

Les vidéos Bilibili peuvent porter des sous-titres communautaires dans de nombreuses langues. Plus la vidéo est populaire, plus la couverture est riche.

Les **sous-titres générés par IA (CC)** sont également gérés : les sous-titres chinois issus de la reconnaissance vocale s'enregistrent et s'incrustent comme les autres.

Les langues disponibles varient selon la vidéo : en la chargeant, l'app liste celles réellement disponibles.

## Changer de piste dans le lecteur, et exporter des fichiers de sous-titres

Les sous-titres soft voyagent dans le MP4 : pas de fichier séparé à gérer. Dans VLC, mpv, MPC-HC et autres lecteurs majeurs, utilisez le menu des pistes de sous-titres pour changer de langue ou les désactiver.

**Sur mobile et TV** sans changement de piste, choisissez le mode hard au téléchargement pour garantir l'affichage.

**Besoin de fichiers `.srt` autonomes** (pour les traduire ou les modifier, ou les charger manuellement avec l'option « Ajouter une piste de sous-titres » du lecteur) ? Ouvrez **Export des sous-titres** dans Outils, collez l'URL de la vidéo, cochez les parties et les langues, puis enregistrez. Les fichiers portent le nom de la vidéo suivi du code de langue : placés à côté d'une vidéo enregistrée sous le même nom, ils se chargent automatiquement.

## FAQ

### Aucun sous-titre sélectionnable ?

Soit la vidéo n'en a pas, soit vous n'êtes pas connecté. Connectez-vous à Bilibili dans l'app et réessayez.

### Des sous-titres en français ?

Oui, si la vidéo les a enregistrés. Sinon, seuls les sous-titres IA (chinois) peuvent exister.

### Soft ou hard ?

Hard pour mobiles et TV ; soft pour changer de langue dans un lecteur de bureau.

## Résumé

- Deux modes : soft (piste intégrée) et hard (incrusté)
- [Bilibili Downloader GUI](/bilibili-downloader-gui/fr/) gère de nombreuses langues et l'IA, gratuitement
- La connexion est requise pour les sous-titres

Sans sous-titres, voir le [guide principal](/bilibili-downloader-gui/fr/guides/how-to-download/). Pour choisir un outil, le [comparatif](/bilibili-downloader-gui/fr/guides/best-downloaders/).
