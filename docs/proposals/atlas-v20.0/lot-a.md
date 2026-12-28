# Atlas v20.0 · Fondations V20-01 à V20-03

**État du 23 décembre 2026** · [Plan validé](README.md) · [Conception](conception.md) · [Procédure NAS cible](migration-nas.md)

**Branche de développement uniquement.** Base locale `origin/develop` à `2b09738`, après intégration de la PWA v19. Aucun changement de schéma, aucun accès au NAS et aucune publication. La branche ne doit pas être déployée. Le serveur se ferme avec le code 78 avant d’ouvrir un port, y compris devant une base v19 valide. Les clients actuels continuent d’utiliser leur version existante.

## V20-01 · Routes et contrat de session

Le [registre](../../../backend/src/routePolicy.ts) classe **65 couples méthode et chemin** lorsque la connexion historique et l’interface statique sont présentes. Les alias HEAD reprennent la classe de GET. Le contrôle `onRoute` refuse une déclaration inconnue, y compris dans un plugin Fastify. Le test inverse vérifie qu’aucune entrée n’est devenue obsolète. Il s’agit du contrat à appliquer en V20-05 à V20-11. Les anciennes routes n’appliquent pas encore les droits des futurs comptes.

| Classe | Nombre | Autorisation cible |
|---|---:|---|
| `shell` | 1 | Fichiers publics de l’interface, sans données personnelles |
| `public` | 3 | Santé minimale, état de session et connexion |
| `session` | 1 | Déconnexion de la session courante |
| `member` | 8 | Membre actif, catalogue et services communs, résultats d’import privés |
| `admin` | 6 | Gestion des clés RAWG et IGDB réservée à l’administrateur |
| `collection` | 32 | Propriétaire de la collection, y compris Steam, tâches et statistiques |
| `media` | 14 | Propriétaire de la fiche et du média, y compris copies, photos et miniatures |

