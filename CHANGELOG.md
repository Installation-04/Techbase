# Journal des versions (Changelog)

Toutes les versions notables de TechIBase sont documentées ici. Le projet est en **bêta** (`0.0.x`), voir [README.md#version](README.md#version) pour la convention de version.

## [Non publié]

## [0.0.21] - Mode hors ligne

- **La 0.0.20 n'a pas été publiée** : la construction de l'image `techbase-backend` pour arm64 a échoué (instruction illégale sous l'émulation QEMU de la CI, sans lien avec le code) après la publication de deux autres images ; ce numéro est donc écarté. Son contenu (le mode hors ligne) est dans cette version.
## [0.0.20] - Mode hors ligne (non publiée)

- **Mode hors ligne.** L'application s'ouvre sans réseau (service worker, installable sur l'écran d'accueil), garde les dernières données de la journée, des bons et des clients sur l'appareil (par utilisateur, effacées à la déconnexion), et met en file d'attente les changements de statut et les notes du journal faits hors ligne ; ils partent dans l'ordre au retour du réseau, avec une clé d'idempotence (nouvelle table `idempotency_keys`, aucune note en double). Une bande d'état montre ce qui attend, ce qui a été refusé (Réessayer / Abandonner). Mots de passe, documents et administration ne sont jamais gardés sur l'appareil.
## [0.0.19] - Refonte UI/UX

- **Raccords entre les écrans.** Les liens de l'accueil utilisent les mêmes paramètres que la liste des bons (`statut`, `retard`, `assigne`, nouveau filtre « Échéance aujourd'hui »), « Nouveau client » et « Nouveau bon » de la palette ouvrent leur formulaire, les titres de bons mènent à la page de détail, la palette retient les fiches ouvertes récemment et les notifications se placent au-dessus de la barre du bas sur mobile.
- **Fondations du design system (interface).** Jetons de couleur clair/sombre vérifiés en WCAG AA (test automatisé), anneau de focus visible, lien « Aller au contenu », champs à 16 px sur mobile, favicon corrigé, et bibliothèque de composants accessibles dans `frontend/src/components/ui/` (Button, Modal, ConfirmDialog, FormField, Tabs, Toast, StatusBadge, DataState, etc., voir son README) avec une page de référence `/ui-kit` réservée aux administrateurs. Les libellés/couleurs de statut et de priorité des bons sont centralisés (`lib/status.mjs`) et les dates, heures et tailles de fichier s'affichent partout au même format.
- **Fiche client et bon de service refaits (interface).** Fiche client avec en-tête collant (téléphone, adresse, menu « Plus »), onglets conservés dans l'URL (`?tab=`) avec compteurs et onglet Résumé, formulaires en fenêtres accessibles avec validation précise, erreurs affichées dans la fenêtre et brouillon automatique du texte long, suppressions nommant l'élément (ou annulables), indicateurs d'EPI expirés et de maintenances en retard. Nouvelle page de détail d'un bon de service (`/bons-de-service/:id`) avec action principale selon le statut et chronologie d'activité (API `GET /api/work-orders/:id` et `/activity`).
- **Mobile terrain, bons de service et rapport d'intervention.** « Ma journée » gagne les actions en un geste (Appeler, Naviguer, Photo compressée avec aperçu, Note), des boutons Démarrer/Terminer avec « Annuler », le bandeau hors connexion et le tirer-pour-actualiser. Le rapport d'intervention s'ouvre en plein écran sur téléphone, affiche ses erreurs dans la fenêtre, prévient avant d'effacer la signature et propose un pad de signature plus grand (plein écran). La liste des bons passe en cartes groupées par statut sur téléphone, avec filtres en puces dans l'adresse (`?statut=…&assigne=me&retard=1`), recherche, tri, changement de statut annulable, et un formulaire « Nouveau bon » avec recherche de client. `POST /api/work-orders/:id/status` accepte aussi `open` et `assigned` (pour l'annulation).

