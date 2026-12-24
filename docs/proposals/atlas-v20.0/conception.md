# Atlas v20.0 · Conception technique et recette

[Plan et tâches](README.md) · [Migration sur le NAS](migration-nas.md)

Les éléments ci-dessous sont les choix proposés pour mettre en œuvre les tâches V20. Les chemins de code sont relatifs à la racine du dépôt. La référence étudiée est la copie locale de `origin/develop` à `2b09738`, qui inclut Steam et la PWA. Vérifier les écarts à la tâche 01. Le dossier de travail à `29a0722` ne contient pas encore ces deux évolutions.

## 1. Frontières d’accès

| Ressource | Sans session | Membre actif | Administrateur actif |
|---|---|---|---|
| Interface publique, état de santé minimal, vérification de session, connexion | Oui | Oui | Oui |
| Acceptation d’invitation, récupération | Avec preuves valides | Même règle | Même règle |
| Compte, préférences, changement de mot de passe | Refus | Soi-même | Soi-même |
| Collection, médias, statistiques, Steam, import et copie hors ligne | Refus | Sa collection | Sa collection |
| Recherche RAWG, IGDB, OCR, catalogue des modèles | Refus | Oui | Oui |
| Gestion des clés et réglages globaux | Refus | Refus | Oui |
| Identifiants, rôles, états des comptes et invitations | Refus | Refus hors profil propre | Gestion limitée |
| Accès direct à la collection d’un tiers | Refus | Refus | Refus |

Ce périmètre s’applique à Atlas. L’opérateur qui possède les fichiers et les sauvegardes du NAS reste une personne de confiance. Restreindre l’accès système à ces données. L’interface d’administration ne propose ni ouverture d’une session tierce, ni inventaire, ni total par membre.

**Règle d’implémentation.** Après authentification, Fastify résout un contexte immuable par requête avec le compte actif, son rôle, sa collection et la session. Le dépôt impose ce contexte pour chaque lecture et écriture. Aucun propriétaire transmis par le client ne fait autorité. Une ressource étrangère donne la même réponse qu’une ressource absente. Appliquer le contrôle aux fichiers et aux traitements déclenchés en arrière-plan, conformément aux [recommandations OWASP sur les autorisations](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html).

## 2. Modèle SQLite cible

Les nouvelles tables ci-dessous complètent les huit tables métier du schéma 12. Les noms sont proposés. Activer les clés étrangères sur chaque connexion et conserver les contraintes métier existantes.

| Table | Données et invariants |
|---|---|
| `users` | Identifiant stable, identifiant de connexion normalisé unique, pseudonyme, empreinte du mot de passe, rôle `admin` ou `member`, état actif ou suspendu, dates. Réserver les noms par normalisation cohérente à la création et à la connexion. |
| `collections` | Identifiant stable, `owner_user_id` obligatoire, unique et référencé vers `users`. Créer le compte et sa collection dans la même transaction. Empêcher la suppression implicite d’un propriétaire. |
| `sessions` | Empreinte du jeton opaque, utilisateur, dates de création, dernière activité, échéance absolue et révocation. Index sur l’utilisateur et l’expiration. |
| `account_tokens` | Empreinte unique, usage, destinataire, expiration, consommation et révocation. Séparer invitation, récupération et preuve de secours. Une invitation ne contient aucun rôle privilégié. |
| `media_refs` | Nom local contrôlé, collection, référence à un jeu ou une console et emplacement. Une seule cible par référence. Vérifier la concordance avec une clé étrangère composite vers le couple collection et objet. Indexer collection et nom. |
| `instance_state` | Identifiant stable de l’installation, état de validation ou d’exploitation et identifiant de migration. La création d’un compte ultérieur ne réexécute jamais l’attribution des données existantes. |

