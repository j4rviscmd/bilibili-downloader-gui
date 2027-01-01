---
title: Comment télécharger des vidéos Bilibili [Mise à jour {year}] — Gratuit et facile
description: Guide complet pour télécharger et enregistrer des vidéos Bilibili en {year}. Pas à pas avec l'application gratuite et open source Bilibili Downloader GUI, le lien entre qualité (480p–8K) et connexion, l'enregistrement avec sous-titres, outils en ligne contre applications de bureau, et solutions aux erreurs courantes.
pubDate: 2026-10-07
updated: 2027-01-01
keywords:
  [
    "télécharger bilibili",
    "téléchargement vidéo bilibili",
    "downloader bilibili {year}",
  ]
order: 1
---

Bilibili est l'une des plus grandes plateformes vidéo de Chine : anime, musique, jeux vidéo, cours et bien plus. Mais elle n'offre quasiment aucun moyen d'enregistrer des vidéos pour les regarder hors ligne. Pour conserver vos favoris ou les visionner sans connexion stable, il faut un téléchargeur.

Ce guide passe en revue les méthodes pour télécharger et enregistrer des vidéos Bilibili selon trois approches : applications de bureau gratuites, outils en ligne et applications mobiles. Tout est expliqué pas à pas pour les débutants.

## Qu'est-ce que Bilibili ?

Fondée en 2009, Bilibili est une plateforme chinoise de partage de vidéo connue pour ses commentaires danmu qui défilent à l'écran. Son cœur : anime, bangumi (animes et séries sous licence officielle), jeux vidéo, musique et contenus éducatifs. Pour les spectateurs hors de Chine, Bilibili est souvent la seule source de certains animes et de musique VOCALOID.

Le contenu se répartit en trois grands types :

- **Vidéos d'utilisateurs (UGC)** : publiées par des utilisateurs
- **Bangumi** : animes et séries sous licence officielle, organisés en épisodes
- **Cours** : contenus de type magistral, payants ou gratuits, en plusieurs parties

Bilibili Downloader GUI gère les vidéos publiées par les utilisateurs, le bangumi et les cours gratuits publiés comme des vidéos ordinaires en plusieurs parties ; les liens de la plateforme de cours (`/cheese/...`) ne sont pas pris en charge. Notez qu'une partie du contenu est verrouillée régionalement (Chine continentale uniquement) et inaccessible depuis l'étranger.

## Avant de télécharger : droits d'auteur et conditions d'utilisation

Le téléchargement n'est acceptable que pour un **usage personnel**. Respectez les conditions de Bilibili et le droit d'auteur, et évitez :

- Réuploader ou redistribuer des vidéos sans l'accord des ayants droit
- Partager du contenu payant enregistré avec des tiers
- Tout usage commercial des vidéos enregistrées

Tout ce qui suit suppose un enregistrement hors ligne strictement pour votre propre visionnage.

## Méthode 1 : l'application gratuite « Bilibili Downloader GUI » (recommandée)

Première méthode : **Bilibili Downloader GUI**, une application de bureau gratuite et open source développée par l'auteur de cet article. Elle fonctionne sous Windows, macOS et Linux (soutenue par la communauté), sans publicité ni inscription. Le code source est intégralement publié sur GitHub.

Pourquoi la recommander :

- Totalement gratuite (sans pub, sans inscription)
- Téléchargements jusqu'en 8K (selon l'abonnement)
- Sous-titres intégrés dans de nombreuses langues
- Sélection d'épisodes et téléchargement par lots des bangumi
- Extraction MP3/M4A des vidéos enregistrées (Outils → Audio)
- Une file de téléchargements qui continue pendant que vous naviguez, avec plusieurs parties à la fois

### Installation (Windows / macOS / Linux)

