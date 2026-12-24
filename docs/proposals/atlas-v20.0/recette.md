# Atlas v20.0 · Recette et ouverture des comptes

**Décision actuelle — conserver la v19 en production.** Cette branche permet de répéter la migration sur un volume isolé. Aucune opération sur la collection réelle, aucune publication et aucune ouverture du service n’ont été réalisées.

[Plan](README.md) · [Conception](conception.md) · [Procédure NAS et plan de retour](migration-nas.md)

## Changements visibles

- Chaque personne possède un compte et une collection. Le propriétaire initial récupère les jeux, consoles, souhaits, notes, images et données Steam migrées. Un nouveau membre commence avec une collection vide.
- Dans **Settings → My account → Manage users**, l’administrateur crée une invitation valable 24 h, peut l’annuler, suspendre ou réactiver un membre. Il ne voit pas la collection du membre. Seul l’administrateur gère RAWG et IGDB.
- Le membre choisit **Use invitation** et conserve son code de secours. La récupération exige ce code et un code d’administration valable 30 minutes. Le mot de passe est ensuite remplacé, les sessions sont révoquées et un nouveau code de secours est affiché.
- **Switch account** ferme la collection. Hors connexion, la reprise reste verrouillée jusqu’à la révocation de la session sur le serveur. La copie locale demande un nouveau consentement en v20. Elle contient les notes et les montants. La réserver à un appareil de confiance. La suspension à distance ne peut effacer un appareil déconnecté.
- Le protocole 20 refuse les anciens clients. Sur chaque appareil, installer la mise à jour en ligne, fermer les anciens onglets, rouvrir Atlas puis vérifier le compte avant de réactiver la copie locale. Si l’effacement est bloqué, fermer les onglets v19 puis réessayer.

## Steam par membre

**Le SteamID64 et la clé Web API personnelle sont tous les deux requis pour importer ou synchroniser.** Le compte Atlas fonctionne sans Steam. Le propriétaire migré conserve sa liaison, ses jeux, ses historiques, ses exclusions et sa fréquence de synchronisation. Les tâches automatiques ignorent les collections sans clé. Conserver l’ancienne variable `STEAM_API_KEY` uniquement dans la configuration protégée de retour v19.