| Tables existantes | Transformation |
|---|---|
| `games`, `consoles` | Garder les ID globaux et compteurs `AUTOINCREMENT`. Ajouter `collection_id NOT NULL` référencé, sans valeur par défaut. Contraintes uniques sur `(collection_id, id)` pour les médias et index par collection puis statut ou plateforme. Les souhaits restent un statut. |
| `virtual_games` | Clé primaire `(collection_id, provider, appId)`. Une même licence peut figurer dans deux collections avec des notes et durées distinctes. |
| `virtual_playtime_samples` | Même clé complétée par `observationId`. Clé étrangère composite vers la licence, suppression en cascade limitée à cette copie, index chronologique par collection et licence. |
| `virtual_library_changes` | Clé `(collection_id, provider, at)`. Recréer les deux déclencheurs avec la collection de la ligne insérée ou supprimée, y compris dans la clause de conflit. |
| `steam_settings` | Remplacer le singleton `CHECK(id=1)` par une ligne par collection. Conserver SteamID, jeux gratuits, fréquence, dernière réussite et prochaine exécution. Pour un nouveau membre, aucune liaison et synchronisation arrêtée. |
| `steam_exclusions`, `steam_history` | Exclusions par `(collection_id, appId)`. Garder les ID des rapports et indexer par collection et date. Appliquer la limite des 50 derniers rapports indépendamment. |

Ajouter une migration à la suite de la dernière connue. Le numéro envisagé est **13** si la base de départ reste au schéma 12. La [procédure de migration](migration-nas.md) précise l’ordre de copie et de vérification. Pour le partage futur, les droits pourront cibler la collection sans changer les clés métier.

## 3. Identité, cycle de vie et API

**Première installation et mise à niveau.** Un outil local dans l’image du serveur recueille le nouvel identifiant et le mot de passe en saisie masquée. Supprimer l’ouverture anonyme quand `APP_PASSWORD` est vide. Sa présence ne confère aucun privilège. Ne jamais autoriser le premier visiteur réseau à revendiquer les anciennes données. Aucun mot de passe initial en argument de commande ou dans les journaux.

**Connexion.** Proposer Argon2id via une bibliothèque maintenue, sel individuel et vérification sur les deux architectures du NAS. Partir au minimum de 19 Mio, deux itérations et un degré de parallélisme, puis mesurer le coût et borner les vérifications simultanées. Conserver une limitation par IP et ajouter une limite par identifiant, des messages génériques et une réponse `429` en cas d’excès. [Guide OWASP de stockage des mots de passe](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html).

**Session.** Utiliser un nouveau cookie opaque `HttpOnly`, `SameSite=Strict`, `Path=/`, `Secure` en HTTPS. Prévoir HTTPS pour le NAS partagé et vérifier le proxy de confiance. Proposer 24 h d’inactivité et 30 jours maximum, appliqués côté serveur. Renouveler à la connexion, invalider à la déconnexion et révoquer toutes les sessions d’un compte suspendu ou dont le mot de passe change. Nettoyer les sessions expirées. [Gestion des sessions OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html).

**Protection des requêtes.** Contrôler l’origine et exiger un jeton anti-CSRF lié à la session pour toute mutation authentifiée, y compris les envois multipart. Pour les actions publiques, imposer l’origine attendue et un format de requête propre au client Atlas. Retirer des logs cookies, preuves d’invitation, URL de retour Steam et corps sensibles. Voir la [prévention CSRF par OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html).

