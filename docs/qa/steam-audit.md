# Audit des 15 tickets Steam

[Épic #165](https://github.com/romlugas/games-collection/issues/165) · `feature/steam-integration` · 22 décembre 2026

Les quatre lots fonctionnels sont suivis d’un cinquième lot de recette et de documentation dans GitHub. Les tableaux reprennent les 59 critères dans leur ordre d’origine. « Vérifié » indique un contrôle du code ou un essai local. « Corrigé » signale une modification dans cette passe, vérifiée localement. Les 361 tests serveur et 450 tests d’interface passent, ainsi que les deux compilations et le scénario Chrome. Les deux critères qui mentionnent les exports sont signalés séparément.

## Portée de la vérification

- **Isolation physique**. La base de test contient une boîte, un souhait et une licence Steam du même titre. Les comparaisons portent sur les lignes physiques, le contenu d’une photo de test et les références aux photos et jaquettes, les réponses JSON des routes physiques, les jeux en cours, les compteurs et la valeur. Le dépôt ne fournit aucune commande d’export CSV ou de fichier d’export physique dédié. Ce volet est sans objet pour #169.4 et #181.1. La sauvegarde SQLite globale inclut naturellement les deux collections.
- **Environnement**. Steam et IGDB sont simulés. Le planificateur est testé avec une horloge contrôlée. Les contrôles tactiles sont émulés dans Chrome. La connexion IGDB réelle, une échéance sur le NAS et Safari sur iPad restent à vérifier en conditions réelles. L’import réussi précédemment sur le NAS concerne la version antérieure.
- **Preuves**. Consulter le [scénario Chrome et les mesures](steam-integration.md), les [tests API](../../backend/test/steam.test.ts), les [tests d’interface](../../frontend/src/__tests__/steam.test.tsx) et le [script Chrome](../../qa/steam.mjs).
- **Implémentation**. Voir le [client Steam](../../backend/src/steam.ts), les [routes et le planificateur](../../backend/src/routes/steam.ts), [IGDB](../../backend/src/igdb.ts), les [migrations](../../backend/src/db.ts), la [page virtuelle](../../frontend/src/components/VirtualCollection.tsx), la [prévisualisation](../../frontend/src/components/SteamPreview.tsx) et le [modèle d’affichage](../../frontend/src/steam.ts).

## Lot 1 — Fondations

### [#167](https://github.com/romlugas/games-collection/issues/167) STEAM-01 — Créer le client Steam Web API côté serveur

| N° | Critère | État | Contrôle |
| --- | --- | --- | --- |
| 1 | Le client reçoit le SteamID sans perte de précision et prend en charge les informations des jeux et l’option des jeux gratuits déjà joués. | Vérifié | `SteamClient.library` transmet la chaîne de 17 chiffres, `include_appinfo` et `include_played_free_games`. Le test de normalisation inspecte les paramètres. |
| 2 | Les tests simulent succès, liste vide, accès impossible, clé refusée, délai dépassé, limitation de débit et réponse invalide. Les tentatives sont bornées. | Corrigé | Le client effectue une requête avec un délai de 15 s. Tests de réponse vide, accès privé, 401/403/429/500, réseau, délai, JSON illisible et compteur incohérent. |
| 3 | La clé reste côté serveur, absente des réponses au navigateur, des erreurs et des journaux. | Vérifié | La clé reste dans le client serveur. Les erreurs substituent un message fixe au corps et à l’URL. Les tests injectent un faux secret jusque dans les erreurs de synchronisation. |
| 4 | La lecture seule ne crée aucune possession virtuelle et ne modifie aucun jeu physique. | Vérifié | Le client ne reçoit aucune connexion SQL. Le scénario de prévisualisation vérifie les deux collections avant confirmation. |

### [#168](https://github.com/romlugas/games-collection/issues/168) STEAM-02 — Configurer Steam et tester l’accès à la bibliothèque

| N° | Critère | État | Contrôle |
| --- | --- | --- | --- |
| 1 | Le serveur lit la clé configurée et ne communique que son état de disponibilité. La saisie du SteamID est validée et le réglage persiste après redémarrage. | Vérifié | Les réglages exposent `configured`. Un test rouvre une sauvegarde SQLite dans une deuxième instance sans clé et vérifie SteamID, fréquence et copies. |
| 2 | Le test signale un succès ou une action possible en cas de configuration absente, d’accès restreint ou d’indisponibilité. Une réponse ambiguë ne vaut pas confirmation d’une bibliothèque vide. | Corrigé | Le test de connexion affiche un nombre ou une erreur exploitable. Seul un zéro explicite avec liste vide ou absente est accepté. Les lots entièrement invalides sont refusés. |
| 3 | Les routes respectent l’authentification de l’application. Le test ne lance aucun import. | Vérifié | Le test d’authentification vérifie les réponses 401. `PUT /api/steam/settings` ne persiste que la configuration après lecture. |
| 4 | Les jeux virtuels déjà importés restent consultables hors connexion et la collection physique fonctionne sans Steam. | Vérifié | Après réouverture sans clé, les fiches locales et `/api/games` restent lisibles. Seule la nouvelle lecture distante échoue. |

### [#169](https://github.com/romlugas/games-collection/issues/169) STEAM-03 — Séparer les possessions virtuelles des jeux physiques en base et dans l’API

| N° | Critère | État | Contrôle |
| --- | --- | --- | --- |
| 1 | La migration préserve les fiches existantes, la liste de souhaits, les photos, les parties et les valeurs. Aucun reclassement automatique selon le champ format. | Vérifié | Le scénario Chrome initialise le schéma 8, ajoute une boîte et un souhait, puis compare les lignes après migration. Le test de migration conserve aussi une ancienne fiche marquée Digital. |
| 2 | Une possession virtuelle conserve fournisseur, AppID, plateforme PC, date d’import, temps Steam en minutes et dernière synchronisation. Une contrainte empêche les doublons pour un même couple fournisseur et AppID. | Vérifié | Les migrations 9 et 10 définissent `virtual_games`, sa clé composée et ses champs. Le test de réimport vérifie les 5 000 clés. |
| 3 | Deux possessions du même titre peuvent avoir des notes, évaluations, statuts et progressions différents. Une modification ou suppression de l’une préserve l’autre. | Vérifié | Le test des identifiants identiques modifie les notes, le statut, le favori et la note du jeu virtuel puis le supprime. Les données physiques sont comparées à chaque étape. |
| 4 | Les lectures et écritures virtuelles ne ciblent jamais une fiche physique, même si les identifiants locaux se ressemblent. Tester aussi les statistiques, exports et compteurs physiques après migration et import. | Vérifié hors export dédié | Les requêtes Steam ciblent les tables dédiées. Le scénario compare le JSON des jeux, les souhaits, les jeux en cours, la valeur et le compteur de console. Voir la limite sur les exports. |

## Lot 2 — Collection virtuelle

### [#170](https://github.com/romlugas/games-collection/issues/170) STEAM-04 — Ajouter la page Collection virtuelle à la navigation

| N° | Critère | État | Contrôle |
| --- | --- | --- | --- |
| 1 | La navigation distingue Collection et Collection virtuelle. L’entrée active reste correcte après actualisation et navigation arrière. | Vérifié | `Shell` marque le lien actif selon le chemin. Chrome vérifie `/virtual` après rechargement et retour arrière. |
| 2 | La page charge uniquement les possessions virtuelles, même en cas de changement rapide de page. Elle affiche chargement, erreur et action de réessai. | Vérifié | `VirtualCollection` ignore les réponses tardives au démontage. Le scénario simule une erreur 503 puis utilise Retry. Le test de recherche contrôle les appels réseau. |
| 3 | L’import Steam est accessible depuis l’espace virtuel. Les parcours existants d’ajout physique, de souhaits et de gestion des consoles restent inchangés. | Vérifié | Le bouton d’import est dans la page virtuelle. Le formulaire physique, les souhaits et la gestion des consoles gardent leurs propres routes et tests. |

### [#171](https://github.com/romlugas/games-collection/issues/171) STEAM-05 — Afficher les jeux virtuels en grille, en liste et sur une fiche dédiée

| N° | Critère | État | Contrôle |
| --- | --- | --- | --- |
| 1 | Les deux vues affichent le titre, la jaquette ou une image de remplacement, la plateforme et le badge Steam. Elles fonctionnent au clavier et sur écran tactile. | Corrigé | La grille et le tableau réutilisent `ShelfCover`, la plateforme et le badge Steam. Chrome ouvre les fiches au clavier et par toucher simulé. |
| 2 | La fiche présente les métadonnées, le temps Steam disponible et un lien vers la page du jeu sur Steam. Les champs boîte, état, rangement et valorisation physique sont absents. | Vérifié | `GameDetail` utilise les métadonnées virtuelles, le temps et le lien Steam. Les contrôles Chrome vérifient l’absence des photos et des champs de possession. |
| 3 | Une modification des notes, de l’évaluation ou du statut virtuel persiste après rechargement et laisse la fiche physique homonyme intacte. | Vérifié | Chrome recharge après édition des notes et du favori. Le test API vérifie aussi la note et le statut après plusieurs synchronisations. |
| 4 | Le retour à la grille ou à la liste retrouve la position de consultation. | Vérifié | La transition commune mémorise le défilement. Chrome contrôle le retour depuis une carte hors du premier écran et la conservation du mode liste. |

### [#172](https://github.com/romlugas/games-collection/issues/172) STEAM-06 — Ajouter recherche, filtres, tris, indicateurs et états vides du virtuel

| N° | Critère | État | Contrôle |
| --- | --- | --- | --- |
| 1 | La recherche par titre se combine avec les filtres boutique, plateforme, genre et statut. Les tris couvrent nom, temps de jeu et date d’import. | Corrigé | Les menus de bureau et la feuille mobile proposent Store. `visibleSteamGames` combine titre, boutique, plateforme, genre et statut. Les tris incluent `minutes` et `createdAt`. |
| 2 | Les indicateurs comptent les jeux virtuels, les heures connues et les jeux à zéro minute. Un temps indisponible ne compte pas comme zéro. | Vérifié | Le test de `summary` distingue les durées nulles, les zéros et les durées positives. La somme porte sur les durées connues. |
| 3 | Une collection vide guide vers la configuration ou le premier import Steam. Une recherche infructueuse propose de réinitialiser les filtres. | Vérifié | La page vide propose la configuration ou le premier import. Le test de recherche sans résultat déclenche Clear filters. |
| 4 | Les filtres et indicateurs sont indépendants de ceux de la collection physique. Les totaux physiques et la valorisation restent identiques. | Corrigé | Les paramètres de boutique, le tri par durée et le choix de vue sont propres à `/virtual`. Les requêtes physiques et la valeur restent stables. |

## Lot 3 — Import Steam

### [#173](https://github.com/romlugas/games-collection/issues/173) STEAM-07 — Récupérer et normaliser les jeux Steam avant import

| N° | Critère | État | Contrôle |
| --- | --- | --- | --- |
| 1 | L’option d’inclusion des jeux gratuits déjà joués est transmise à Steam. Les jeux possédés à zéro minute sont conservés. | Vérifié | Le test de normalisation vérifie l’option des jeux gratuits et la conservation de zéro minute. |
| 2 | Chaque candidat valide possède un AppID, un titre, la provenance Steam, la plateforme PC et le format dématérialisé. Le temps en minutes peut être inconnu. | Corrigé | La prévisualisation expose explicitement Steam, PC et Digital avec chaque AppID valide. Un temps absent devient `null`. |
| 3 | Les lignes invalides sont signalées sans bloquer les autres. Une bibliothèque inaccessible ne déclenche aucune suppression. | Vérifié | Les lignes invalides sont comptées et affichées. Les réponses incomplètes ou privées sont refusées sans suppression. |
| 4 | La préparation ne crée aucune fiche virtuelle ou physique avant validation. | Vérifié | La prévisualisation reste en mémoire pendant 30 minutes. Le test d’annulation vérifie que le jeton ne peut plus servir. |

### [#174](https://github.com/romlugas/games-collection/issues/174) STEAM-08 — Enrichir les candidats Steam avec les jaquettes et métadonnées IGDB

| N° | Critère | État | Contrôle |
| --- | --- | --- | --- |
| 1 | Privilégier un identifiant externe fiable si disponible. Sinon comparer titre, édition et plateforme, puis soumettre les ambiguïtés à validation. | Corrigé | Le serveur cherche d’abord les AppID par lots de 200. Pour les autres, il compare les titres complets sur PC par lots de 100. Les éditions distinctes restent séparées et le choix par titre est manuel. |
| 2 | Une correspondance validée fournit les informations disponibles, notamment jaquette, genres et date de sortie. L’utilisateur peut corriger ou ignorer le choix. | Corrigé | Le test IGDB vérifie la date ISO, le genre, la jaquette et la correction. Steam only permet de refuser une suggestion. |
| 3 | Sans IGDB, en cas de limite de débit ou sans résultat, le titre Steam reste importable. Les requêtes simultanées sont limitées. | Vérifié | Les tests simulent IGDB absent, sans résultat et limité par une réponse 429. La file IGDB est partagée et l’analyse cesse de lancer de nouveaux lots après 20 s. |
| 4 | Le partage de métadonnées ne remplace jamais une jaquette personnalisée ou un choix de la fiche physique. | Vérifié | La correction de jaquette écrit uniquement dans `virtual_games.metadata`. Chrome compare aussi la référence à la jaquette personnalisée physique. |

### [#175](https://github.com/romlugas/games-collection/issues/175) STEAM-09 — Détecter les doublons virtuels et gérer les exclusions Steam

| N° | Critère | État | Contrôle |
| --- | --- | --- | --- |
| 1 | Un AppID Steam répété dans le lot ou déjà importé ne produit qu’une possession virtuelle. Deux AppID distincts ne sont jamais fusionnés sur le seul titre. | Vérifié | `SteamClient` déduplique les AppID reçus. Deux AppID homonymes survivent à la reprise et la clé composée protège les réimports. |
| 2 | Un jeu présent uniquement en physique ou en liste de souhaits est classé comme nouveau. Le rapprochement éventuel vise exclusivement une possession virtuelle compatible et requiert validation en cas de doute. | Vérifié | Les candidats sont comparés aux seules possessions Steam. Le scénario avec Aurora en boîte et en souhait vérifie que le jeu Steam reste importable. |
| 3 | Distinguer une désélection ponctuelle d’une exclusion durable. Une exclusion confirmée persiste par fournisseur et AppID et peut être levée. | Vérifié | Skip once ne crée aucune ligne. Exclude enregistre l’AppID dans `steam_exclusions`, table réservée à Steam. Le test vérifie la levée de l’exclusion. |
| 4 | Les tests couvrent un homonyme physique, deux éditions, un doublon dans la réponse et un second import identique. | Vérifié | Les tests couvrent un doublon dans la réponse, deux AppID de même nom, le titre Deluxe, la boîte homonyme et un second import de 5 000 titres. |

### [#176](https://github.com/romlugas/games-collection/issues/176) STEAM-10 — Prévisualiser et sélectionner les jeux à importer dans Collection virtuelle

| N° | Critère | État | Contrôle |
| --- | --- | --- | --- |
| 1 | Le parcours propose l’option des jeux gratuits, indique la progression de l’analyse et distingue nouveautés, titres déjà importés, exclusions et correspondances à vérifier. | Corrigé | Les options sont proposées avant lecture. Le compteur affiche les lots vérifiés par AppID puis par titre PC. La prévisualisation sépare nouveautés, possessions, exclusions et suggestions à valider. |
| 2 | La sélection individuelle ou groupée, les corrections IGDB et les exclusions mettent à jour le nombre de jeux à importer. Un titre sans correspondance reste sélectionnable. | Corrigé | Le test de sélection distingue import, saut et exclusion. La sélection groupée suit la recherche. Needs review filtre les suggestions et Steam only conserve le jeu sélectionnable. |
| 3 | Un jeu déjà présent en physique reste sélectionnable. La validation indique explicitement « Importer dans Collection virtuelle » et ne propose aucune fusion physique. | Vérifié | Le libellé anglais Import into Virtual collection précise la destination. Le serveur refuse une destination ajoutée au corps de requête. |
| 4 | Annuler conserve les deux collections et les exclusions en l’état. Le parcours est utilisable au clavier et sur mobile. | Vérifié | Le test API invalide le jeton à l’annulation. Chrome déclenche l’import au clavier et annule une exclusion par toucher simulé à 390 px. |

### [#177](https://github.com/romlugas/games-collection/issues/177) STEAM-11 — Importer la sélection Steam en masse et rendre compte des erreurs

| N° | Critère | État | Contrôle |
| --- | --- | --- | --- |
| 1 | Le serveur valide chaque AppID, impose la destination virtuelle, la provenance Steam et le format PC dématérialisé. Il refuse toute tentative de mise à jour d’une fiche physique. | Corrigé | Le serveur vérifie la sélection entière avant écriture. Les tests injectent un AppID inconnu, une destination physique, un identifiant local, des choix contradictoires et des métadonnées invalides. |
| 2 | Afficher la progression et un bilan des ajouts, doublons ignorés, exclusions et erreurs. Permettre de relancer les échecs sans recréer les succès. | Corrigé | Le formulaire indique la taille du traitement. Le bilan distingue doublons, exclusions, lignes invalides et échecs. Un déclencheur SQLite provoque une erreur sur un seul jeu. Retry failed games reprend seulement cette ligne. |
| 3 | Une double validation ou un nouvel import identique ne crée aucun doublon. Une panne IGDB laisse importer les données Steam disponibles. | Vérifié | Le test rejoue les jetons d’import et de reprise et obtient 409. Les tests IGDB vérifient l’import du titre brut sans résultat exploitable. |
| 4 | Après import et rechargement, les jeux apparaissent uniquement dans Collection virtuelle. La liste de souhaits, les photos et les agrégats physiques sont identiques à leur état initial. | Vérifié | Après rechargement, Chrome retrouve les notes virtuelles et une seule boîte physique. Les instantanés SQL et JSON incluent références aux photos, souhait et valorisation. |

## Lot 4 — Synchronisation

### [#178](https://github.com/romlugas/games-collection/issues/178) STEAM-12 — Synchroniser manuellement les nouvelles acquisitions Steam

| N° | Critère | État | Contrôle |
| --- | --- | --- | --- |
| 1 | Le bouton Synchroniser compare les AppID distants et virtuels. Seules les nouveautés éligibles sont proposées à l’import, en respectant les exclusions et les options choisies. | Vérifié | Sync Steam prépare seulement les nouveaux AppID éligibles. Les jeux existants sont annoncés séparément pour actualisation du temps. Le test de planification vérifie les exclusions. |
| 2 | Deux synchronisations consécutives sans changement ne créent rien. Un titre disparu de Steam reste disponible localement. | Vérifié | Le scénario Chrome répète la synchronisation à chaque largeur. Le test API fournit aussi une liste distante vide et retrouve la copie locale. |
| 3 | Une panne ou un profil devenu inaccessible affiche une erreur récupérable et préserve la date du dernier succès. | Corrigé | Le test de panne contrôle l’erreur, l’historique, le maintien de la date précédente et le rejet d’une deuxième lecture concurrente. |
| 4 | La synchronisation conserve les choix personnels et ne modifie ni ne déduplique les copies physiques. | Vérifié | La mise à jour des jeux connus cible seulement `minutes` et `synced`. Le test compare les notes, le statut, le favori, la note et les données de la boîte. |

### [#179](https://github.com/romlugas/games-collection/issues/179) STEAM-13 — Actualiser le temps de jeu Steam sur la fiche virtuelle et dans les indicateurs

| N° | Critère | État | Contrôle |
| --- | --- | --- | --- |
| 1 | Remplacer le total Steam connu par le nouveau total en minutes. Deux lectures de 90 minutes affichent toujours 1 h 30. | Vérifié | Le test API lit deux fois 90 minutes et vérifie chaque résultat. `duration(90)` affiche 1 h 30 min. |
| 2 | En cas de donnée absente, préserver la dernière durée connue ou indiquer « indisponible ». Un zéro explicite reste distinct d’une valeur inconnue. | Vérifié | La séquence 90, 90, 0, 100 puis valeur absente conserve 100 après la dernière lecture. Le test de durée couvre aussi un premier import inconnu. |
| 3 | Actualiser la fiche virtuelle, le tri, le cumul des heures et le nombre de jeux jamais lancés. Le temps ne détermine pas automatiquement le statut. | Vérifié | Le rechargement alimente la fiche, le tri et les indicateurs avec les mêmes durées. Le tri place les valeurs inconnues à la fin dans les deux sens. Aucun statut n’est déduit. |
| 4 | Le temps manuel, la progression et les statistiques de l’exemplaire physique restent inchangés. | Vérifié | À chaque lecture, le test compare la fiche physique et ses 60 minutes manuelles. Les jeux en cours et les compteurs physiques restent stables. |

### [#180](https://github.com/romlugas/games-collection/issues/180) STEAM-14 — Planifier les synchronisations Steam et consulter leur historique

| N° | Critère | État | Contrôle |
| --- | --- | --- | --- |
| 1 | La planification est désactivée par défaut. La fréquence choisie et l’activation persistent après redémarrage. Désactiver arrête les futures exécutions. | Vérifié | La valeur initiale est zéro. Une réouverture SQLite retrouve la fréquence quotidienne. Une horloge simulée vérifie une exécution à six heures puis l’arrêt après pause. |
| 2 | La planification réutilise les règles de synchronisation manuelle. Éviter les exécutions concurrentes et conserver les exclusions, les titres absents de Steam et les données personnelles. | Vérifié | Le planificateur réutilise `prepare` et `apply`, diffère les tâches pendant une prévisualisation et utilise le même verrou que la lecture manuelle. |
| 3 | L’historique indique date, déclencheur, résultat, ajouts, mises à jour et erreurs sans clé API. Signaler les correspondances à revoir. | Corrigé | Les 50 dernières opérations gardent date, déclencheur, compteurs, erreurs et signalement des correspondances à revoir. Les erreurs simulées ne divulguent pas la clé. |
| 4 | Une exécution planifiée ne peut écrire que dans la collection virtuelle et son historique. Tester l’absence de modifications physiques même après une erreur. | Vérifié | Le test planifié provoque une panne puis compare toutes les lignes physiques, les copies virtuelles et la date du dernier succès. |

## Lot 5 — Qualité et documentation

### [#181](https://github.com/romlugas/games-collection/issues/181) STEAM-15 — Vérifier l’isolation des collections, les performances et documenter Steam

| N° | Critère | État | Contrôle |
| --- | --- | --- | --- |
| 1 | Automatiser le scénario de l’epic avec un titre présent en boîte et sur Steam. Comparer avant et après migration, import, réimport, modification, synchronisation et suppression virtuelle les fiches physiques, photos, souhaits, exports, jeux en cours, compteurs consoles et valorisation. | Vérifié hors export dédié | `qa/steam.mjs` part du schéma 8 et compare les données physiques après chaque opération. Les tests API complètent le contrôle des champs personnels et du temps. Voir le périmètre des exports ci-dessus. |
| 2 | Tester les accès croisés par API, les éditions homonymes, exclusions, profils inaccessibles, IGDB absent, réponses partielles, interruptions et reprises, sans clé réelle dans les tests. | Vérifié | Les tests utilisent des fournisseurs et réponses HTTP simulés. Ils vérifient également le rejet des choix forgés, l’expiration, le remplacement du jeton, l’annulation et la reprise ciblée. |
| 3 | Sur une bibliothèque simulée de plusieurs milliers de titres, consigner le volume, les temps d’analyse et d’import et la réactivité des vues. Vérifier ordinateur, tablette, mobile et navigation clavier. | Corrigé | Le rapport [de recette](steam-integration.md) consigne les mesures Chrome sur 5 000 titres et quatre largeurs, avec clavier et émulation tactile. |
| 4 | Documenter configuration serveur, SteamID, confidentialité, import, exclusions, synchronisation, historique et dépannage. Expliquer pourquoi le même titre peut apparaître une fois dans chaque collection. | Corrigé | La [section Steam du guide](../../README.md#17-steam-and-the-virtual-collection) décrit les réglages, la confidentialité, la coexistence des copies, les actions et la reprise. |