1. Récupérez l'installateur de votre système depuis la [section téléchargement du site officiel](/bilibili-downloader-gui/fr/#download)
2. Sous Windows, lancez l'installateur ; sous macOS, ouvrez le dmg et glissez l'app dans Applications
3. Sous Linux, installez le paquet `.deb` ou lancez l'AppImage (nécessite glibc 2.39+ — Debian 13+, Ubuntu 24.04+)
4. Si un avertissement de sécurité apparaît au premier lancement, autorisez l'application

### Étapes de base : coller l'URL et télécharger

1. Ouvrez la page de la vidéo dans le navigateur et copiez l'URL de la barre d'adresse
2. Collez l'URL dans l'app : les infos (titre, qualités, épisodes) s'affichent
3. Choisissez la qualité et lancez le téléchargement
4. Le fichier fini arrive dans le dossier configuré (Téléchargements par défaut)

Vidéo et audio sont fusionnés automatiquement — aucune étape supplémentaire.

Envie de vous passer du navigateur ? L'app propose aussi une recherche intégrée : voir [rechercher et télécharger dans l'app](/bilibili-downloader-gui/fr/guides/search-and-download/).

### La file de téléchargement : elle continue pendant que vous naviguez

Les téléchargements lancés tournent dans une file sur la page de téléchargements : vous pouvez continuer à chercher et à ajouter des vidéos pendant qu'ils se terminent. Plusieurs parties se téléchargent en même temps — combien se règle via l'option « Téléchargements simultanés » (Paramètres → Téléchargements, 1–4 parties, 2 par défaut). L'augmenter finit les lots plus vite, mais trop de connexions parallèles peuvent déclencher la limitation de bilibili ; si les téléchargements deviennent instables, réduisez-la. Au sein de chaque partie, les segments se téléchargent aussi en parallèle — combien se règle via « Parallélisme du Téléchargement de Segments » (1/2/4/6/8, 8 par défaut) ; si la limitation du CDN de bilibili déstabilise les vitesses, réduisez-le.

### Choisir la qualité (480p–8K et le rôle de la connexion)

La qualité disponible dépend de l'état de connexion à Bilibili et du niveau d'abonnement :

| État                  | Qualité disponible                                        |
| --------------------- | --------------------------------------------------------- |
| Non connecté          | 360p–480p                                                 |
| Connecté              | jusqu'à 1080p                                             |
| Grand membre (payant) | 1080p haut débit, 1080p60fps, 4K, HDR10, Dolby Vision, 8K |

Connectez-vous à votre compte Bilibili dans l'app pour la haute qualité.

### Enregistrer des vidéos avec sous-titres

Les sous-titres peuvent être enregistrés en soft (intégrés au MP4 en pistes commutables) ou en hard (incrustés dans la vidéo). Les sous-titres générés par IA sont aussi gérés. Voir le [guide des sous-titres](/bilibili-downloader-gui/fr/guides/download-with-subtitles/).

À noter : le téléchargement des sous-titres exige d'être connecté à Bilibili (toute méthode de connexion fonctionne).

### Se connecter (cookie Firefox / code QR / collage manuel du cookie)

L'app prend en charge trois méthodes :

- **Détection automatique du cookie Firefox** : connectez-vous à Bilibili dans Firefox une fois, rien d'autre à faire
- **Connexion par code QR** : scannez le code affiché dans l'app avec l'app mobile Bilibili
- **Collage manuel du cookie** : copiez l'en-tête `Cookie` depuis les DevTools de votre navigateur et collez-le dans l'app ; il est vérifié et stocké comme une session QR

Vous pouvez basculer entre les méthodes à tout moment.

### Télécharger des animes en lot (bangumi)

Pour le bangumi, choisissez précisément les épisodes voulus et téléchargez-les en lot. Les cours gratuits publiés comme des vidéos ordinaires en plusieurs parties fonctionnent pareil ; les liens de la plateforme de cours (`/cheese/...`) ne sont pas pris en charge. Voir le [guide de téléchargement bangumi par lots](/bilibili-downloader-gui/fr/guides/download-bangumi-batch/).