| Contrat HTTP proposé | Comportement observable |
|---|---|
| `GET /api/session` | Réponse sans cache. Exposer la version du protocole et l’état de connexion. Si authentifié, renvoyer le minimum pour le compte, la collection, les fonctionnalités disponibles et une référence publique de contexte distincte du cookie. Jamais de liste de comptes. |
| `POST /api/login`, `POST /api/logout` | Identifiant et mot de passe requis à la connexion. Déconnexion idempotente et révocation de la session courante. L’ancien cookie est refusé et expiré. |
| `POST /api/me/password` | Exiger le mot de passe actuel et une nouvelle authentification après changement. |
| `GET /api/admin/users`, `PATCH /api/admin/users/:id` | Lister le strict nécessaire. Autoriser seulement la suspension et la réactivation. Interdire l’auto-suspension, l’élévation de privilèges et la désactivation du dernier administrateur. |
| `POST /api/admin/invitations`, `DELETE /api/admin/invitations/:id`, `POST /api/invitations/accept` | L’admin copie un code à usage unique, valable 24 h par défaut. Le destinataire le saisit avec son identifiant et son mot de passe. Créer atomiquement compte, collection et paramètres, puis consommer le code. |
| `POST /api/admin/users/:id/recovery`, `POST /api/recovery/complete` | Ouvrir une fenêtre de récupération de 30 min. Exiger aussi le code de secours détenu par le membre et remis une fois à la création. Le membre choisit son nouveau mot de passe. Renouveler le code de secours et fermer les sessions. |
| `/api/settings/rawg`, `/api/settings/igdb` | Réserver toutes les méthodes à l’admin. Pour un membre, ne transmettre que les indicateurs nécessaires aux recherches, sans indice sur les clés. |

Un code est aléatoire, limité à son usage, conservé sous forme d’empreinte et consommé en transaction. Les durées sont des valeurs initiales à tester. Si le code de secours est perdu ou si le premier administrateur est bloqué, prévoir une récupération locale explicite par l’opérateur du NAS, avec trace de l’opération et révocation des sessions. [Guide OWASP de récupération](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html).

Conserver les URL métier existantes. Répondre `401` pour une session invalide, `403` pour une fonction interdite, `404` pour un objet inaccessible et `409` pour un changement de contexte ou une opération incompatible. Une ancienne interface doit obtenir une consigne de mise à jour avant toute lecture privée. Ajouter une version de protocole aux requêtes et vérifier la référence de contexte sur les appels métier afin qu’un ancien onglet ne puisse écrire avec le nouveau cookie d’un autre compte.

## 4. Points d’intégration à traiter explicitement

### Jeux, consoles, imports et médias

- Dans `backend/src/app.ts`, remplacer les dépôts globaux par des dépôts liés à la collection de la requête. Dans `games.ts` et `consoles.ts`, filtrer dès la requête SQL, avant tri, comptage et pagination. Toujours grouper les alternatives de recherche sous la contrainte de collection.
- Dans `routes/games.ts`, `routes/consoles.ts`, `routes/covers.ts` et `routes/igdb.ts`, contrôler l’objet source et la destination. Inclure `copyImageFrom`, les liens RAWG, les suggestions, les comparaisons par plateforme et les suppressions de fichiers. L’OCR et les catalogues restent communs. Les résultats d’un import et les propositions basées sur les éléments possédés sont privés.
- Dans `covers.ts` et `app.ts`, retirer le montage statique privé `/covers/` actuellement mis en cache 30 jours. Garder les fichiers existants sur place. Stocker les références d’origine et générer, lors de la sérialisation, une URL privée versionnée distincte des anciennes URL. Valider chaque accès `GET` ou `HEAD` avec la session et `media_refs`, y compris les requêtes partielles. Refuser les chemins hors du dossier, fichiers cachés et liens symboliques. Appliquer `Cache-Control: private, no-store`. Les ressources publiques du catalogue restent statiques.
- Remplacer un média en écrivant un nouveau fichier, puis mettre à jour l’objet et sa référence dans une transaction. Ne retirer l’ancien fichier qu’après validation et en l’absence d’autre référence. À la suppression d’une fiche, capturer d’abord ses références. Sur échec, un fichier résiduel demeure inaccessible et est signalé pour contrôle.

### Steam et statistiques