- **Fondations du design system (interface).** Jetons de couleur clair/sombre vérifiés en WCAG AA (test automatisé), anneau de focus visible, lien « Aller au contenu », champs à 16 px sur mobile, favicon corrigé, et bibliothèque de composants accessibles dans `frontend/src/components/ui/` (Button, Modal, ConfirmDialog, FormField, Tabs, Toast, StatusBadge, DataState, etc., voir son README) avec une page de référence `/ui-kit` réservée aux administrateurs. Les libellés/couleurs de statut et de priorité des bons sont centralisés (`lib/status.mjs`) et les dates, heures et tailles de fichier s'affichent partout au même format.
- **Fondations du design system (interface).** Jetons de couleur clair/sombre vérifiés en WCAG AA (test automatisé), anneau de focus visible, lien « Aller au contenu », champs à 16 px sur mobile, favicon corrigé, et bibliothèque de composants accessibles dans `frontend/src/components/ui/` (Button, Modal, ConfirmDialog, FormField, Tabs, Toast, StatusBadge, DataState, etc., voir son README) avec une page de référence `/ui-kit` réservée aux administrateurs. Les libellés/couleurs de statut et de priorité des bons sont centralisés (`lib/status.mjs`) et les dates, heures et tailles de fichier s'affichent partout au même format.
- **Accessibilité et français sur Clients, Procédures, Connexion et Administration.** Chaque client est un vrai lien (clavier, nouvel onglet), recherche annoncée aux lecteurs d'écran (`?q=`), tri par colonne et pagination, formulaires en fenêtres accessibles avec validation par champ, suppressions et changements de rôle confirmés en nommant l'élément, états de chargement/erreur avec « Réessayer », messages de connexion précis (courriel ou mot de passe incorrect, limite de tentatives, serveur injoignable), thème clair/sombre sur la page de connexion, dates du journal d'audit au format de l'application, `lang="fr-CA"` et titre de page par écran. Vocabulaire central dans `lib/copy.mjs`.
- **Navigation et recherche.** Barre latérale regroupée (Travail, Répertoire, Savoir, Administration) avec icônes, page active marquée, mode icônes (par défaut sur tablette, mémorisé) et « Récents » ; barre du bas sur téléphone (Accueil, Ma journée, Bons, Clients, Plus) qui se masque quand le clavier est ouvert ; palette de commandes Ctrl/⌘+K (pages, actions, clients, bons, équipements, contacts) et raccourcis clavier (`?` pour l'aide, `g` puis une lettre pour changer de page) ; fil d'Ariane, focus sur le titre à chaque changement de page. La recherche (`/api/search`) retourne aussi les bons de service (`work_orders`).

- **Accueil « Quoi faire maintenant » et premier lancement.** L'accueil affiche les bons en retard, ceux du jour, ceux à signer et ce qu'il faut surveiller (EPI expirés, maintenances en retard, stocks faibles), chacun avec son bouton d'action, quatre indicateurs cliquables et un graphique des interventions accessible (tableau de remplacement). Une panne de l'API affiche une erreur avec « Réessayer » au lieu d'un faux « Aucun client ». Sur une base vierge : liste de démarrage masquable (cochée d'après les données réelles) et, pour les administrateurs, jeu de données d'exemple fictives chargeable et supprimable. `/api/dashboard/summary` gagne de nouvelles clés (rétrocompatible) et lit « aujourd'hui » selon le fuseau de l'utilisateur.

## [0.0.18] - Installation en une ligne réparée et licence AGPL-3.0

- **Licence : AGPL-3.0.** Le dépôt est maintenant publié sous la licence GNU Affero General Public License v3.0 (fichier `LICENSE`, champ `license` des `package.json`, badge et section « Licence » des README). Qui héberge une version modifiée pour d'autres doit en publier le code source.
- **Correctif important : l'installation en une ligne** (`get-techibase.sh`) **échouait depuis la 0.0.11** (« compose file docker-compose.single.yml is invalid ») : le script ne déployait que les fichiers Compose du mode quatre conteneurs, alors que `install.sh` choisit par défaut le mode « un seul conteneur ». Il déploie maintenant tout le contenu du paquet et transmet `--single`, `--multi` et `--with-updater` à `install.sh`. Les versions 0.0.11 à 0.0.17 s'installent correctement avec ce script corrigé (il est lu depuis `main`, rien à refaire côté release). Essai complet vérifié : installation de la 0.0.15 avec les mises à jour en un clic, mise à jour vers la 0.0.17, puis retour en arrière, avec conservation du compte, des données et de la sauvegarde.
## [0.0.17] - COMPANY_NAME sous Docker

- Correctif : `COMPANY_NAME` (nom de la société dans l'en-tête des PDF des rapports d'intervention) est maintenant transmis par les fichiers Compose et documenté dans `.env.example`; il n'était lu que hors Docker.
## [0.0.16] - Nouveau README, wiki refait et procédure de release