Les collections (合集) et les séries (系列) fonctionnent pareil : collez le lien et un écran par lot s'ouvre, où vous choisissez des vidéos entières ou de simples parties avec un seul réglage de qualité, de sous-titres et de dossier. Sur les pages Favoris et Historique de visionnage, sélectionnez plusieurs vidéos (Ctrl+A / Cmd+A ne sélectionne que les vidéos chargées ; faites défiler d'abord pour charger le reste) et ajoutez-les à la file de téléchargement en une fois. Par défaut, les vidéos d'une collection ou d'une série sont enregistrées dans un sous-dossier à son nom.

## Méthode 2 : utiliser un outil en ligne (Outil A–B)

Si vous ne pouvez rien installer, des outils en ligne (Outil A et Outil B) permettent de coller une URL dans le navigateur pour récupérer la vidéo. Pratique, mais avec de vraies contreparties :

- Les offres gratuites plafonnent souvent la qualité (720p ou moins)
- Pages truffées de publicités et de faux boutons de téléchargement
- L'URL de la vidéo est envoyée à un serveur tiers — question de confidentialité
- Lots d'épisodes et incrustation de sous-titres quasiment jamais pris en charge

Ça convient à des enregistrements ponctuels en basse qualité. Pour un usage régulier, une app de bureau est bien plus confortable. Comparatif complet dans le [guide de comparaison des téléchargeurs](/bilibili-downloader-gui/fr/guides/best-downloaders/).

## Méthode 3 : enregistrer avec des apps mobiles

Sur iPhone/Android, l'app officielle Bilibili propose le téléchargement pour certains contenus, mais de façon limitée et la lecture reste dans l'app. Les téléchargeurs mobiles tiers existent mais sont fréquemment retirés des magasins : ce n'est pas un choix stable.

Avec un PC, télécharger sur le bureau puis transférer le fichier vers le téléphone reste la voie la plus fiable.

## Résoudre les échecs de téléchargement

La plupart des échecs viennent de l'une de ces causes :

1. **Verrou régional** : contenu réservé à la Chine continentale, non récupérable
2. **URL erronée** : vérifiez que c'est bien l'URL d'une page vidéo, bangumi, collection ou série ; l'URL d'accueil ou d'un autre site ne peut pas être résolue
3. **Connexion expirée** : si les hautes qualités manquent ou le bangumi échoue, reconnectez-vous
4. **Erreurs réseau** : l'app réessaie automatiquement ; si ça persiste, réessayez plus tard

Si rien n'y fait, signalez le problème dans les Issues du dépôt GitHub.

## FAQ

### Ça marche sur iPhone/Android ?

Non. Bilibili Downloader GUI est une app de bureau pour Windows, macOS et Linux (soutenue par la communauté). Les vidéos enregistrées peuvent être transférées du PC au téléphone.

### Est-ce sûr ? Pas de virus ?

Oui. Open source, code publié sur GitHub, vérifiable par tous, sans publicité.

### Puis-je n'enregistrer que l'audio en MP3 ?

Oui. Téléchargez la vidéo, puis extrayez la piste audio en MP3 ou M4A avec l'outil Audio dans Outils. Voir le [guide MP3](/bilibili-downloader-gui/fr/guides/download-mp3-audio/).

## Résumé

- **Apps de bureau** (Bilibili Downloader GUI) : le choix principal pour la qualité, les sous-titres et les lots
- **Outils en ligne** : sans installation, mais très limités
- **Apps mobiles** : pratiques mais instables

Gratuit + haute qualité + sous-titres + lots en un seul paquet : le [Bilibili Downloader GUI](/bilibili-downloader-gui/fr/) open source est le premier candidat. Pour comparer, lisez [Les meilleurs téléchargeurs Bilibili](/bilibili-downloader-gui/fr/guides/best-downloaders/), et consultez la [FAQ](/bilibili-downloader-gui/fr/faq/) pour d'autres questions.