Le type `SessionV20` sépare l’état anonyme de la réponse authentifiée. La version du protocole est 20. Le cookie opaque sera le justificatif de session. La référence publique `contextId` servira à détecter un onglet périmé, le jeton CSRF à protéger les mutations. Le serveur résoudra la collection depuis la session. Les identifiants retournés à l’interface ne permettent pas de la sélectionner. Voir le [contrat des routes](conception.md#3-identité-cycle-de-vie-et-api).

Le [prototype HTTPS](../../../backend/test/steamReturn.test.ts) utilise un certificat éphémère, un port libre sur la boucle locale et un résultat Steam simulé. Le retour fonctionne sans cookie, la confirmation exige la session initiale. Un état incorrect, le rejet simulé du fournisseur, un autre compte et la réutilisation sont refusés. Aucun vérificateur de test ne fait partie de l’image serveur.

**Reste à valider pour V20-10** — la preuve [OpenID de Steam](https://partner.steamgames.com/doc/features/auth), l’origine HTTPS du proxy, le comportement réel du navigateur et les délais de retour. La maquette ne contacte ni Steam ni un NAS. L’essai réel nécessite une instance de préproduction isolée, un domaine de retour et un compte Steam de test. Ne pas enregistrer un identifiant Steam à partir des seuls paramètres reçus dans la redirection.

## V20-02 · Inventaire de référence

Les [bases d’essai](../../../backend/test/legacyFixture.ts) sont recréées à la demande à partir des migrations historiques inchangées. Aucun fichier de base n’est versionné. Les schémas 1 à 7 couvrent le modèle physique et les consoles. Le schéma 8 ajoute les informations personnelles et les photos des jeux. Les migrations 9 à 12 ajoutent les données Steam, les favoris virtuels, les relevés de durée puis l’historique des mouvements. Le mot de passe commun appartenait à la configuration du serveur.

| Schéma | Configurations testées | Tables métier | Fichiers médias | Résultat des deux essais |
|---|---|---:|---:|---|
| 7 | Avec et sans mot de passe | 2 | 3 | Base intacte, changement détecté |
| 8 | Avec et sans mot de passe | 2 | 6 | Base intacte, changement détecté |
| 12 | Avec et sans mot de passe | 8 | 6 | Base intacte, changement détecté |

Le rapport JSON comprend la version, les compteurs par statut, les sommes en centimes et minutes, les empreintes des lignes triées avec leur type, les séquences d’identifiants, les volumes et empreintes des médias, les références manquantes, les fichiers sans référence et une empreinte des réglages locaux. Il exclut les noms de fichier, textes personnels, identifiants et valeurs des clés. Les sommes peuvent être sensibles. Conserver le rapport dans un espace privé.

L’inspection vérifie le schéma par comparaison à une base de référence en mémoire, l’intégrité SQLite et les clés étrangères. Elle lit une copie arrêtée. Seuls la base et son éventuel WAL sont dupliqués dans un répertoire temporaire privé, puis interrogés en lecture seule. L’index partagé est reconstruit dans cet espace et les fichiers temporaires sont retirés à la fin. Les médias sont lus par blocs. Prévoir un espace temporaire suffisant et protégé. Le contrôle de changement de fichiers ne remplace pas l’arrêt préalable.

**Limites actuelles** — `verify` compare deux inventaires d’un même schéma historique. La projection des colonnes v20 et la preuve du rattachement à un seul propriétaire relèvent de V20-04. Un schéma non prévu, une contrainte différente, un média requis manquant, une erreur d’intégrité ou un chemin dangereux interrompent la validation. Les fichiers non référencés sont comptés et conservés.

## V20-03 · Démarrage et maintenance

Le [contrôle de démarrage](../../../backend/src/maintenance/startup.ts) consulte l’en-tête du fichier sans ouvrir SQLite. Il distingue volume incorrect, base illisible, journal à inspecter hors ligne, révision inconnue et migration requise. L’en-tête ne peut jamais accorder un accès. Seules les bases en mémoire des tests sont créées et migrées automatiquement. La bibliothèque de mot de passe génère un sel par mot de passe avec Argon2id, 19 Mio, deux passes et un degré de parallélisme. Deux calculs simultanés sont admis dans le processus. La mesure sur le matériel cible reste à effectuer.

Depuis `backend/`, les commandes suivantes exécutent les vérifications sur des données fictives. Utiliser Node 22 avec les dépendances installées et OpenSSL disponible.

```sh
npm run typecheck
npm test
npm run test:maintenance
node dist/maintenance/cli.js --help
```

Le [programme de maintenance](../../../backend/src/maintenance/cli.ts) exige un chemin explicite. Pour un essai manuel, utiliser exclusivement une **copie arrêtée isolée** et un répertoire privé de résultats extérieur à cette copie. L’outil n’utilise pas implicitement `DATA_DIR`.

```sh
node dist/maintenance/cli.js inspect --copy ./fixture > ./reports/reference.json
node dist/maintenance/cli.js verify --copy ./fixture --against ./reports/reference.json
```

Le code de sortie 0 indique un succès, 1 une anomalie ou une comparaison négative, 64 un appel incorrect et 78 une opération indisponible. Les commandes `init`, `migrate`, `activate` et `recover` sont réservées et refusées. Aucune commande ne demande de mot de passe pour ce lot.

## Preuves et suite

Sur Docker Desktop local, Linux x86-64, Node 22.23.5, réseau externe coupé pendant les tests, le contrôle TypeScript et la compilation passent. **394 tests backend dans 22 fichiers** ont réussi, ainsi que les six scénarios du [test des points d’entrée compilés](../../../backend/test/maintenance-smoke.ts). Ce dernier vérifie aussi les montages absents et les schémas futurs. Les tests de conservation couvrent notamment une note changée à nombre de lignes identique, un relevé déplacé, un journal WAL non vidé, une séquence modifiée, une photo manquante ou remplacée à taille identique et un secret de service changé.

Les vérifications sont inscrites dans `scripts/check.sh` et la CI. Les images ARM64, le frontend, l’OCR réel, la CI distante et la restauration sur le NAS n’ont pas été exécutés pour ce lot backend.

**Prochaine étape** — V20-04 doit créer le schéma propriétaire et les contrôles de reprise sur les données fictives. Maintenir le verrou de démarrage jusqu’à la validation de l’état de l’installation et de l’isolation des routes. Ne pas réactiver le serveur historique sur une base multi-utilisateur.