- **Procédure de release** : `./scripts/release.sh X.Y.Z` prépare une version (date la section du CHANGELOG, met la version dans les six fichiers, commit `chore(release): vX.Y.Z` et tag annoté) ; le push du tag lance le workflow **Release**. Le workflow vérifie maintenant que chaque image publiée contient bien `linux/amd64` et `linux/arm64`, et la release GitHub joint `SHA256SUMS.txt`. Nouvelle page [Versions et releases](docs/versions-et-releases.md).
- **Wiki refait** : la page d'accueil reprend la présentation des autres projets du dépôt (bannière, état, listes groupées) et le menu latéral est groupé (Exploiter / Utiliser / Projet). Nouvelles pages dans docs/ : Maintenance et rappels, Ma journée, Rapports d'intervention, Journal d'audit, Mode sombre et FAQ, avec captures d'écran ; pages existantes mises à jour pour les versions 0.0.12 à 0.0.15.
- **README refait** : nouvelle présentation (bannière, badges, installation en une commande, tableau des fonctions, captures d'écran) en français et en anglais (`README.en.md`), avec quatre nouvelles captures (rapport signé, journal d'audit, mode sombre, « Ma journée » sur téléphone).

## [0.0.15] - Cycle de maintenance, Ma journée, rapports signés et journal d'audit

- **Cycle de maintenance et rappels** : un équipement peut avoir un cycle de maintenance (mensuel, trimestriel, semestriel, annuel, tous les 2 ans). Quand un bon de service de maintenance (généré automatiquement ou prévu à la date de prochaine maintenance) passe à « Terminé », la dernière maintenance est enregistrée et la prochaine est reportée d'autant. L'accueil affiche les listes « Maintenances en retard / à venir (30 j) » et « EPI expirés / bientôt expirés (30 j) ». La tâche quotidienne crée des notifications pour les administrateurs (sans doublon sur 7 jours) et le résumé par courriel (si configuré) inclut les maintenances à venir et les EPI expirés. Nouvelle colonne `equipment.maintenance_interval_months` (ajoutée automatiquement).
- **« Ma journée » (mobile)** : une page `/journee` (entrée « Ma journée » du menu) liste, pour le technicien connecté, ses bons de service en cours, du jour et en retard, plus ceux terminés aujourd'hui, avec le client, l'adresse (ouvre la carte), le téléphone (appel en un geste), les boutons **Démarrer** / **Terminer**, une note rapide ajoutée au journal du client et un lien vers les bons du client. Sur téléphone, un utilisateur non administrateur arrive sur cette page à l'ouverture de l'application. Nouvelles routes `GET /api/work-orders/my-day` et `POST /api/work-orders/:id/status` (réservée à la personne assignée ou à un administrateur).
- **Rapports d'intervention signés (PDF)** : depuis un bon de service, le technicien rédige un rapport (travaux effectués, pièces, temps passé, observations), le client signe à l'écran (zone de signature tactile ou souris, image PNG limitée à 64 Ko et vérifiée côté serveur), puis l'application génère un PDF (en-tête, client, bon de service, rapport, signature, date) à télécharger ou à joindre aux documents du client. Réservé à l'administrateur, au technicien assigné et au créateur du bon. Nouvelle table `service_reports` ; nouvelle dépendance `pdfkit` (JavaScript pur). Le nom en en-tête se règle avec `COMPANY_NAME` (par défaut « TechIBase »). La génération du PDF n'est pas disponible sur le déploiement Netlify (réponse 501) ; la rédaction et la signature y fonctionnent.
- **Journal d'audit** : nouvel onglet **Journal d'audit** dans Administration (administrateurs seulement), avec filtres (utilisateur, action, dates, texte libre), pagination et export CSV (protégé contre l'injection de formules). Sont maintenant enregistrés : connexions réussies et échouées (mot de passe et SSO), création, changement de rôle, changement de mot de passe et suppression d'utilisateurs, liens de comptes SSO, connexion et déconnexion d'Acumatica, suppression de clients et de documents, téléchargement de documents, et les accès au coffre-fort de mots de passe (qui a **affiché** ou **copié** quelle entrée, et quand, jamais le mot de passe lui-même ; l'historique est visible par entrée pour les administrateurs). L'adresse IP suit le réglage de proxy de confiance existant. Une écriture au journal qui échoue ne fait jamais échouer la requête. Les entrées de plus de `AUDIT_RETENTION_DAYS` jours (365 par défaut, `0` = tout garder) sont supprimées par les tâches quotidiennes. Nouvelles colonnes `ip`, `user_agent`, `target_type`, `target_id` sur `audit_log` (ajoutées automatiquement).

