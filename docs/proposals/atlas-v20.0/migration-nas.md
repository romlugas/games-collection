# Atlas v20.0 · Migration de la collection sur Synology

[Plan et tâches](README.md) · [Conception technique et recette](conception.md)

**Procédure à implémenter puis à répéter avant la mise à jour.** Les outils désignés ci-dessous sont des livrables de la v20.0. Ce document ne suppose ni accès au NAS, ni version installée, ni volume de données connu.

**Cible.** Toute la collection actuelle appartient à ton premier compte, créé localement avec le rôle administrateur. Les autres comptes commenceront vides. Si des proches ont déjà utilisé le mot de passe commun, le schéma historique ne permet pas de reconnaître leurs fiches. Aucun tri automatique ne sera tenté.

Accès direct à la [preuve de conservation](#3-preuve-de-conservation), à la [répétition](#4-répétition-avant-le-jour-de-la-bascule), à la [bascule](#5-bascule-de-production) et au [retour arrière](#6-retour-arrière-et-suivi).

> Pour les commandes effectivement livrées et les conditions d’ouverture, suivre [la fiche de recette](recette.md).

## 1. Décision de migration

Travailler sur une copie intégrale arrêtée de `/data`. Conserver l’original, l’image précédente et une sauvegarde indépendante jusqu’à validation de la nouvelle sauvegarde. Aucun déplacement de photo et aucun téléchargement de métadonnées pendant la conversion.

| Repère | Usage | Protection |
|---|---|---|
| **S** · source | Dossier actuellement monté dans le conteneur | Arrêté et laissé intact à partir de la copie finale |
| **B** · sauvegarde | Copie intégrale de S avec empreintes et configuration protégée séparément | Support indépendant, accès restreint, jamais monté en écriture dans Atlas |
| **T** · essai | Restauration de B pour répétition et tests destructifs sur des données de test | Réseau isolé, aucun accès des utilisateurs, jamais promu en production |
| **C** · candidate | Nouvelle copie de la sauvegarde finale, convertie avec la version épinglée | Seule cible de la migration de production, puis seul volume actif |
| **R** · restauration | Nouvelle restauration de B pour l’ancienne image | Répertoire vierge distinct de S, T et C |

Conserver uniquement les copies nécessaires à chaque étape. Calculer le besoin d’espace à partir de la taille de chaque copie simultanée, du pic mesuré de SQLite pendant la reconstruction, du journal WAL et de la marge d’exploitation du NAS. Si le volume est trop petit, prévoir un autre support ou repousser la bascule. Ne jamais sacrifier la sauvegarde ou convertir S sur place.

### Détecter la source réelle

Relever l’image exacte et son empreinte, le montage hôte vers `/data`, la valeur de `DATA_DIR`, l’utilisateur du conteneur, le fuseau, le port, la configuration du proxy et la version de schéma `PRAGMA user_version` sur copie. Le nom commercial et le numéro de schéma évoluent séparément.

| État constaté | Traitement prévu |
|---|---|
| Schéma 12 conforme, comme `v0.18.0` et la référence v19 `2b09738` | Inventorier et appliquer directement la migration multi-utilisateur. |
| Schéma 7 ou 8 conforme, comme `v0.17.1` ou le dossier de travail local | Exécuter les migrations historiques manquantes sur copie jusqu’à 12. Vérifier les colonnes d’origine, les nouveaux champs par défaut et la création des tables Steam vides. Produire ensuite un inventaire de référence au schéma 12. |
| Schéma intermédiaire ou antérieur différent, même si le numéro paraît connu | Vérifier les tables, colonnes et contraintes contre une version identifiée. Ajouter un jeu de données et répéter le trajet correspondant avant autorisation. |
| Base absente, vide de façon inattendue, illisible, divergente ou plus récente que l’outil | Arrêter. Contrôler le montage et identifier la bonne image. Ne jamais créer une nouvelle base à la place de l’ancienne. Une installation neuve exige une commande distincte. |
| Base v20 déjà convertie | Vérifier la révision, l’identifiant d’opération et l’état. Reprendre la validation ou démarrer normalement, sans nouvelle attribution. |

## 2. Ce que l’outil doit livrer

Intégrer un outil local au conteneur de l’application, utilisable hors réseau en mode maintenance, avec saisie interactive protégée. Ne jamais inclure les secrets dans les arguments, l’historique de terminal ou le rapport. Les intitulés ci-dessous décrivent le contrat attendu.

| Opération prévue | Entrées et résultat |
|---|---|
| `inspect` | Examiner une copie en lecture seule, sans appeler l’actuel `openDatabase()` qui migre automatiquement. Produire un manifeste protégé avec version, compteurs, empreintes et anomalies. |
| `init` | Créer explicitement une installation vide et son premier compte. Refuser toute base ou tout répertoire de données déjà utilisé. |
| `migrate` | Vérifier l’empreinte de la source attendue, les chemins distincts et l’absence de serveur actif sur la cible. Demander l’identité et le nouveau mot de passe. Créer le propriétaire et convertir la copie en état de validation. |
| `verify` | Comparer au manifeste préalable, contrôler l’intégrité, les relations et l’affectation unique. Retourner un code d’échec pour tout écart bloquant. Ne publier que les résultats agrégés. |
| `activate` | Sur serveur arrêté, vérifier le rapport lié à cette base et à cette opération. Passer en exploitation après accord de bascule. Refuser une autre source ou un rapport périmé. |
| `recover` | Secours local ultérieur, distinct de la migration. Ne jamais recréer un propriétaire ou réattribuer sa collection pour réinitialiser son accès. |

Le serveur ordinaire ne lance jamais automatiquement la conversion multi-utilisateur. Avant activation, n’autoriser que le premier compte en mode de vérification, via accès restreint, avec lecture de sa collection. Autoriser les écritures techniques nécessaires à la session. Bloquer les mutations métier, invitations, tâches planifiées, appels externes et synchronisations hors ligne. Distinguer processus vivant et service prêt à recevoir les utilisateurs dans le contrôle de santé Docker.

### Séquence de conversion à coder dans le backend

1. **Préparer.** Vérifier les chemins réels et montages, les droits et la révision. Verrouiller la cible. Conserver les migrations 1 à 12 inchangées. Sur une ancienne copie prise en charge, les exécuter avant la nouvelle migration et établir un second point de comparaison. Ne pas démarrer Fastify ni les tâches Steam.
2. **Ouvrir une transaction d’écriture.** Préparer le mot de passe hors transaction. Sous verrou, revérifier la révision, créer les tables d’identité, une installation, exactement un utilisateur administrateur et sa collection. Employer l’identifiant réellement créé pour toutes les insertions. Ne jamais conserver un propriétaire implicite par défaut.
3. **Reconstruire les tables.** Copier explicitement les colonnes des huit tables métier vers les nouvelles structures. Copier les parents avant les enfants, conserver les clés primaires et les compteurs d’auto-incrément, y compris si le dernier ID a été supprimé. Reconstruire les références composites de Steam sans perdre les échantillons par cascade.
4. **Préserver l’historique.** Désactiver les anciens déclencheurs de comptage pendant la reconstruction. Recopier les événements de `virtual_library_changes` tels quels. Supprimer les anciennes tables enfants avant leurs parents, terminer les renommages et recréer les index et déclencheurs uniquement après la copie. Ne générer aucun nouvel import, ajout ou retrait historique.
5. **Indexer les médias.** Extraire les chemins locaux des champs de jeux, de consoles et des emplacements photo. Créer les références privées sans réécrire les fichiers. Conserver les URL externes comme métadonnées. Rejeter une référence ambiguë, un chemin sortant du dossier ou un média requis inaccessible. Recenser séparément les fichiers sans référence, sans les supprimer ni les exposer.
6. **Contrôler et valider.** Vérifier l’égalité des projections métier, l’unicité du propriétaire, les compteurs, les clés étrangères et l’intégrité. Enregistrer ensemble la révision cible et l’état de validation. À la moindre anomalie, annuler la transaction et garder la source intacte. Utiliser la [procédure SQLite de reconstruction de tables](https://sqlite.org/lang_altertable.html) pour les changements de contraintes. Si une suspension des clés étrangères est nécessaire, la limiter à la connexion de migration avant transaction et les réactiver systématiquement après.
7. **Rouvrir et vérifier.** Fermer la connexion, rouvrir avec clés étrangères actives et relancer tous les contrôles sur disque. Un échec après validation SQL maintient la cible hors exploitation. Une relance déterministe doit reconnaître une opération terminée. En cas d’état douteux, repartir d’une copie fraîche de B.

## 3. Preuve de conservation

Une simple comparaison du nombre de jeux ne suffit pas. Construire, par table, une représentation déterministe des anciennes colonnes triées par clé historique, avec conservation des types, valeurs nulles et chaînes JSON. Comparer les empreintes SHA-256 de ces projections avant et après, en vérifiant séparément le rattachement au propriétaire. Pour le singleton Steam, comparer ses valeurs fonctionnelles en excluant l’ancien identifiant constant. Pour les sources antérieures à 12, distinguer les valeurs historiques des champs créés par les migrations suivantes.

| Contrôle | Critère d’acceptation avant ouverture |
|---|---|
| Base et propriété | `PRAGMA integrity_check` renvoie `ok`. `PRAGMA foreign_key_check` ne renvoie aucune ligne. Un administrateur, une collection, zéro ligne métier sans rattachement ou rattachée ailleurs. |
| Jeux et consoles | Identifiants, dates, plateformes, statuts, notes, favoris, progression, exemplaires, accessoires et numéros de série identiques. Compter séparément jeux possédés, consoles possédées et chaque liste de souhaits. |
| Valeur et temps | Prix d’achat et estimations en centimes, durées en minutes et valeurs absentes conservés. Comparer aussi les agrégats par plateforme et par statut. |
| Steam et activité | Même SteamID, réglages, dernière réussite, prochaine exécution, licences par fournisseur, exclusions, rapports, échantillons et mouvements. Comparer les statistiques sur une période fixe avec le même fuseau. |
| Fichiers | Même inventaire relatif, tailles et empreintes des fichiers de `covers/`, y compris logos et photos. Toutes les références locales résolues. Aucun fichier absent ni ajouté pendant la conversion. |
| Services | Conserver `rawg-key` et `igdb-credentials` s’ils existent. Préserver séparément les variables et secrets d’exploitation, dont l’ancienne clé Steam réservée au retour arrière v19. En v20 chaque utilisateur saisit sa clé dans son compte. Inclure `steam-vault.key` dès sa création dans les sauvegardes v20. Tester la présence et les droits de lecture sans imprimer les valeurs. |
| Authentification et clients | Les anciens cookies sont refusés. Une reconnexion v20 est nécessaire sur chaque appareil. Les anciennes copies hors ligne ne sont jamais importées dans la base du NAS. |

Seuls les champs de structure prévus peuvent changer. Les fichiers techniques SQLite, les sessions neuves et les identifiants ajoutés ne participent pas aux empreintes métier. Les manifestes détaillés restent sur un support privé. Aucun export réel, secret, numéro de série ou capture de la collection dans Git ou la CI.

## 4. Répétition avant le jour de la bascule

1. **Tester les outils sur des bases fictives.** Inclure une base neuve, une base valide sans jeux, une collection volumineuse, une source sans `APP_PASSWORD`, une source protégée, des photos et des historiques. Simuler disque plein, interruption avant validation, redémarrage après validation et absence d’un média. Contrôler que chaque erreur laisse S utilisable.
2. **Préparer le NAS.** Identifier le chemin réel dans Container Manager ou Portainer, l’image d’origine épinglée et les paramètres de l’ancienne pile. Sauvegarder la configuration et les secrets hors du dépôt. Désactiver les mises à jour automatiques pendant l’opération. Vérifier les droits de lecture et d’écriture du couple `PUID` et `PGID` sur les cibles.
3. **Prendre une première sauvegarde à froid.** Attendre la fin des imports et de la synchronisation Steam. Arrêter proprement l’application et vérifier qu’aucun autre processus n’écrit dans S. Copier le répertoire complet, y compris les fichiers cachés et les éventuels `games.db-wal` et `games.db-shm`. Vérifier l’archive et ses empreintes, puis relancer l’ancienne version sur S pendant la répétition. Le [journal WAL fait partie de l’état SQLite](https://sqlite.org/wal.html) et ne doit pas être retiré à la main.
4. **Restaurer B vers T.** Exécuter l’inventaire et la conversion sur T avec un identifiant de test et un secret propre à l’essai. Isoler l’instance de tout service externe, désactiver les mises à jour, les tâches Steam et les accès publics. Utiliser un autre port et une origine de navigateur distincte de la production. Vérifier les rapports, redémarrer deux fois et confirmer la conservation.
5. **Tester la vie à deux comptes sur T uniquement.** Ouvrir les écritures sur cette copie isolée après vérification. Créer un membre fictif par invitation, confirmer que ses listes sont vides, ajouter un jeu au même titre, tester les accès croisés et la déconnexion. Refaire la comparaison sur la seule collection du propriétaire. Ne pas transférer ces comptes ni les changements de test vers C.
6. **Restaurer B vers R.** Lancer l’image précédente avec ses réglages d’origine en réseau isolé, sans synchronisation externe. Vérifier l’inventaire, l’accès d’origine, les photos et quelques fiches représentatives. Mesurer la durée avant remise en service. L’actuel `scripts/qa-upgrade.sh` redémarre une version antérieure sur un volume déjà migré. Remplacer ce scénario pour la v20 par une restauration dans R.
7. **Fixer la fenêtre.** Mesurer séparément arrêt, sauvegarde vérifiée, restauration vers C, conversion, contrôles et redémarrage. Ajouter une marge et réserver le temps mesuré du retour arrière. Définir l’heure limite de décision en soustrayant ce délai de restauration de la fin de la fenêtre. L’essai se termine par un rapport et la protection ou le retrait maîtrisé des copies d’essai.

## 5. Bascule de production

| Étape | Action | Condition de poursuite |
|---|---|---|
| 1 · Geler | Prévenir les utilisateurs, fermer les onglets et la PWA, suspendre les accès via le proxy, attendre les opérations en cours puis arrêter l’ancienne application. | Aucun autre processus n’écrit sur S. L’ancienne image et la pile restent disponibles. |
| 2 · Sauvegarder | Produire une **nouvelle** sauvegarde finale B de S. Vérifier les empreintes. Créer C à partir de cette sauvegarde et contrôler son inventaire initial. | La copie correspond au dernier état réel. L’essai T ne sert jamais de source. |
| 3 · Convertir | Sur C, lancer la migration locale avec le véritable identifiant choisi et un nouveau mot de passe. La récupération de l’administrateur passe par le terminal local. Retirer `STEAM_API_KEY` et `APP_PASSWORD` de la pile v20 et le conserver uniquement dans la configuration protégée de retour arrière. | Un seul propriétaire. Rapport de conservation entièrement conforme. |
| 4 · Vérifier | Démarrer la candidate en validation derrière un accès restreint. Se connecter, consulter une fiche avec photo, une console avec accessoires, les souhaits, la bibliothèque virtuelle et les statistiques. Redémarrer puis répéter la vérification. | Ni écriture métier ni import automatique. Les données concordent. L’ancien accès est refusé. |
| 5 · Décider | Arrêter la candidate, contrôler à nouveau le rapport, l’heure limite et la capacité de restaurer B. Consigner l’autorisation d’ouvrir les écritures. | Tout écart, temps insuffisant ou restauration non prouvée conduit au retour arrière. |
| 6 · Activer | Configurer le montage de C dans la pile v20. Portainer utilise `DATA_PATH`. Pour Compose local, adapter explicitement le montage `./data:/data`. Vérifier le chemin résolu et l’image épinglée, activer C puis démarrer la pile. | Une seule instance, une seule cible C. Vérifier la connexion et les indicateurs de santé avant de rouvrir le proxy. |
| 7 · Accompagner | Mettre à jour la PWA sur chaque appareil, nettoyer les anciens profils partagés, se reconnecter et réactiver volontairement le hors-ligne. Inviter ensuite les membres. | Chaque membre démarre vide. Le propriétaire conserve sa collection. La première synchronisation planifiée est surveillée. |

**Point de décision.** L’activation de C marque la fin du retour arrière garanti sans perte de nouvelles opérations. Même avec le proxy fermé, une tâche planifiée peut alors modifier la collection. À la reprise, exécuter au plus une synchronisation par collection en retard, sans rejouer toutes les échéances manquées.

## 6. Retour arrière et suivi

### Avant activation

1. Maintenir les accès fermés, arrêter la candidate, conserver C et son rapport pour diagnostic. Vérifier que la source d’origine n’a pas été modifiée.
2. Restaurer B dans R et vérifier ses empreintes. Si S est strictement intacte et contrôlée, elle peut aussi servir à la reprise immédiate. **Ne jamais lancer l’ancienne image sur C**, même pour un essai. Elle ignore la séparation entre propriétaires.
3. Remettre l’image et la configuration précédentes avec le bon montage, restaurer le contrôle d’accès initial, vérifier les comptes de lignes, une photo, les souhaits et la bibliothèque virtuelle en fonction de la version de départ.
4. Nettoyer le client v20 et ses caches sur les appareils de validation. Rouvrir les accès uniquement quand la version antérieure est confirmée. Si la source était ouverte sans mot de passe, conserver son périmètre réseau initial.

### Après activation ou en cas de doute

Fermer les accès, arrêter les tâches et sauvegarder d’abord **l’intégralité de C à froid**. Préserver B séparément. Évaluer les nouveaux comptes, fichiers, imports et modifications depuis la bascule. Privilégier un correctif v20 sur copie. Une ancienne base ne peut pas représenter plusieurs collections privées. Toute restauration de B après ouverture exige donc une décision explicite sur les changements à préserver et une reprise contrôlée par propriétaire. Aucun regroupement automatique dans le compte initial.

### Suivi proposé

- **Juste après ouverture**, surveiller les erreurs de connexion, les refus anormaux, la première synchronisation et l’espace disponible. Ne consigner que des données techniques minimales.
- **Dans les 24 heures**, produire une sauvegarde v20, la restaurer sur un volume isolé et vérifier la séparation des comptes après restauration. Invalider les sessions et codes temporaires restaurés avant toute réouverture d’une restauration en production.
- **Après cette validation**, conserver la sauvegarde antérieure selon la politique du NAS. Retirer les copies temporaires après accord de l’exploitant. Mettre à jour le montage utilisé par les sauvegardes régulières pour inclure C.

## 7. Fiche de décision à remplir sur le NAS

| Élément | Valeur à consigner sans secret |
|---|---|
| Source et cible | Image et empreinte de chaque version, schéma relevé et révision cible |
| Données | Taille, espace libre, pic observé, identifiant du manifeste final et résultat des comparaisons |
| Horaires | Début, heure limite de décision, reprise mesurée et fin de maintenance prévue |
| Restauration | Date de l’essai, résultat, image précédente et emplacement protégé de B |
| Recette | Contrôles de conservation, identité, accès croisés, PWA et redémarrage |
| Décision | Autorisation d’activation ou retour arrière, heure, opérateur, écart éventuel et traitement |
| Suivi | Première synchronisation et première sauvegarde v20 restaurée, résultats et date |