- Conserver le SteamID de la collection migrée. Chaque membre doit fournir sa propre clé API Steam pour activer les imports. Ignorer `STEAM_API_KEY` et interdire le partage d’une clé entre collections. Voir [le stockage et la reprise](recette.md#steam-par-membre). Pour une nouvelle liaison, proposer une vérification par [Steam OpenID](https://partner.steamgames.com/doc/features/auth) avant d’interroger la bibliothèque. Associer la demande à la session et à la collection, faire confirmer directement le retour signé par le point de terminaison officiel Steam et confirmer la liaison depuis la session d’origine. Un retour intersite ne modifie rien à lui seul. Vérifier le retour HTTPS sur le réseau du NAS et le fonctionnement avec le cookie strict. Aucun mot de passe Steam dans Atlas.
- Dans `routes/steam.ts`, retirer le choix libre du SteamID des lectures, tests et imports. Une nouvelle liaison non vérifiée reste bloquée. Préserver la protection actuelle contre le remplacement d’une bibliothèque déjà remplie. Tester le cas d’un profil non accessible. Les jeux précédemment importés restent disponibles sans clé ou sans réseau.
- Remplacer les variables globales `preview`, `progress` et `busy` par un état par collection. Lier chaque aperçu et reprise à l’utilisateur, à la session, à la collection et à une échéance. Vérifier ces informations pour consulter, annuler, apparier ou appliquer une sélection. Invalider les tâches interactives révoquées avant toute validation différée.
- Le planificateur charge uniquement les collections actives arrivées à échéance. Un verrou par collection empêche deux synchronisations simultanées. Plafonner la charge globale, isoler les échecs et revalider état et liaison après chaque attente réseau. Un compte suspendu conserve sa fréquence et ne déclenche aucun travail.
- Dans `routes/virtualStats.ts` et `virtualActivity.ts`, inclure la collection dans chaque jointure, sous-requête, cumul et clé de `cachedReport`, y compris la mesure précédente et les périodes sans activité. Tester deux requêtes identiques consécutives de comptes différents sans écriture entre elles.

## 5. PWA et appareil partagé

**Choix proposé pour la v20.0** — une seule copie hors ligne par profil de navigateur, désactivée par défaut. Sur un appareil partagé, privilégier l’accès en ligne ou des profils système séparés. Une personne qui contrôle un profil déverrouillé peut lire sa copie locale. La révocation distante ne peut pas effacer un appareil déconnecté.

1. **Mise à jour.** Dans `frontend/src/offline/store.ts`, supprimer le consentement global `atlas.offline` et invalider la base Dexie `atlas-offline` v19 avant d’envisager une lecture. Ne jamais attribuer l’ancien enregistrement `current` au premier compte connecté. Demander une première connexion en ligne et un nouveau consentement sur cet appareil.
2. **Synchronisation.** Dans `access.ts`, `device.tsx` et `sync.ts`, lier copie, miniatures et autorisation locale à l’installation, au compte, à la collection et à une génération de session. Vérifier cette identité avant chaque écriture et ouverture. Exclure les secrets, photos personnelles, réglages Steam et dossiers administratifs. Conserver les listes en lecture seule et les seules miniatures prévues par la v19.
3. **Changement de compte.** Masquer immédiatement les données, annuler téléchargements et requêtes, révoquer les URL Blob, vider l’état React, la recherche, les sélections et l’historique de navigation contrôlé par Atlas. Prévenir les autres onglets. Révoquer la session serveur, purger la copie et vérifier la fin de la purge avant la connexion suivante. Une déconnexion sans réseau verrouille le client et impose la révocation en ligne avant toute reprise.
4. **Échec ou reconnexion.** Si un autre onglet bloque la purge, rester verrouillé et proposer de fermer les onglets puis de nettoyer les données du site. Une erreur réseau n’est jamais une preuve d’identité. Une réponse de session expirée, suspendue ou différente invalide immédiatement la copie. Au retour depuis l’historique du navigateur, masquer et revérifier l’identité avant affichage.
5. **Préférences et caches.** Séparer par compte le thème, la vue, la navigation et les suggestions masquées. Repartir des valeurs par défaut pour les préférences locales sans propriétaire. Conserver les réglages d’accessibilité propres à l’appareil. Dans `vite.config.ts` et `UpdatePrompt.tsx`, limiter le cache du service worker aux ressources publiques. Prévoir le remplacement du client v19. Sur un ancien appareil partagé, effacer les données du site, cache HTTP compris, avant de le confier à un autre compte.

## 6. Matrice de recette

Jeu d’essai commun aux tâches 15 et 16. A est le propriétaire initial et administrateur, B et C sont membres. A et B possèdent le même titre, la même plateforme et le même AppID avec notes, numéros de série, minutes et images distincts. C reste vide. Utiliser uniquement des valeurs fictives dans les preuves de CI.

| Test | Action | Résultat exigé avant livraison |
|---|---|---|
| R01 · Accès | Ouvrir une route privée sans session, avec ancien cookie puis compte suspendu | Accès refusé dans les trois cas. Les pages et erreurs ne livrent aucune donnée de collection. |
| R02 · Activation | Accepter deux fois le même code en parallèle, réessayer après révocation ou expiration | Une seule création, un seul propriétaire, aucun élément hérité. Aucun code réutilisable. |
| R03 · Rôles | B appelle les paramètres globaux. A tente de lire une fiche de B. Suspendre le dernier admin. | Réponses respectives `403`, `404`, refus de suspension. Aucune modification. |
| R04 · Inventaire | B cherche un fragment de note, une plateforme ou un souhait propre à A. C consulte ses statistiques. | Zéro résultat étranger dans listes, filtres, totaux, suggestions, galerie et valorisation. |
| R05 · Objets | B tente lecture, modification, suppression, rafraîchissement, copie de logo ou photo avec une référence de A | `404` sans appel distant, création, mutation ni suppression de fichier. Vérifier aussi A vers B. |
| R06 · Médias | Ouvrir URL actuelle et ancienne, miniature et requête partielle de A après passage à B | Aucun octet privé de A. Contrôler aussi le cache du navigateur et l’aperçu au retour arrière. |
| R07 · Steam | Croiser les aperçus, relances et retours OpenID. Importer le même jeu pour A et B, exclure celui de B. | Jetons croisés refusés. Les minutes, l’historique et la licence de A restent inchangés. |
| R08 · Planification | Suspendre B pendant une réponse Steam. Produire plus de 50 rapports pour A. | Aucun résultat tardif pour B. Aucune suppression dans l’historique de B. Les autres comptes continuent. |
| R09 · Statistiques | Interroger A, B, puis A sur la même période et la même boutique. Supprimer une licence de B. | Résultats propres à chacun avant et après, sans cache partagé ni cascade sur A. |
| R10 · Sessions | Changer le mot de passe, réinitialiser, rejouer une preuve et écrire depuis un ancien onglet | Anciennes sessions et preuves inutilisables. Impossible de valider une opération sous une nouvelle identité. |
| R11 · Hors ligne | Mettre à jour v19 avec copie existante. Changer de compte pendant une synchronisation, bloquer IndexedDB, repasser hors ligne. | La copie v19 ne réapparaît jamais dans la v20. Le client reste verrouillé en cas de purge incomplète. B ne voit aucune donnée de A. |
| R12 · Déploiement | Migrer, interrompre, reprendre, redémarrer deux fois et restaurer l’ancienne version ailleurs | Les inventaires concordent, les identités restent stables et la restauration fonctionne sans réutiliser la base v20. |

Joindre aux PR les résultats de `scripts/check.sh`, des tests Fastify et SQLite dans `backend/test`, des tests React et Dexie dans `frontend/src/__tests__` et des scénarios navigateur de `qa/`, dont `qa/pwa.mjs` à adapter. Ajouter une suite de migration dédiée. Le changement de schéma, la confidentialité ou la restauration ne peuvent être validés par les seuls écrans simulés.