## [0.0.14] - Mises à jour en un clic (publication corrigée)

- **La version 0.0.13 n'a pas été publiée** : la construction de l'image de l'interface s'est bloquée sous émulation ; seules trois de ses images existent sur le registre, sans étiquette ni release GitHub. Cette version 0.0.14 contient tout ce que devait contenir la 0.0.13 (mises à jour en un clic, ci-dessous).
- **Mises à jour en un clic (facultatif)** : un nouveau conteneur « updater » (image `ghcr.io/installation-04/techbase-updater`) permet de mettre à jour TechIBase depuis l'onglet Système du panneau d'administration : sauvegarde d'abord, changement de `TECHIBASE_VERSION`, téléchargement et redémarrage, vérification, **retour automatique** à l'ancienne version si la nouvelle ne démarre pas, et bouton « Revenir à vX.Y.Z ». Désactivé par défaut ; activé par `./install.sh --with-updater` ; réservé aux installations par images publiées. Il reçoit l'accès au socket Docker (équivalent à root sur le serveur) : il est isolé, protégé par un secret, n'accepte que trois actions fixes et l'administrateur doit retaper son mot de passe. Chaque demande et son résultat sont inscrits dans un journal d'audit (`audit_log`). Testé de bout en bout avec Docker réel en CI (`scripts/updater-e2e.sh`).
- Les images multi-architectures sont construites sans émulation pour l'étape de construction de l'interface (npm et Vite tournent sur l'architecture native du serveur de construction) : une publication pouvait rester bloquée pendant des dizaines de minutes sous émulation QEMU (version 0.0.10).

## [0.0.13] - Non publiée

Cette version n'a pas été publiée (voir 0.0.14, qui contient ses changements).
## [0.0.12] - Panneau d'administration

- **Panneau d'administration** : une entrée **Administration** (administrateurs seulement) avec trois onglets. **Système** : version installée, dernière version publiée sur GitHub avec ses notes, type d'installation et commandes de mise à jour adaptées. **Utilisateurs** : la gestion des comptes, qui était la page « Utilisateurs » (`/users` redirige vers l'onglet). **Santé** : base de données, durée de fonctionnement, dernier passage des tâches quotidiennes, courriels et SSO, nombre de données, documents et espace disque. La vérification de version peut être désactivée avec `UPDATE_CHECK=false`. Nouvelle table `app_status` (créée automatiquement).
## [0.0.11] - Un seul conteneur

- **Un seul conteneur** : l'application web (nginx), l'API, le planificateur et PostgreSQL 15 tournent maintenant ensemble dans une seule image, `ghcr.io/installation-04/techbase`, avec un seul volume de données (`/data` : base de données et documents). C'est le mode par défaut d'une **nouvelle** installation (`./install.sh`, commande rapide) ; `./install.sh --multi` garde les quatre conteneurs. Une installation existante n'est jamais changée de mode (son `.env` est conservé) et continue de se mettre à jour ; la procédure pour migrer ses données est dans docs/installation.md. Sauvegarde et restauration en une commande (`techibase-backup`, `techibase-restore`), PostgreSQL externe facultatif (`DATABASE_URL`), HTTPS en option (`docker-compose.single.https.yml`). Les releases publient l'image tout-en-un en plus des deux images existantes.

## [0.0.10] - Installation en une commande, documentation, mode sombre et port 26591

- **Mode sombre** : un bouton dans l'en-tête (☀️ / 🌙 / automatique) choisit le thème clair, sombre ou celui du système ; le choix est mémorisé dans le navigateur et appliqué avant l'affichage, sans flash. Toutes les pages, fenêtres et formulaires sont adaptés ; le thème clair est inchangé.
- **Wiki GitHub synchronisé avec `docs/`** : un workflow publie la documentation dans l'onglet Wiki du dépôt à chaque changement de `docs/` sur `main` (noms de pages et liens adaptés, captures non dupliquées). `docs/` reste la source unique. Il faut d'abord activer les Wikis et créer une première page, une seule fois (voir `docs/versions-et-mises-a-jour.md`) ; d'ici là, le workflow n'affiche qu'un avertissement.
- **Port par défaut : 26591 au lieu de 80.** L'application web est maintenant publiée sur le port `26591` (`HTTP_PORT`), un port volontairement peu courant qui n'entre pas en conflit avec un autre service ; l'adresse d'une nouvelle installation est `http://localhost:26591`. `install.sh` l'affiche à la fin. **Mise à jour** : une installation existante garde son port, car son `.env` contient déjà `HTTP_PORT=80` (la commande `get-techibase.sh` ne modifie jamais le `.env`) ; seul un `.env` sans ligne `HTTP_PORT` passe de 80 à 26591 — ajoutez `HTTP_PORT=80` pour garder l'ancien port. Sur un nouveau serveur, ouvrez le port 26591 dans le pare-feu. Le test de bout en bout (`scripts/docker-smoke.sh`) et le workflow de release suivent le port du `.env`.
- **Installation en une commande** : `curl -fsSL https://raw.githubusercontent.com/Installation-04/Techbase/main/get-techibase.sh | bash` télécharge la dernière release (ou `--version X.Y.Z`), la déploie dans `./techibase`, génère le `.env` et démarre les conteneurs à partir des images publiées. Relancer la commande met à jour une installation existante en conservant le `.env` et les données.
- **Documentation** : un wiki dans `docs/` (installation, premiers pas, fiche client, bons de service, recherche et notifications, administration, versions et mises à jour, dépannage), illustré de captures d'écran faites sur des données fictives. Le README y renvoie et présente la nouvelle installation ; il appelle maintenant « Utilisateur » le rôle que l'interface affiche ainsi.
- Correctif : le graphique « Interventions (6 derniers mois) » du tableau de bord dessinait toutes ses barres à la même hauteur minimale (4 px) quel que soit le nombre d'interventions ; les hauteurs sont maintenant proportionnelles au mois le plus chargé.

## [0.0.9] - Images Docker versionnées, sécurité et correctifs

- **Releases Docker** : chaque version est publiée sous forme d'images sur le GitHub Container Registry (`ghcr.io/installation-04/techbase-backend` et `techbase-frontend`, amd64 et arm64) avec les étiquettes `X.Y.Z`, `X.Y`, `sha-…` et `latest`. Une version déjà publiée n'est jamais écrasée. Chaque release GitHub joint un paquet `techibase-vX.Y.Z-docker.tar.gz` pour installer sans cloner le dépôt (voir README, « Installer depuis les images publiées »).
- Le numéro de version est vérifié par la CI (trois `package.json` et leurs fichiers de verrouillage identiques, section correspondante dans ce journal) et se change avec `node scripts/bump-version.js X.Y.Z`. Le workflow `Release`, qui ne fonctionnait pas, est réécrit : tests, essai complet de la pile Docker, publication des images, puis release GitHub.
- **Netlify ne construit plus le projet** (`ignore = "exit 0"` dans `netlify.toml`, tous les contextes, production comprise). Le site Netlify existant continue de servir son dernier déploiement ; ses fonctions, dont la tâche quotidienne, continuent de s'exécuter jusqu'à ce que vous suspendiez le site dans Netlify.
- **Docker complet** : toute la plateforme tourne désormais dans des conteneurs — base de données, API, **planificateur** (nouveau : les bons de service préventifs et le résumé quotidien fonctionnaient seulement sur Netlify), et application web. HTTPS automatique en option (Caddy), sauvegarde/restauration documentées, `scripts/docker-smoke.sh` et un job CI qui vérifient l'ensemble de bout en bout.
- Les réglages du `.env` (SSO, courriels, Acumatica, `PUBLIC_URL`…) atteignent maintenant l'API sous Docker ; auparavant seuls 8 réglages sur 27 étaient transmis.
- Images durcies : API sans privilèges et dépendances de production seulement, vérifications de santé, nginx avec compression, cache long des fichiers fingerprintés et en-têtes de sécurité, port de l'API non publié sur l'hôte. `install.sh` n'annonce plus « prêt » si un service échoue.
- **À savoir en mettant à jour** : `JWT_SECRET` doit être défini dans `.env` (gardez votre valeur actuelle) ; voir README, « Mise à jour ».
- Sécurité : mise à jour de la dépendance `proxy-addr` (2.0.7 → 2.0.8, avis de gravité critique sur la détection d'adresses IP derrière un proxy) dans l'API, l'image Docker et la fonction Netlify.
- Correctif : un bon de service préventif terminé ou annulé n'est plus recréé chaque jour pour le même équipement.
- Correctif : modifier un EPI dont la quantité est 0 ne la remettait pas à 1 de force.
- Correctif : un mot de passe erroné (ou un courriel déjà utilisé à l'inscription, ou un jeton SSO refusé) ne recharge plus la page de connexion en effaçant le message d'erreur ; seule une session réellement expirée redirige vers la connexion.
- Correctif : les dates sans heure (prochaine maintenance, expiration d'un EPI, échéance d'un bon de service) s'affichaient un jour trop tôt au Québec, et changer le statut d'un bon de service pouvait décaler son échéance stockée d'un jour selon le fuseau horaire du serveur (typiquement un conteneur Docker réglé sur `TZ`). Elles sont maintenant transportées et affichées comme de simples dates `AAAA-MM-JJ`, et les champs de date des formulaires de modification sont de nouveau préremplis.
- Sécurité : les documents téléversés (HTML, SVG…) ne s'affichent plus dans l'application ; seuls les types sûrs (PDF, images, texte) s'ouvrent, le reste se télécharge. Téléversements de plus de 1 Mo acceptés derrière nginx.

## [0.0.7] - Schéma de base de données auto-réparateur

- La migration automatique du schéma (`netlify/database/migrations/`) reposait entièrement sur l'ancienne extension « Netlify DB », désormais remplacée par la fonctionnalité intégrée « Netlify Database ». Ce mécanisme d'application automatique ne s'est jamais déclenché sur le nouveau système, laissant la base de données sans les tables de l'application (seule une table `todo` de démonstration existait) — d'où l'erreur 502 sur toute requête touchant la base (ex. création de compte).
- Le schéma (`backend/src/db/schema.js`, `CREATE TABLE IF NOT EXISTS` partout) est maintenant appliqué automatiquement à chaque démarrage à froid de la fonction, quel que soit le mécanisme de provisionnement de la base — auto-réparateur, sans dépendance à une extension Netlify particulière.

## [0.0.6] - Correction de la connexion à Netlify Database

- Netlify a renommé son produit de base de données managée ; la variable d'environnement injectée est désormais `NETLIFY_DATABASE_URL` au lieu de `NETLIFY_DB_URL`. Le module `@netlify/database` (encore utilisé côté code) lisait l'ancien nom et échouait silencieusement, faisant retomber l'application sur une connexion Postgres locale inexistante — ce qui provoquait une erreur générique sur toute action touchant la base (ex. création de compte).
- `backend/src/db.js` lit maintenant `NETLIFY_DATABASE_URL` directement ; la dépendance `@netlify/database`, désormais inutile, a été retirée.
- Renommage de l'application affichée de « TechBase » à « TechIBase » (PR #12).

## [0.0.5] - Intégration ERP Acumatica par utilisateur

- L'intégration Acumatica est désormais **par utilisateur** : chaque utilisateur connecte et synchronise son propre compte/tenant Acumatica depuis l'onglet Intégrations d'une fiche client, au lieu de partager un seul jeu d'identifiants au niveau du déploiement.
- Les identifiants restent disponibles en repli optionnel (variables d'environnement `ACUMATICA_*`) pour un déploiement mono-tenant.
- PR: #10

## [0.0.4] - Intégration ERP Acumatica (aperçu)

- Première intégration ERP : synchronisation manuelle Clients ↔ Customers avec Acumatica (API REST contract-based, authentification par session).
- PR: #9

## [0.0.3] - Phase 2 : tableau de bord, analytique et notifications

- Tableau de bord avec indicateurs clés (interventions, équipements, bons de service).
- Système de notifications in-app et par courriel.
- PR: #8

## [0.0.2] - Bons de service, robustesse et terminologie

- Ajout des bons de service (BS) : création, assignation, suivi de statut, planification préventive automatique.
- Renommage de « ordre de travail » vers « bon de service (BS) / service order » dans toute l'interface, pour refléter l'usage envers les clients des entrepreneurs.
- Durcissement de la plateforme (validation des entrées, limites de débit, etc.).
- PRs: #6, #7

## [0.0.1] - Déploiement Netlify et authentification

- TechIBase déployé entièrement sur Netlify (Functions, Netlify DB, Netlify Blobs).
- Correction de la connexion cassée en production (`trust proxy` avec le limiteur de débit).
- Auto-inscription (le premier compte créé devient administrateur) et authentification SSO Google / Microsoft 365, en plus des comptes locaux.
- Numérotation de version bêta (`0.0.x`) ajoutée à l'application et à `GET /api/health`.
- PRs: #3, #4, #5