1. Définir `ATLAS_PUBLIC_ORIGIN` avec l’origine HTTPS exacte de la copie de test, sans chemin. Configurer le proxy pour transmettre le bon hôte et protocole. Activer `TRUST_PROXY` uniquement si les connexions passent par le proxy de confiance. Éviter la journalisation des paramètres du retour Steam, des en-têtes et des corps sensibles.
2. Chaque membre ouvre **Settings → My Steam library**. Pour une nouvelle liaison, choisir **Verify with Steam**. Revenir dans le même profil. Le serveur vérifie la réponse directement auprès de Steam puis demande confirmation depuis le contexte d’origine. Une liaison migrée n’exige pas cette étape.
3. Saisir sa propre [clé Web API](https://steamcommunity.com/dev/apikey) dans le champ masqué puis choisir **Test and save**. L’échec du test préserve la configuration précédente. Le test vérifie l’accès à la bibliothèque. La preuve du SteamID provient d’OpenID. Une lecture réussie d’une bibliothèque publique ne certifie pas l’identité de l’émetteur de la clé.
4. **Remove personal key** arrête la planification et conserve les données. Révoquer également la clé chez Steam si elle a été divulguée.

La table `steam_credentials` du schéma 13 conserve la clé chiffrée avec AES-256-GCM et une empreinte unique. Le chiffrement lie chaque secret à sa collection et à son SteamID64. La clé de chiffrement aléatoire du serveur se trouve dans `steam-vault.key` avec des droits privés. Conserver ce fichier avec la sauvegarde complète, propriétaire et droits compris. Un opérateur qui détient à la fois la base et ce fichier peut déchiffrer les clés. Protéger la sauvegarde en conséquence. Une base seule ne suffit pas pour rétablir les synchronisations.

Les candidats intermédiaires v20-04 sans cette table doivent être recréés dans une nouvelle destination depuis leur source arrêtée. Aucune réparation implicite au démarrage.

## Répétition locale sans production

La CLI compilée réside dans `backend/dist/maintenance/cli.js`. Les exemples suivants s’exécutent depuis le répertoire `backend`, dans un terminal privé avec Node 22 et les dépendances natives. Dans l’image, le répertoire est `/app/backend`. Employer un montage de travail indépendant, sans volume de production. Les répertoires parents et le dossier de rapports doivent exister. Les chemins ci-dessous sont fictifs.

- **S** est une copie complète arrêtée. **B** est une deuxième sauvegarde intacte. Placer les rapports hors de ces répertoires. Ne jamais copier uniquement le fichier principal SQLite.
- **C** est une destination neuve sur un volume privé. Réserver assez d’espace pour la copie de travail, la vérification temporaire et une restauration séparée **R**.
- Arrêter toute écriture sur les copies utilisées par les commandes. Exécuter avec le propriétaire des fichiers et un masque de création restrictif. Les commandes de création et de récupération demandent les identifiants au terminal. Garder les secrets hors des commandes, captures et journaux.

```sh
umask 077
node dist/maintenance/cli.js inspect --copy /work/S > /work/reports/source.json
node dist/maintenance/cli.js verify --copy /work/B --against /work/reports/source.json
node dist/maintenance/cli.js migrate --copy /work/S --against /work/reports/source.json --target /work/C
node dist/maintenance/cli.js verify --copy /work/C --against /work/reports/source.json
node dist/maintenance/cli.js inspect --copy /work/C > /work/reports/candidate.json
```

Arrêter à la première sortie non nulle. Vérifier `ok`, le schéma 13, l’état `validation`, le propriétaire unique et le rapprochement des lignes et médias. Une nouvelle exécution de la même migration vérifiée est idempotente. Une interruption peut laisser un répertoire temporaire privé. Préserver la source, diagnostiquer l’écart et recommencer vers une destination neuve. Pour une création sans historique, remplacer la migration par `node dist/maintenance/cli.js init --target /work/C` puis produire le rapport candidat.

1. Monter uniquement C sur `/data`. Activer `ATLAS_VALIDATION=1` et restreindre le réseau au seul opérateur. Contrôler les listes, photographies et courbes. La base est en lecture seule. Les sessions restent temporaires. La santé indique `ready: false`, donc le conteneur ne doit pas recevoir de trafic public.
2. Arrêter la validation. Restaurer B sur R, vérifier R avec le rapport source puis démarrer l’ancienne version sur R seule. Comparer les inventaires, vérifier les images et mesurer les délais. Arrêter cette instance. Les anciennes commandes et variables restent réservées à la v19.
3. Sur **la copie de répétition isolée**, après comparaison conforme et vérification de la restauration, tester l’activation explicite. Le fichier attendu est le rapport produit par `inspect` sur C, sans enveloppe de sortie de `migrate`.

```sh
node dist/maintenance/cli.js activate --target /work/C --against /work/reports/candidate.json
```

Redémarrer cette copie en mode normal avec `ATLAS_VALIDATION=0`. La configuration Compose désigne le volume v20 préparé avec `DATA_PATH` ou `DEV_DATA_PATH`. Retirer les anciennes variables de connexion et de clé Steam. Le démarrage refuse un répertoire absent, une ancienne base et un candidat non activé. Les commandes d’inventaire et de conservation s’appliquent aux sources historiques et au candidat initial. Elles ne servent pas à reconvertir une instance active.

Pour récupérer l’administrateur d’une instance v20 active arrêtée, effectuer une sauvegarde à froid, puis lancer localement `node dist/maintenance/cli.js recover --target /work/C`. Les sessions et codes concernés sont révoqués. Restreindre l’accès au terminal et à la sauvegarde.

**Limite du retour arrière** — dès l’activation, chaque écriture ou tâche planifiée peut introduire des données absentes de B. Suspendre les écritures et conserver la v20 avant toute décision de reprise. Une ancienne image ne doit jamais ouvrir C.

## Preuves et limites

| Contrôle sur données fictives | Résultat local |
|---|---|
| Tests et compilation | 410 tests backend et 491 tests frontend réussis. Vérifications TypeScript et compilation PWA réussies. Les tests de rendu côté serveur signalent encore des avertissements React sur `useLayoutEffect`. |
| Docker et Compose | Compilation Buildx de la cible principale amd64 et arm64, avec ouverture SQLite en mémoire et hachage puis vérification Argon2 dans les deux images. Trois configurations Compose validées avec les seules valeurs d’exemple. |
| Comptes, sessions, médias, collections, Steam, statistiques | Tests API avec SQLite, trois identités et fournisseurs simulés. Invitations concurrentes, suspension pendant un import et deux clés distinctes sur planification vérifiées. |
| Migration des schémas 7, 8 et 12 | Avec et sans ancien mot de passe. Arrêt forcé, reprise, refus des entrées divergentes, activation, redémarrage et récupération testés. |
| Restauration réelle du code v19 sur une copie indépendante | 7, 8 et 12. Identifiants physiques et statistiques comparés. Pour 7 et 8, date de début de suivi vérifiée dans la fenêtre de migration, car aucun historique Steam antérieur n’existe. |
| PWA Chromium et WebKit | Remplacement du service worker v19, invalidation de l’ancienne copie, invitation, deuxième profil, changements de compte, perte et retour du réseau. Largeurs de 390, 820 et 1 366 px. |
| Publication | Aucune image publiée, aucune branche de livraison créée. Les versions des paquets restent celles de la branche de travail. |

Exemple de répétition sur de très petits volumes synthétiques, en millisecondes. La migration inclut le contrôle, l’activation et une première lecture. La restauration inclut la copie, la comparaison et l’ouverture de la v19. Ces durées ne permettent pas d’estimer une indisponibilité du NAS.

| Schéma | Source en octets | Candidat en octets | Migration | Restauration |
|---|---:|---:|---:|---:|
| 7 | 37 118 | 266 494 | 335 | 71 |
| 8 | 37 328 | 266 704 | 184 | 60 |
| 12 | 74 192 | 266 704 | 165 | 34 |

Pour reproduire, compiler séparément le backend et le frontend v19, puis les deux projets v20. Depuis la racine v20, utiliser `bash scripts/qa-upgrade.sh /chemin/v19/backend/dist`. Avec Playwright et ses deux navigateurs installés dans QA, exécuter `ATLAS_QA_V19_DIST=/chemin/v19/frontend/dist node qa/multiuser.mjs`. Aucun argument n’accepte une collection réelle.

**Avant toute ouverture** — tester le retour réel de Steam et deux clés personnelles dans deux profils via le proxy HTTPS de test, vérifier une installation sur iPad réel, répéter sur une copie privée indépendante avec la véritable arborescence et mesurer espace et temps de retour. La décision d’activation de production reste distincte.
