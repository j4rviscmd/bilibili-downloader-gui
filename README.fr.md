[English](README.md) | [日本語](README.ja.md) | [简体中文](README.zh.md) | [한국어](README.ko.md) | [Español](README.es.md) | Français

<div align="center">

# Bilibili Downloader GUI

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./public/app-image(searched)_fr.png">
  <img src="./public/app-image(searched)_fr_light.png" alt="App Image">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./public/app-image(url)_fr.png">
  <img src="./public/app-image(url)_fr_light.png" alt="App Image (Fetch by URL)">
</picture>

<img src="./public/app-image(themes)_fr.webp" alt="App Image (Theme Presets)">

<img src="./public/app-demo_en.webp" alt="App Demo">

[![Windows](https://img.shields.io/badge/Windows-Supported-0078D6?style=flat&logo=data:image/svg%2bxml;base64,PHN2ZyByb2xlPSJpbWciIHZpZXdCb3g9IjAgMCAyNCAyNCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48dGl0bGU+V2luZG93cyAxMTwvdGl0bGU+PHBhdGggZmlsbD0iIzAwQTRFRiIgZD0iTTAsMEgxMS4zNzdWMTEuMzcySDBaTTEyLjYyMywwSDI0VjExLjM3MkgxMi42MjNaTTAsMTIuNjIzSDExLjM3N1YyNEgwWm0xMi42MjMsMEgyNFYyNEgxMi42MjMiLz48L3N2Zz4=)](https://github.com/j4rviscmd/bilibili-downloader-gui/releases/latest/download/bilibili-downloader-gui_Windows_x64-setup.exe)
[![macOS](https://img.shields.io/badge/macOS-Supported-000000?style=flat&logo=apple&logoColor=white)](https://github.com/j4rviscmd/bilibili-downloader-gui/releases/latest/download/bilibili-downloader-gui_macOS_arm64.dmg)
[![Linux](https://img.shields.io/badge/Linux-Community_Supported-FCC624?style=flat&logo=linux&logoColor=black)](https://github.com/j4rviscmd/bilibili-downloader-gui/releases/latest/download/bilibili-downloader-gui_Linux_x64.deb)
[![Downloads](https://img.shields.io/github/downloads/j4rviscmd/bilibili-downloader-gui/total?style=flat&color=blue&logo=github&logoColor=white)](https://github.com/j4rviscmd/bilibili-downloader-gui/releases)<br/>
[![Latest Release](https://img.shields.io/github/v/release/j4rviscmd/bilibili-downloader-gui?style=flat&color=green&label=Latest&logo=github&logoColor=white)](https://github.com/j4rviscmd/bilibili-downloader-gui/releases/latest)
[![Last Commit](https://img.shields.io/github/last-commit/j4rviscmd/bilibili-downloader-gui/main?style=flat&color=1F6FEB&label=Last%20Update&logo=git&logoColor=white)](https://github.com/j4rviscmd/bilibili-downloader-gui/commits/main)
[![CI](https://img.shields.io/github/actions/workflow/status/j4rviscmd/bilibili-downloader-gui/ci.yml?style=flat&label=CI&color=brightgreen&logo=githubactions&logoColor=white)](https://github.com/j4rviscmd/bilibili-downloader-gui/actions/workflows/ci.yml)
[![CodeQL](https://img.shields.io/github/actions/workflow/status/j4rviscmd/bilibili-downloader-gui/codeql.yml?style=flat&label=CodeQL&color=brightgreen&logo=githubactions&logoColor=white)](https://github.com/j4rviscmd/bilibili-downloader-gui/actions/workflows/codeql.yml)
[![CodeRabbit](https://img.shields.io/badge/CodeRabbit-AI%20Code%20Review-FF5700?logo=coderabbit&logoColor=white)](https://coderabbit.ai)
[![OpenSSF Scorecard](https://img.shields.io/ossf-scorecard/github.com/j4rviscmd/bilibili-downloader-gui?style=flat&label=OpenSSF%20Scorecard)](https://scorecard.dev/viewer/?uri=github.com/j4rviscmd/bilibili-downloader-gui)
[![Codecov](https://img.shields.io/codecov/c/github/j4rviscmd/bilibili-downloader-gui?style=flat&label=Codecov&logo=codecov&logoColor=white)](https://codecov.io/gh/j4rviscmd/bilibili-downloader-gui)
[![License](https://img.shields.io/badge/License-MIT-018FF5?style=flat&logo=opensourceinitiative&logoColor=white)](LICENSE)

## Téléchargeur de vidéos Bilibili pour Windows, macOS et Linux

Pas de publicités, pas de suivi. 100 % gratuit.

**Site web :** [Téléchargeur de vidéos Bilibili](https://j4rviscmd.github.io/bilibili-downloader-gui/fr/) · [Guides](https://j4rviscmd.github.io/bilibili-downloader-gui/fr/guides/how-to-download/)

</div>

## Installation

### Option A : Installateur (recommandé)

| Plateforme                | Téléchargement                                                                                                                                                               |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **macOS (Apple Silicon)** | [bilibili-downloader-gui_macOS_arm64.dmg](https://github.com/j4rviscmd/bilibili-downloader-gui/releases/latest/download/bilibili-downloader-gui_macOS_arm64.dmg)             |
| **macOS (Intel)**         | [bilibili-downloader-gui_macOS_x64.dmg](https://github.com/j4rviscmd/bilibili-downloader-gui/releases/latest/download/bilibili-downloader-gui_macOS_x64.dmg)                 |
| **Windows**               | [bilibili-downloader-gui_Windows_x64-setup.exe](https://github.com/j4rviscmd/bilibili-downloader-gui/releases/latest/download/bilibili-downloader-gui_Windows_x64-setup.exe) |
| **Linux (deb)**           | [bilibili-downloader-gui_Linux_x64.deb](https://github.com/j4rviscmd/bilibili-downloader-gui/releases/latest/download/bilibili-downloader-gui_Linux_x64.deb)                 |
| **Linux (AppImage)**      | [bilibili-downloader-gui_Linux_x64.AppImage](https://github.com/j4rviscmd/bilibili-downloader-gui/releases/latest/download/bilibili-downloader-gui_Linux_x64.AppImage)       |

> [!NOTE]
> Les builds macOS utilisent une signature de code avec un certificat auto-signé (sans notarisation Apple). Au premier lancement, allez dans **Réglages Système > Confidentialité et sécurité** et cliquez sur **Ouvrir quand même**. Alternativement, exécutez :
>
> ```bash
> xattr -dr com.apple.quarantine "/Applications/bilibili-downloader-gui.app"
> ```

> [!NOTE]
> Depuis la v1.62.0, les builds Linux sont compilés sur Ubuntu 24.04 et nécessitent glibc 2.39 ou plus récent (Debian 13+, Ubuntu 24.04+). Sur des distributions plus anciennes comme Ubuntu 22.04 ou Debian 12, la v1.62.0 et les versions ultérieures ne démarrent pas et affichent l'erreur `GLIBC_2.39 not found` — ne mettez pas à jour sur ces systèmes.

> [!NOTE]
> Linux est pris en charge par la communauté : le mainteneur ne dispose
> d'aucun environnement Linux, les versions sont donc compilées par CI sans
> test manuel. Si vous rencontrez un bug spécifique à Linux, veuillez
> l'examiner, vérifier le correctif sur votre machine et ouvrir une pull
> request.

L'installateur Windows propose un sélecteur de langue. Au premier lancement, choisissez la langue par défaut de l'application avant le début de la configuration de FFmpeg ; la sélection initiale suit la langue de votre système/navigateur. Vous pouvez la modifier dans les Paramètres.

### Option B : ZIP portable (Windows uniquement)

La page des versions propose également deux éditions ZIP portables Windows x64 :

- `Windows_x64-light.zip` : téléchargement plus léger ; installe FFmpeg au premier lancement.
- `Windows_x64-with-ffmpeg.zip` : inclut FFmpeg, sa licence et les mentions de compilation et de source en amont ; la configuration de FFmpeg fonctionne sans téléchargement réseau.

Extrayez l'intégralité du ZIP avant d'exécuter le programme. Les deux éditions nécessitent Microsoft Edge WebView2 Runtime et stockent les paramètres dans le répertoire de données d'application habituel. Le FFmpeg intégré est copié vers le répertoire de bibliothèque configuré et reste disponible après une mise à jour de l'application.

> [!WARNING]
> Les éditions ZIP ne se mettent pas à jour automatiquement. Consultez régulièrement la
> [page des versions](https://github.com/j4rviscmd/bilibili-downloader-gui/releases)
> et mettez à jour manuellement.

## Fonctionnalités

### Téléchargement

- **Téléchargement vidéo haute qualité** - Choisissez n'importe quelle qualité : 8K/4K/1080p/720p/HDR10/Dolby Vision
- **Prise en charge de Bangumi (anime et séries)** - Téléchargez des épisodes d'anime et de séries en plus des vidéos régulières
- **Sauvegarde par lot de vidéos multi-parties** - Téléchargez automatiquement toutes les parties de cours, séries, etc.
- **Téléchargements rapides et stables** - Changement automatique de CDN avec réessai automatique en cas d'erreurs réseau
- **File de téléchargements** - Continuez à rechercher et à mettre en file pendant les téléchargements ; la file est traitée sur la page des téléchargements avec jusqu'à 4 parties en parallèle et une barre de progression en bas
- **Limite de vitesse** - Plafonne le débit de téléchargement ; les changements s'appliquent immédiatement aux téléchargements en cours
- **Incorporation de sous-titres** - Sélection de sous-titres souples/durs avec support multilingue et sous-titres IA, plus un mode par défaut configurable avec priorité de langue pour les sous-titres durs
- **Incrustation du danmaku** - Incruste le danmaku (commentaires flottants) de la vidéo dans le fichier enregistré, sélectionnable par partie avec des réglages par lot et par défaut
- **Incorporation de métadonnées** - Titre, auteur et pochette écrits dans les MP4 téléchargés pour que les lecteurs puissent les afficher, avec interrupteurs par élément
- **Audio haute résolution** - Prise en charge Dolby Atmos et Hi-Res Lossless

### Outils MP4 locaux

- **Découpage** - Coupez les fichiers MP4 locaux par heure de début/fin (copie de flux sans perte ou réencodage)
- **Concaténation** - Fusionnez plusieurs fichiers MP4 en un seul (réencodage automatique si les codecs ne correspondent pas)
- **Extraction audio** - Extrayez l'audio d'un MP4 local en MP3/M4A avec préréglages de débit
- **Générateur GIF / WebM** - Transforme un clip MP4 local en GIF animé (256 couleurs) ou en WebM silencieux avec préréglages largeur/FPS
- **Suppression de logo et de filigrane** - Effacez les logos à position fixe d'une vidéo MP4 locale en traçant un ou plusieurs cadres sur une image capturée (annuler/rétablir ; la vidéo est réencodée)
- **Rotation** - Faites pivoter des vidéos MP4 locales de 90/180/270 degrés (métadonnées seules et rapide, ou réencodage précis)
- **Convertisseur de résolution** - Réduisez les vidéos MP4 locales à une hauteur prédéfinie ou personnalisée (la largeur suit le rapport d'image ; la vidéo est réencodée et l'audio est copié tel quel)

### Intégration Bilibili

- **Favoris** - Parcourez et téléchargez des vidéos depuis vos dossiers de favoris Bilibili, et ajoutez ou retirez des favoris directement depuis l'application ; sélectionnez-en plusieurs et ajoutez-les à la file de téléchargement en une fois
- **Collections et séries** - Collez un lien de collection ou de série pour lister ses vidéos ; choisissez des vidéos entières ou des parties, puis ajoutez-les à la file avec un seul réglage de qualité, de sous-titres et de dossier
- **Vidéos de l'uploader** - Collez le lien de l'espace d'un uploader (`https://space.bilibili.com/{mid}`) pour lister ses vidéos, chargez plus de pages en faisant défiler et ajoutez les vidéos sélectionnées à la file de téléchargement
- **Historique de visionnage** - Téléchargez des vidéos directement depuis votre historique de visionnage Bilibili ; sélectionnez-en plusieurs et ajoutez-les à la file de téléchargement en une fois
- **Recherche de vidéos** - Recherchez des vidéos Bilibili par mot-clé dans l'application (sans connexion), affinez avec des filtres de tri/durée/catégorie et passez directement au réglage du téléchargement
- **Flux populaire** - Parcourez le flux de vidéos populaires et vos recommandations personnalisées « Pour vous »
- **Export de sous-titres** - Enregistrez les sous-titres d'une vidéo en fichiers SRT par langue sans télécharger la vidéo ; les sous-titres IA nécessitent une connexion à Bilibili
- **Aperçu intégré** - Lisez des vidéos depuis les miniatures de recherche pour vérifier le contenu avant de télécharger
- **Expansion automatique d'URL courte** - Les liens courts b23.tv s'étendent automatiquement en URL vidéo complète

### Facilité d'utilisation

- **Interface en 6 langues** - Anglais / Japonais / Français / Espagnol / Chinois / Coréen
- **Configuration en un clic** - Installation automatique de FFmpeg avec validation du fonctionnement, sans configuration manuelle
- **Mise à jour automatique** - Metteur à jour intégré avec vérification des versions signées et notes de version
- **Recherche et exportation de l'historique** - Exportez l'historique de téléchargement en JSON/CSV
- **Thèmes** - Thèmes clair/sombre, 44 préréglages de thème (dont tweakcn), taille de police réglable et sélecteur Google Fonts pour la police de l'interface
- **Position des notifications** - Choisissez où les notifications internes apparaissent (haut/bas × gauche/centre/droite) ; testez avec le bouton d'essai dans Paramètres → Notifications
- **Notifications système** - Recevez une notification système quand un téléchargement se termine ou échoue pendant que la fenêtre n'est pas au premier plan ; cliquez sur la notification pour rouvrir la fenêtre (option dans Paramètres → Notifications)
- **Page de démarrage** - Choisissez la page ouverte au lancement de l'application
- **Visibilité des pages** - Masquez les pages inutilisées de la barre latérale ; les pages masquées ne sont jamais montées, ce qui économise la mémoire (les pages principales de téléchargement restent fixes)
- **Fermeture dans la zone de notification** - Fermer la fenêtre la range dans la zone de notification et laisse les téléchargements continuer ; restaurez-la depuis le menu de la zone de notification (option dans Paramètres → Général)

### Méthodes d'authentification

- **Détection automatique des cookies Firefox** - Détecte les cookies Firefox pour des téléchargements haute qualité sans connexion manuelle
- **Connexion par code QR** - Scannez le code QR dans l'application pour vous connecter
- **Collage manuel de cookie** - Collez un en-tête `Cookie` copié depuis les DevTools de votre navigateur ; il est vérifié et stocké comme une session QR
  - Basculez entre Cookie, code QR et connexion manuelle à tout moment

### Confidentialité et sécurité

- **Gestion sécurisée des identifiants** - Les identifiants de connexion par code QR sont chiffrés avec AES-256-GCM et stockés localement. La dérivation de clés avec Argon2id assure une protection spécifique à la machine.
- **Stockage local uniquement** - Les vidéos téléchargées sont stockées uniquement sur votre PC
- **Aucun suivi** - Utilise les APIs Bilibili, GitHub pour les mises à jour et les hôtes de distribution FFmpeg pour l'installation ; aucune télémétrie

## Contribuer

Les Issues et PR sont les bienvenus.

Les traductions sont également appréciées — consultez [CONTRIBUTING.md](./CONTRIBUTING.md) pour la configuration de développement et les guides.

## Remerciements

- L'équipe et la communauté Tauri
- OSS comme shadcn/ui, Radix UI, sonner

## Licence

> [!WARNING]
> Cette application est destinée à un usage personnel et éducatif. Respectez les conditions d'utilisation et les lois sur le droit d'auteur.<br/>
> Ne téléchargez ni ne redistribuez de contenu sans l'autorisation des détenteurs de droits.<br/>
> Les auteurs ne sont pas responsables des problèmes qui pourraient résulter de l'utilisation de ce logiciel.

MIT License — voir [LICENSE](./LICENSE) pour plus de détails.
