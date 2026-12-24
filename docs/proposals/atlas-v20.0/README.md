# Atlas v20.0 · Comptes et collections privées

**Plan d’implémentation · 23 décembre 2026**

[Conception technique et API](conception.md) · [Migration et retour arrière sur le NAS](migration-nas.md)

[État de la recette et procédure v20](recette.md) · [Clés Steam personnelles](recette.md#steam-par-membre)

**Suivi du développement** · [V20-01 à 03](lot-a.md) · [V20-04, schéma 13 et migration hors ligne](v20-04.md)

**Résultat attendu.** À la première connexion avec ton compte administrateur, tu retrouves tous tes jeux, consoles, souhaits, photos et historiques Steam. Tu invites une deuxième personne. Elle choisit son mot de passe et découvre une collection vide. Vous pouvez ajouter le même jeu, lui attribuer deux notes différentes et consulter chacun vos statistiques. L’administration des comptes ne donne aucun droit de lecture sur la collection d’autrui.

**Principe de déploiement.** Conserver une application, une base SQLite et un seul volume actif. Préparer la v20 sur une copie intégrale arrêtée, vérifier la conservation des données et la restauration de la version précédente, puis ouvrir les écritures. L’original reste intact. Les premiers outils sont disponibles sur la branche de développement. Le déploiement reste bloqué.

Pour préparer le NAS, commencer par la [détection de la version installée](migration-nas.md#1-décision-de-migration). Pour développer, suivre les [18 tâches](#2-ordre-de-réalisation-et-charge) dans l’ordre de leurs dépendances. Pour décider de la mise en service, remplir la [fiche de décision](migration-nas.md#7-fiche-de-décision-à-remplir-sur-le-nas).

## 1. Périmètre de la livraison

| Dès la v20.0 | Prévu ensuite |
|---|---|
| Compte local nominatif obligatoire, deux rôles, une collection privée par compte | Profils enrichis, avatars et personnalisation synchronisée en v20.1 |
| Administration minimale dans les paramètres. Inviter, révoquer une invitation, suspendre, réactiver et aider à récupérer un compte | Console d’administration complète en v20.1 |
| Identité visible, déconnexion et changement de compte avec nouvelle authentification | Partage volontaire et lecture seule en v20.2 |
| Isolation des jeux physiques et numériques, souhaits, consoles, médias, recherches, statistiques, imports et traitements automatiques | Comparaisons, prêts et collection familiale en v20.3 |
| Accès hors ligne volontaire en lecture seule sur appareil personnel. Préférences locales séparées | Plusieurs collections par propriétaire et droits de collaboration à étudier ultérieurement |

Pas d’inscription libre, de changement de propriétaire, d’usurpation de session par l’administrateur ni de suppression définitive de compte dans cette version. Une suspension conserve les données. Le compte initial est le seul administrateur créé par le parcours normal. L’ajout d’un membre ne requiert ni service mail ni compte tiers.

## 2. Ordre de réalisation et charge

| Lot | Tâches | Charge indicative | Condition de passage |
|---|---|---:|---|
| A · Préparer | 01–03 | 4–6 j | État initial mesurable, démarrage protégé |
| B · Identifier | 04–06 | 5–8 j | Un propriétaire par collection, sessions révocables |
| C · Isoler | 07–11 | 7,5–13 j | Données, médias, traitements et statistiques séparés |
| D · Utiliser | 12–14 | 5–8 j | Deux comptes utilisables sur le même appareil |
| E · Livrer | 15–18 | 4,5–8 j | Restauration répétée, seuils de sortie atteints |
| **Total** | **18 tâches** | **26–43 jours-personnes** | **Décision de mise en service** |

Estimation de planification pour une personne familière du projet, tests unitaires et intégration compris. Hors attente de validation, indisponibilité du NAS et réparation d’anomalies préexistantes. Revoir la fourchette après l’inventaire réel et l’essai Steam sur le réseau cible. Elle ne préjuge pas de la durée d’arrêt du service, à mesurer en répétition.

**Organisation.** Chaque ligne peut devenir un ticket et une PR. Les numéros V20 sont des références locales au plan. La colonne « Après » donne les prérequis. Les écrans peuvent avancer sur des réponses simulées dès que le contrat de la tâche 01 est fixé. Chaque tâche livre ses tests avec le code.

### A · Préparer les contrôles

| ID | Responsable · jours | Après | Travail et preuve attendue |
|---|---|---|---|
| V20-01 | Architecture · 1,5–2 | — | Relever la révision de `develop`, les migrations et toutes les routes, y compris les routes enregistrées dynamiquement. Documenter les droits et le contrat de session. Prototyper le retour Steam en HTTPS sur le NAS. Chaque route a une catégorie et le parcours de liaison est validé ou son blocage identifié. |
| V20-02 | QA + données · 1–2 | 01 | Créer des bases fictives aux schémas 7, 8 et 12, avec et sans ancien mot de passe. Produire un inventaire déterministe des lignes et fichiers. Une note modifiée, une photo manquante et un historique déplacé font échouer la comparaison, même à totaux constants. |
| V20-03 | Backend + exploitation · 1,5–2 | 01 | Séparer inspection, création, migration et démarrage dans `server.ts` et `db.ts`. Livrer le squelette de l’outil local, le hachage du mot de passe et les états de maintenance. Un démarrage sur mauvais volume, base inconnue ou ancienne conserve la source et ferme l’accès. |

### B · Créer l’identité et le propriétaire

| ID | Responsable · jours | Après | Travail et preuve attendue |
|---|---|---|---|
| V20-04 | Données · 2–3 | 02, 03 | Ajouter la migration transactionnelle, les comptes, les collections, les clés composites Steam, les références médias et les contrôles de reprise. Comparer les huit tables métier avant/après. Une deuxième exécution ne crée ni compte ni historique supplémentaire. |
| V20-05 | Backend · 1,5–2,5 | 04 | Remplacer le cookie commun dans `auth.ts`, protéger les écritures et intégrer l’identité à Fastify. Tester l’expiration, la révocation, l’ancien cookie et les requêtes obsolètes d’un autre onglet. Une route privée sans politique reste fermée. |
| V20-06 | Backend · 1,5–2,5 | 05 | Livrer invitations et récupération à usage unique, suspension, réactivation, changement de mot de passe et droits des paramètres globaux. Deux validations simultanées d’une invitation créent exactement un membre et une collection vide. Le dernier administrateur reste actif. |

### C · Isoler les données et les opérations

| ID | Responsable · jours | Après | Travail et preuve attendue |
|---|---|---|---|
| V20-07 | Backend · 1,5–2,5 | 05 | Rendre les dépôts de jeux et consoles dépendants de la collection. Couvrir listes, totaux, plateformes, souhaits, liens RAWG, suggestions IGDB, recherche dans les notes, duplication et import photo. Une référence étrangère échoue avant mutation ou appel externe. |
| V20-08 | Backend · 1,5–2,5 | 04, 07 | Remplacer la diffusion statique des fichiers privés par un contrôle de propriété. Traiter les trois photos de jeu, jaquettes, logos et photos de console. Tester lecture directe, miniature, copie, remplacement et suppression. Aucune ancienne URL ne donne accès à B. |
| V20-09 | Backend · 2–3 | 05 | Isoler les bibliothèques Steam, aperçus, tentatives de reprise, exclusions, historiques, verrous, progression et planification. Deux imports du même AppID pour deux comptes réussissent. Une suspension en cours d’import empêche la validation tardive. |
| V20-10 | Backend + intégration · 1,5–3 | 01, 09 | Vérifier le SteamID de toute nouvelle liaison via Steam OpenID. Exiger une clé API personnelle pour chaque collection, y compris celle du propriétaire. Conserver la liaison migrée. Refuser un retour rejoué ou destiné à une autre session. Aucun appel de bibliothèque pour un SteamID arbitraire. Tester le retour via le proxy du NAS. |
| V20-11 | Backend + QA · 1–2 | 09 | Adapter `virtualStats.ts`, `virtualActivity.ts`, les caches et les déclencheurs. Vérifier deux comptes sur les mêmes périodes et plateformes avec des durées différentes. Les courbes et classements du propriétaire migré restent identiques. |

### D · Rendre le parcours utilisable

| ID | Responsable · jours | Après | Travail et preuve attendue |
|---|---|---|---|
| V20-12 | Frontend · 1,5–2,5 | 05 | Adapter `Login`, `App`, `Shell`, `api.ts` et le serveur simulé. Afficher l’identité, proposer « Changer de compte » et gérer verrouillage, expiration et mise à jour obligatoire. Aucune fiche de A n’apparaît pendant l’entrée de B. |
| V20-13 | Frontend · 1,5–2,5 | 06, 10, 12 | Créer les parcours d’invitation, de récupération et d’administration minimale. Séparer « Mon compte », « Ma bibliothèque Steam » et « Services du serveur ». Un membre ne déclenche aucun appel aux réglages réservés. Tester les états vides et les erreurs au clavier et sur mobile. |
| V20-14 | Frontend + PWA · 2–3 | 08, 11, 12 | Invalider les copies v19, isoler les préférences et la copie hors ligne, purger les données au changement d’identité, synchroniser les onglets et annuler les requêtes tardives. Tester réseau coupé, stockage bloqué, retour en ligne et navigateur partagé. |

### E · Vérifier, répéter et publier

| ID | Responsable · jours | Après | Travail et preuve attendue |
|---|---|---|---|
| V20-15 | QA backend · 1–2 | 06–11 | Automatiser la matrice des droits sur chaque famille de routes avec les vrais dépôts SQLite et des services externes simulés. Inclure deux utilisateurs, un administrateur et un client anonyme. Vérifier le contenu retourné et l’absence d’effets de bord. |
| V20-16 | QA produit · 1,5–2,5 | 13–15 | Exécuter les parcours navigateur sur ordinateur, tablette et mobile. Couvrir deux contextes simultanés, un profil partagé et la mise à jour PWA v19 → v20 sur Chromium et WebKit. Vérifier sur l’iPad installé la purge et le redémarrage hors ligne. |
| V20-17 | Exploitation + QA · 1,5–2,5 | 15, 16 | Adapter les scripts de mise à niveau. Répéter création à neuf, migration, interruption, reprise, redémarrage et restauration sur des volumes distincts. Refaire la répétition sur une copie privée du NAS. Mesurer espace, durée de bascule et durée de restauration. |
| V20-18 | Livraison · 0,5–1 | 17 | Actualiser les guides, configurations Compose, notes de rupture et exemples, vérifier les images amd64 et arm64 et préparer la version selon `CONTRIBUTING.md`. Livrer les preuves anonymisées, le guide de migration testé et la décision d’ouverture. |

## 3. Intégration et décision de livraison

**Ordre recommandé.** Commencer par 01, puis 02 et 03. Après 05, les comptes, la collection physique, Steam et l’écran de connexion peuvent avancer indépendamment. Le dernier point de convergence est la recette intercomptes. Ne jamais rendre la nouvelle connexion accessible avec des routes métier encore globales.

Le dépôt publie une image `:develop` à chaque intégration réussie. Utiliser une branche d’intégration temporaire issue de `develop` pour les PR interdépendantes ou conserver la v20 inaccessible jusqu’à la fin des contrôles. Épingler l’image des installations existantes. Suivre ensuite le [processus de livraison du dépôt](../../../CONTRIBUTING.md). « v20.0 » désigne le lot produit. La disparition du mot de passe commun et l’intervention sur le NAS relèvent d’une rupture selon les règles de versionnement du dépôt. Arrêter le tag technique avec la livraison.

### Critères bloquants

- [ ] Le rapport de conservation confirme l’égalité des données et des médias du propriétaire, sans ligne orpheline ni événement Steam artificiel.
- [ ] Aucune fuite intercomptes en lecture, en écriture, via une image, une statistique, un traitement différé ou le cache local. Tous les scénarios de la [matrice de recette](conception.md#6-matrice-de-recette) passent.
- [ ] Le premier compte est créé depuis l’environnement de confiance du NAS. L’ancien mot de passe et les anciennes sessions n’ouvrent aucun accès v20.
- [ ] Les tests du dépôt, les tests de migration et les parcours navigateur passent sur la révision candidate. Toute vérification matérielle non exécutée reste signalée.
- [ ] L’ancienne image redémarre avec une restauration indépendante vérifiée. La fenêtre d’arrêt et la limite de retour arrière sont connues avant l’ouverture des écritures.

**Première livraison intermédiaire attendue** — un rapport d’inventaire sans données privées, les jeux d’essai, la matrice des droits et la preuve qu’un démarrage accidentel ne transforme pas la base existante. Ces éléments permettent de réestimer les travaux avant toute intervention sur la collection personnelle.
