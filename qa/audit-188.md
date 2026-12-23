# Audit de l’epic [#188](https://github.com/romlugas/games-collection/issues/188) · Statistiques virtuelles

23 décembre 2026 · Branche `feature/steam-integration` · Tickets #189 à #204

**65 critères validés et 2 validés en simulation uniquement sur les 67 critères des tickets.** Les trois parcours de l’epic sont évalués séparément. Les deux premiers passent. Le troisième partage la réserve sur l’iPad des tickets #203 et #204. Les statuts ci-dessous décrivent les vérifications locales, indépendamment de l’état des issues GitHub.

La règle commune aux 16 tickets est contrôlée dans les deux sens. La collection physique reste la vue par défaut. Les statistiques virtuelles lisent uniquement les possessions virtuelles et leur historique, avec une clé par boutique et identifiant externe. Les deux collections peuvent donc partager un titre et un numéro sans partager note, progression, valeur ou temps. Aucun total fusionné.

## Écarts corrigés pendant l’audit

- **#195 et #202** — L’ancien regroupement SQLite distinguait certaines variantes accentuées. Le rapport et la liste ignorent les espaces en bordure, la casse et les différences d’encodage Unicode des accents, et ne comptent chaque genre qu’une fois par jeu. Un lien donne accès aux jeux sans genre via `/virtual?untagged=1`. Le filtre est amovible et limité à cette collection.
- **#192 et #202** — Les lignes non vides du tableau de statuts proposent désormais les mêmes liens que la légende. Un second retour après « Suivant » fermait les tableaux. Le rapport conserve son état dans l’entrée d’historique.
- **#199 et #201** — Un intervalle à cheval sur deux périodes est signalé même si la seule mesure est une correction de cumul. Aucune durée artificielle ne lui est attribuée.
- **#203** — Le classement de période effectuait une lecture des détails par jeu en progression. Il les récupère maintenant en une requête et limite le résultat à cinq lignes.
- **#189 et #204** — La recette compare aussi les cartes affichées dans les deux sens, y compris au départ avec une collection physique remplie et une collection virtuelle vide.

## Preuves et reproductibilité

Les commandes de typage et de compilation et les suites `npm test` passent dans `backend` (374 tests) et `frontend` (478 tests). Les parcours navigateur utilisent les versions compilées, une base SQLite locale et un fournisseur Steam simulé. Le [rapport de recette](virtual-stats.md) donne les commandes et les mesures. Le [guide utilisateur](../README.md#virtual-statistics) décrit les calculs et les limites des relevés.

Les références numérotées pointent sur les tests à la ligne indiquée. **B** correspond à l’API, **V** au rapport virtuel et **A** à l’activité. Les autres références sont **[L](../frontend/src/__tests__/virtualLinks.test.tsx)** pour les liens et filtres, **[Q](virtual-stats.mjs)** pour les parcours Chrome et WebKit et **[S](steam.mjs)** pour la recette Steam complète.

La mention **Simulation** signale une vérification qui inclut explicitement l’iPad. Les profils tactiles 820 × 1180 et 1180 × 820 en thèmes clair et sombre sous Windows ne permettent pas de conclure sur le rendu de Safari sur un iPad réel. Aucun compte Steam réel ni aucune donnée du NAS n’ont servi aux tests.

## Parcours de l’epic

| N° | Critère GitHub | Verdict | Contrôle et résultat |
|---|---|---|---|
| 1 | Relever les statistiques physiques de référence. Importer le même titre sur Steam avec une durée et un statut différents. Modifier sa note virtuelle et synchroniser deux fois. Vérifier les totaux virtuels et l’absence de double comptage. | Validé | Le scénario Q importe « Aurora » avec le même ID 1 que la copie physique. Note Steam 6, statut en cours et deux synchronisations donnent 4 jeux, 120 min et une variation de +45 puis 0. |
| 2 | Revenir au physique et comparer chaque indicateur à la référence. Modifier ensuite la fiche physique et vérifier que les statistiques virtuelles et leur historique sont identiques. | Validé | Q compare les textes de toutes les cartes physiques avant import, après import, après édition et après chaque synchronisation. Après modification physique, le texte virtuel et le rapport API complet restent identiques. [B194](../backend/test/steam.test.ts#L194) répète la comparaison après réouverture de la base. |
| 3 | Vérifier les liens filtrés, les retours arrière et les changements rapides de vue sur ordinateur et iPad. Aucune valeur de l’autre collection ne doit apparaître, même pendant le chargement. | Simulation | Q parcourt les liens, le retour et les bascules avec une réponse retenue. Contrôle sur ordinateur et profils tactiles. La confirmation sous Safari sur iPad réel reste à faire. |

## Lot 1 · Sélecteur et indicateurs principaux

### [#189](https://github.com/romlugas/games-collection/issues/189) · Ajouter le sélecteur de collection sur la page Statistiques

| N° | Critère GitHub | Verdict | Contrôle et résultat |
|---|---|---|---|
| 1 | À l’ouverture de `/stats` sans paramètre, retrouver la vue physique actuelle. Ajouter un sélecteur « Collection physique » / « Collection virtuelle » avec un état actif explicite. | Validé | [V33](../frontend/src/__tests__/virtualStats.test.tsx#L33) et [V43](../frontend/src/__tests__/virtualStats.test.tsx#L43) contrôlent la route et les deux boutons à état actif. Q ouvre directement la vue physique et vérifie ses 4 jeux. |
| 2 | Conserver le choix dans l’URL pour le rechargement et les boutons précédent et suivant. Une valeur invalide revient au physique. | Validé | [V33](../frontend/src/__tests__/virtualStats.test.tsx#L33) vérifie le repli sur le physique. Q rejoue précédent et suivant avec une collection virtuelle vide et ouvre directement le rapport virtuel par URL. |
| 3 | Afficher des états de chargement, d’erreur et de collection virtuelle vide. Si une réponse arrive après une bascule, elle ne remplace jamais la vue active. | Validé | [V43](../frontend/src/__tests__/virtualStats.test.tsx#L43) et [V268](../frontend/src/__tests__/virtualStats.test.tsx#L268) couvrent la réponse tardive, l’erreur, la nouvelle tentative et le vide. Q retient une réponse pendant une bascule et retrouve uniquement les 4 jeux physiques. |
| 4 | Tester une bibliothèque physique remplie et une bibliothèque virtuelle vide. Aucune carte physique ne doit servir de contenu de remplacement dans la vue virtuelle. | Validé | Q vérifie les 4 jeux physiques, puis le message de collection virtuelle vide et l’absence de compteur de remplacement. |

### [#190](https://github.com/romlugas/games-collection/issues/190) · Isoler les agrégats virtuels et le filtre par boutique

| N° | Critère GitHub | Verdict | Contrôle et résultat |
|---|---|---|---|
| 1 | Compter les possessions virtuelles importées une seule fois par couple fournisseur et identifiant externe. Exclure les candidats à l’import, les souhaits et les copies physiques. | Validé | [B282](../backend/test/steam.test.ts#L282) trouve zéro candidat comptabilisé avant import, malgré une fiche physique et un souhait. La clé de possession est le couple `(provider, appId)`. |
| 2 | Prévoir « Toutes les boutiques » et les boutiques disponibles. Avec Steam seul, éviter un contrôle sans choix utile. Préparer un test avec une seconde boutique fictive. | Validé | [V64](../frontend/src/__tests__/virtualStats.test.tsx#L64) exclut un sélecteur inutile avec Steam seul. [V78](../frontend/src/__tests__/virtualStats.test.tsx#L78) et Q passent de toutes les boutiques à Steam et à Test Store. |
| 3 | Appliquer le périmètre à tous les calculs, requêtes, clés de cache, historiques et liens virtuels. Invalider les résultats concernés après un import, une synchronisation ou une édition. | Validé | [B282](../backend/test/steam.test.ts#L282) et [B416](../backend/test/steam.test.ts#L416) relisent les données après écriture. Le cache inclut boutique et bornes pour l’activité et se vide avec la révision SQLite. [V78](../frontend/src/__tests__/virtualStats.test.tsx#L78) vérifie le rafraîchissement au retour. |
| 4 | Tester deux boutiques ayant le même identifiant externe et une copie physique homonyme. Le filtre doit renvoyer une possession par boutique et deux au total virtuel. Les compteurs physiques sont stables. | Validé | [B282](../backend/test/steam.test.ts#L282) compte un jeu par boutique et deux au total malgré le même ID 1. [B194](../backend/test/steam.test.ts#L194) compare aussi la fiche physique et les deux rapports indépendants. |

### [#191](https://github.com/romlugas/games-collection/issues/191) · Afficher les quatre indicateurs de la collection virtuelle

| N° | Critère GitHub | Verdict | Contrôle et résultat |
|---|---|---|---|
| 1 | Calculer les indicateurs sur tout le périmètre virtuel sélectionné, indépendamment de la pagination. Afficher le nombre et le pourcentage des jeux terminés et jamais lancés sur le total possédé. | Validé | Les agrégats SQL portent sur le périmètre entier. Q obtient 5 000, 4 500 puis 500 jeux. [V64](../frontend/src/__tests__/virtualStats.test.tsx#L64) vérifie les deux parts sur le total possédé. |
| 2 | Reprendre la règle de complétion de la vue physique pour les seuls statuts virtuels `completed`, `completed-100` et `replaying`. Ne déduire aucun statut d’une durée. | Validé | [B282](../backend/test/steam.test.ts#L282), [B327](../backend/test/steam.test.ts#L327) et [B337](../backend/test/steam.test.ts#L337) couvrent les trois statuts terminés et un jeu en cours avec zéro minute. La requête de complétion lit uniquement `progress`. |
| 3 | Additionner les minutes connues et calculer la moyenne sur les durées connues, zéro compris. Seul un zéro explicite signifie « jamais lancé ». Signaler les durées indisponibles. | Validé | [B327](../backend/test/steam.test.ts#L327) et [V64](../frontend/src/__tests__/virtualStats.test.tsx#L64) comptent 3 durées connues sur 4. La somme de 120 min divisée par 3 inclut le zéro et laisse une durée indisponible. |
| 4 | Tester quatre jeux avec 0, 30, 90 minutes et une durée inconnue, dont deux terminés. Attendre 4 jeux, 2 h au total, 40 min en moyenne, 50 % terminés et 25 % jamais lancés. Aucun temps physique ne s’ajoute. | Validé | [V64](../frontend/src/__tests__/virtualStats.test.tsx#L64) vérifie 4 jeux, 2 h, 40 min, 2 terminés (50 %) et 1 jamais lancé (25 %). Q reproduit ces totaux avec 9 000 minutes manuelles côté physique. |
| 5 | Prévoir les états sans jeu et sans durée connue, sans division par zéro ni faux total de 0 h. | Validé | [V78](../frontend/src/__tests__/virtualStats.test.tsx#L78) affiche une durée inconnue sans moyenne si aucune durée n’est connue. [V97](../frontend/src/__tests__/virtualStats.test.tsx#L97) et [V268](../frontend/src/__tests__/virtualStats.test.tsx#L268) vérifient le dernier retrait et la bibliothèque vide. |

## Lot 2 · Progression, classement et temps de jeu

### [#192](https://github.com/romlugas/games-collection/issues/192) · Afficher la progression et ouvrir la collection virtuelle filtrée

| N° | Critère GitHub | Verdict | Contrôle et résultat |
|---|---|---|---|
| 1 | Afficher les effectifs et proportions par statut, y compris les jeux sans statut et ceux en cours de relecture. Compter chaque possession dans une seule catégorie. | Validé | [B282](../backend/test/steam.test.ts#L282) et [B337](../backend/test/steam.test.ts#L337) distinguent relecture, statut absent et progression explicite. [V119](../frontend/src/__tests__/virtualStats.test.tsx#L119) vérifie les 9 lignes et les proportions de la légende. |
| 2 | Vérifier que la somme des effectifs correspond au nombre de jeux virtuels du périmètre. Distinguer « sans statut », « à faire » et une durée de zéro minute. | Validé | [B337](../backend/test/steam.test.ts#L337) obtient 1 à faire, 1 en cours et 9 sans statut pour 11 jeux. Le zéro appartient au jeu en cours. |
| 3 | Au clic, au toucher ou au clavier, ouvrir `/virtual` avec le statut et la boutique sélectionnés. Le nombre de résultats correspond à la catégorie, y compris pour « sans statut ». | Validé | [V119](../frontend/src/__tests__/virtualStats.test.tsx#L119) et L vérifient le même lien « Not set » dans la légende et le tableau. Q ouvre « Playing » depuis les deux, au clavier ou au toucher, avec un résultat Steam. S vérifie « Not set ». |
| 4 | Tester un même titre terminé en physique et en cours en virtuel. Seule la catégorie virtuelle « en cours » doit le contenir sur ce graphique. | Validé | [B337](../backend/test/steam.test.ts#L337) conserve le titre terminé et 9 000 min en physique. La copie virtuelle est en cours. Q vérifie aussi cette séparation sur Aurora. |

### [#193](https://github.com/romlugas/games-collection/issues/193) · Classer les jeux virtuels les plus joués en Top 5, 10 ou 20

| N° | Critère GitHub | Verdict | Contrôle et résultat |
|---|---|---|---|
| 1 | Permettre le choix entre 5, 10 et 20 résultats. Trier par durée décroissante puis par titre et identifiant en cas d’égalité. | Validé | [B364](../backend/test/steam.test.ts#L364) vérifie la limite de 20 et les égalités, départagées par titre puis ID et boutique. [V142](../frontend/src/__tests__/virtualStats.test.tsx#L142) teste les sélections locales 5, 10 et 20. |
| 2 | Retenir les durées connues strictement positives. Présenter moins de résultats si nécessaire et un état vide si aucune durée jouée n’est disponible. | Validé | [B337](../backend/test/steam.test.ts#L337) renvoie les 9 durées strictement positives. [V119](../frontend/src/__tests__/virtualStats.test.tsx#L119) vérifie le message vide et l’absence de sélecteur inutile. |
| 3 | Prévoir une jaquette de remplacement et un accès direct à la fiche virtuelle correspondante. Conserver la boutique active au retour. | Validé | Q ouvre le premier jeu sans jaquette, retrouve sa fiche virtuelle puis le rapport Steam. Le composant `ShelfCover` fournit le visuel de remplacement. |
| 4 | Tester une copie physique avec un temps manuel supérieur au premier du classement. Ni sa durée ni sa fiche ne doivent apparaître dans les résultats virtuels. | Validé | [B337](../backend/test/steam.test.ts#L337) place 6 001 minutes en tête malgré 9 000 minutes physiques. Q vérifie que le record de sa petite bibliothèque reste à 90 minutes. |

### [#194](https://github.com/romlugas/games-collection/issues/194) · Répartir les jeux virtuels par tranches de temps de jeu

| N° | Critère GitHub | Verdict | Contrôle et résultat |
|---|---|---|---|
| 1 | Répartir les minutes entières dans six tranches. Utiliser 0, 1–59, 60–599, 600–2 999, 3 000–6 000 et plus de 6 000. Afficher des libellés lisibles en heures. | Validé | [B337](../backend/test/steam.test.ts#L337) et L contrôlent les six plages de minutes. [V119](../frontend/src/__tests__/virtualStats.test.tsx#L119) et S vérifient les libellés, dont le zéro explicite et les durées inconnues. |
| 2 | Présenter les durées inconnues dans une catégorie séparée. Afficher effectifs et parts du total virtuel, avec la boutique active. | Validé | [V119](../frontend/src/__tests__/virtualStats.test.tsx#L119) distingue 25 % à zéro et 25 % sans durée. Q filtre chaque ligne dans Steam et retrouve une copie par filtre dans le grand catalogue. |
| 3 | Tester les bornes 0, 1, 59, 60, 599, 600, 2 999, 3 000, 6 000 et 6 001 minutes ainsi qu’une valeur absente. La somme des catégories doit égaler le total possédé. | Validé | [B337](../backend/test/steam.test.ts#L337) teste les 10 bornes et la valeur absente. La répartition 1 + 2 + 2 + 2 + 2 + 1 + 1 donne 11. L refait le parcours côté liste. |
| 4 | Vérifier qu’un temps saisi sur la fiche physique ne complète jamais une durée virtuelle inconnue. | Validé | [B337](../backend/test/steam.test.ts#L337) conserve une durée inconnue en présence du temps manuel. [B194](../backend/test/steam.test.ts#L194) vérifie que la modification physique ne complète aucune durée Steam. |

## Lot 3 · Genres, évaluations et chiffres marquants

### [#195](https://github.com/romlugas/games-collection/issues/195) · Comparer les genres par nombre de jeux et par temps cumulé

| N° | Critère GitHub | Verdict | Contrôle et résultat |
|---|---|---|---|
| 1 | Afficher deux classements distincts par genre, l’un par nombre de jeux possédés et l’autre par temps de jeu connu cumulé. | Validé | [V173](../frontend/src/__tests__/virtualStats.test.tsx#L173) vérifie le classement par effectif et celui par minutes. Q déplie les deux séries de huit genres. |
| 2 | Pour un jeu multigenre, compter sa présence et sa durée une fois dans chacun de ses genres distincts. Expliquer pourquoi les barres ne s’additionnent pas pour retrouver le total global. | Validé | [B376](../backend/test/steam.test.ts#L376) et [B403](../backend/test/steam.test.ts#L403) valident les doublons, les accents et les espaces. La note sous les graphiques explique la contribution à plusieurs barres. |
| 3 | Identifier les jeux sans genre et la couverture des données. Distinguer temps inconnu et zéro. Si les genres sont indisponibles, afficher une explication. | Validé | [V173](../frontend/src/__tests__/virtualStats.test.tsx#L173) vérifie la couverture, les zéros et les inconnues. Q ouvre le seul jeu Steam sans genre. L valide le retrait du filtre et son exclusion du physique. Une explication remplace les classements sans données. |
| 4 | Tester un jeu virtuel de 90 minutes avec deux genres, un doublon de genre et une copie physique. Attendre 90 minutes pour chacun des deux genres et 90 minutes au total virtuel. | Validé | [B376](../backend/test/steam.test.ts#L376) trouve 90 min pour Adventure et 90 min pour RPG malgré les doublons et la copie physique, pour un cumul virtuel de 90 min. |

### [#196](https://github.com/romlugas/games-collection/issues/196) · Analyser les évaluations des jeux virtuels

| N° | Critère GitHub | Verdict | Contrôle et résultat |
|---|---|---|---|
| 1 | Utiliser l’échelle de notes de l’application. Afficher la distribution, la moyenne des seules notes renseignées et le nombre de jeux évalués sur le périmètre virtuel. | Validé | [B416](../backend/test/steam.test.ts#L416) et [V192](../frontend/src/__tests__/virtualStats.test.tsx#L192) contrôlent la distribution de 1 à 10, la moyenne pondérée par effectif et la couverture sur la boutique choisie. |
| 2 | Présenter le jeu le mieux noté avec accès à sa fiche virtuelle et gérer les ex æquo de manière stable. En l’absence de note, afficher un état vide. | Validé | [V192](../frontend/src/__tests__/virtualStats.test.tsx#L192) et [V228](../frontend/src/__tests__/virtualStats.test.tsx#L228) couvrent la fiche du meilleur jeu et les ex æquo. [B416](../backend/test/steam.test.ts#L416) départage par titre, ID et boutique. En l’absence de notes, le panneau indique que rien n’est encore évalué. |
| 3 | Tester deux jeux virtuels notés 6 et 8 et un troisième sans note. La moyenne est 7 et la couverture est de 2 sur 3. | Validé | [B416](../backend/test/steam.test.ts#L416) et [V192](../frontend/src/__tests__/virtualStats.test.tsx#L192) vérifient deux notes sur trois et la moyenne (6 + 8) / 2 = 7. |
| 4 | Attribuer une note physique différente au même titre puis modifier sa note virtuelle. Vérifier séparément les deux moyennes et classements. | Validé | [V239](../frontend/src/__tests__/virtualStats.test.tsx#L239) compare les notes et les genres physiques avant et après édition virtuelle. [B416](../backend/test/steam.test.ts#L416) vérifie les classements indépendants. Q vérifie aussi l’édition inverse. |

### [#197](https://github.com/romlugas/games-collection/issues/197) · Présenter les chiffres marquants de la bibliothèque virtuelle

| N° | Critère GitHub | Verdict | Contrôle et résultat |
|---|---|---|---|
| 1 | Mettre en avant le jeu le plus joué, le mieux noté et le cumul des minutes connues converti en jours et heures. Réutiliser les règles des classements. | Validé | [V211](../frontend/src/__tests__/virtualStats.test.tsx#L211) et [V228](../frontend/src/__tests__/virtualStats.test.tsx#L228) contrôlent les records issus de `mostPlayed` et `bestRated` et la conversion des minutes connues en jours et heures. |
| 2 | Afficher les effectifs des statuts virtuels `backlog` et `completed-100`. Un jeu à zéro minute n’entre pas automatiquement dans le backlog. | Validé | [V211](../frontend/src/__tests__/virtualStats.test.tsx#L211) utilise les lignes explicites `backlog` et `completed-100`. [B337](../backend/test/steam.test.ts#L337) place le jeu à zéro en cours. |
| 3 | Afficher la proportion de jeux avec un temps positif sur l’ensemble des possessions virtuelles, en précisant le nombre de durées inconnues. Tester 0, 30, 90 et une durée absente, soit 2 sur 4 avec 1 inconnue. | Validé | [V211](../frontend/src/__tests__/virtualStats.test.tsx#L211) vérifie 2 sur 4 et une durée inconnue. [B327](../backend/test/steam.test.ts#L327) confirme le dénominateur avec 0, 30, 90 et une durée absente. |
| 4 | Contrôler le cas d’une collection vide et d’une copie physique ayant un record supérieur. Le record affiché reste celui de la boutique virtuelle sélectionnée. | Validé | [V268](../frontend/src/__tests__/virtualStats.test.tsx#L268) couvre le vide. Q conserve le record Steam de 90 min malgré le temps manuel supérieur. [B416](../backend/test/steam.test.ts#L416) isole le record par boutique. |

## Lot 4 · Historique et évolution de l’activité

### [#198](https://github.com/romlugas/games-collection/issues/198) · Enregistrer un relevé de temps par jeu virtuel à chaque synchronisation

| N° | Critère GitHub | Verdict | Contrôle et résultat |
|---|---|---|---|
| 1 | Stocker par possession virtuelle l’horodatage UTC, la boutique, l’identifiant externe, le cumul en minutes et une référence au relevé. Conserver les données après redémarrage et prévoir une migration testée. | Validé | La migration 11 crée `virtual_playtime_samples`. [B35](../backend/test/steam.test.ts#L35) contrôle la mise à niveau, [B50](../backend/test/steam.test.ts#L50) la date UTC de lecture et [B194](../backend/test/steam.test.ts#L194) les données après sauvegarde puis réouverture. |
| 2 | Créer le premier point de référence lors d’un import ou d’une synchronisation réussie, manuelle ou automatique. Pour une bibliothèque existante, dater la première observation réelle sans inventer d’antériorité. | Validé | [B35](../backend/test/steam.test.ts#L35) ne crée aucun faux relevé pour une ancienne possession. [B50](../backend/test/steam.test.ts#L50), [B194](../backend/test/steam.test.ts#L194) et [B269](../backend/test/steam.test.ts#L269) exercent import, synchronisation manuelle et tâche planifiée. |
| 3 | Rendre la réexécution d’une même opération idempotente. Deux synchronisations distinctes à cumul égal permettent de constater une variation nulle. | Validé | La clé boutique, ID et observation rend la réécriture inoffensive. [B508](../backend/test/steam.test.ts#L508) rejoue chaque insertion deux fois. Q distingue la deuxième synchronisation identique par une variation de zéro. |
| 4 | Une lecture en erreur ou une durée absente ne crée aucune observation chiffrée fictive. Ne pas enregistrer un ancien cumul conservé sur la fiche comme une nouvelle mesure. | Validé | [B50](../backend/test/steam.test.ts#L50) vérifie l’annulation de la transaction en erreur. [B109](../backend/test/steam.test.ts#L109) contrôle que la valeur précédente conservée lors d’une durée absente ne crée pas de mesure. [B743](../backend/test/steam.test.ts#L743) simule une panne. |
| 5 | Vérifier que ni les fiches physiques ni leurs temps manuels ne peuvent alimenter la table des relevés. | Validé | [B109](../backend/test/steam.test.ts#L109) et [B194](../backend/test/steam.test.ts#L194) isolent les deux fiches de même identifiant. Les écritures physiques laissent la série virtuelle inchangée. |

### [#199](https://github.com/romlugas/games-collection/issues/199) · Calculer le temps de jeu par période et le classement associé

| N° | Critère GitHub | Verdict | Contrôle et résultat |
|---|---|---|---|
| 1 | Le premier cumul sert de référence. Deux relevés de 120 puis 165 minutes produisent 45 minutes supplémentaires. Une nouvelle mesure à 165 produit zéro. | Validé | [B508](../backend/test/steam.test.ts#L508) place la première mesure en décembre puis observe +45 min et 0 en janvier. [A93](../frontend/src/__tests__/activity.test.tsx#L93) distingue une référence seule et un zéro mesuré. |
| 2 | Une baisse ou une remise à zéro ouvre une nouvelle référence sans générer de temps négatif. Tester 165 → 30 → 50, soit une correction puis 20 minutes. | Validé | [B508](../backend/test/steam.test.ts#L508) marque la baisse à 30 comme correction, puis compte 20 minutes. [B109](../backend/test/steam.test.ts#L109) couvre la remise à zéro. |
| 3 | Proposer semaine, mois et année avec des bornes cohérentes dans le fuseau d’affichage. Documenter l’attribution des écarts à la date du relevé de fin et signaler les intervalles traversant plusieurs périodes. | Validé | [A32](../frontend/src/__tests__/activity.test.tsx#L32) couvre le lundi, le mois de changement d’heure et l’année bissextile. [A45](../frontend/src/__tests__/activity.test.tsx#L45) et [A55](../frontend/src/__tests__/activity.test.tsx#L55) signalent les intervalles traversant la borne, y compris une correction seule. Le guide décrit la date de fin. |
| 4 | Classer les jeux virtuels sur les variations de la période et appliquer le filtre de boutique. Distinguer une période sans données d’une période mesurée à zéro. | Validé | [B508](../backend/test/steam.test.ts#L508) distingue période vide, zéro et gains par boutique. La requête groupée ne classe que les cinq gains positifs les plus élevés. S vérifie le premier lien et les cinq lignes. |
| 5 | Tester deux collections homonymes et une synchronisation relancée. Le temps physique et les doublons ne modifient aucun cumul de période. | Validé | [B508](../backend/test/steam.test.ts#L508) rejoue les relevés avec une fiche physique à 9 000 min et deux boutiques ayant le même ID. Q confirme la variation nulle à la seconde synchronisation. |

### [#200](https://github.com/romlugas/games-collection/issues/200) · Suivre l’évolution de la taille de la bibliothèque virtuelle

| N° | Critère GitHub | Verdict | Contrôle et résultat |
|---|---|---|---|
| 1 | Conserver une valeur initiale par boutique et suivre les variations sur les imports, retraits et réimports effectifs. Un changement de statut ou une synchronisation sans changement ne crée aucune possession. | Validé | [B454](../backend/test/steam.test.ts#L454) vérifie l’inventaire par boutique à la migration 12. [B473](../backend/test/steam.test.ts#L473) couvre ajout, synchronisation, édition, retrait et réimport. Les événements suivent les créations et suppressions de possessions. |
| 2 | Afficher la courbe au fil des périodes et la date de début de couverture. Employer le terme « ajout à la collection » et ne pas assimiler un import à un achat. | Validé | [A60](../frontend/src/__tests__/activity.test.tsx#L60) vérifie le report du solde et les changements du jour. Le composant `ActivityPanel` affiche la date de couverture, la courbe et le tableau des ajouts et retraits. Le guide précise leur sens. |
| 3 | Tester deux imports identiques puis un nouvel ajout. La courbe reste stable puis augmente d’une unité. Une indisponibilité temporaire de Steam ne simule aucun retrait. | Validé | [B473](../backend/test/steam.test.ts#L473) conserve un exemplaire lors du nouvel import et de la synchronisation, passe à deux au nouvel ajout et reste à deux hors ligne. |
| 4 | Vérifier qu’ajouter ou retirer une copie physique ne change aucune valeur de la courbe virtuelle et que la dernière valeur rejoint le compteur virtuel. | Validé | [B473](../backend/test/steam.test.ts#L473) crée puis supprime la copie physique sans changer les deux possessions virtuelles. Chaque lecture compare le dernier point au nombre possédé. |

### [#201](https://github.com/romlugas/games-collection/issues/201) · Visualiser l’activité observée sur une carte de chaleur

| N° | Critère GitHub | Verdict | Contrôle et résultat |
|---|---|---|---|
| 1 | Afficher les jours avec une intensité adaptée à la durée observée, une légende lisible et un détail accessible au toucher et au clavier. | Validé | [A69](../frontend/src/__tests__/activity.test.tsx#L69) et S exercent le détail au clic, au clavier et au toucher. La légende distingue cinq niveaux, dont deux pour les états sans durée et à zéro. |
| 2 | Distinguer absence de relevé, zéro mesuré et activité positive. Laisser les dates antérieures au point de référence sans données. | Validé | [A45](../frontend/src/__tests__/activity.test.tsx#L45) et [A93](../frontend/src/__tests__/activity.test.tsx#L93) vérifient les jours précédant les mesures, le premier relevé, le zéro et les valeurs positives. |
| 3 | Pour un écart sur plusieurs jours, indiquer l’intervalle couvert et la date du relevé final. Ne pas inventer de sessions, répartir uniformément les minutes ou présenter une date de mesure comme une date de jeu certaine. | Validé | [A45](../frontend/src/__tests__/activity.test.tsx#L45) attribue l’écart au jour de fin uniquement. [A69](../frontend/src/__tests__/activity.test.tsx#L69) vérifie le détail. Les deux dates encadrent la mesure et le texte explique que le temps joué peut couvrir plusieurs jours. |
| 4 | Vérifier la cohérence avec les totaux de période et la boutique sélectionnée, y compris au changement d’année. Une saisie physique ne colore aucune case virtuelle. | Validé | [B508](../backend/test/steam.test.ts#L508) isole les boutiques et exclut le temps manuel. [A45](../frontend/src/__tests__/activity.test.tsx#L45) retrouve 125 min au mois et à l’année avec un intervalle du 31 décembre au 2 janvier. S compare la carte et les totaux. |

## Lot 5 · Interactions, navigation et optimisation iPad

### [#202](https://github.com/romlugas/games-collection/issues/202) · Relier les graphiques aux listes et fiches virtuelles

| N° | Critère GitHub | Verdict | Contrôle et résultat |
|---|---|---|---|
| 1 | Depuis une catégorie de progression, une tranche de durée, un genre ou une note, ouvrir la liste virtuelle avec le filtre correspondant. Depuis un classement, ouvrir la bonne fiche virtuelle. | Validé | Q vérifie les listes par statut, durée, genre avec virgule, absence de genre et note, puis les fiches par boutique. L vérifie les liens des tableaux. [A69](../frontend/src/__tests__/activity.test.tsx#L69) vérifie le classement de période. |
| 2 | Conserver le périmètre, la boutique, la période, le Top choisi et la position de défilement au retour lorsque ces paramètres s’appliquent. | Validé | Q retrouve Steam, le mois, le Top 10, les genres dépliés, le tableau ouvert et la position à moins de 3 pixels CSS. Le trajet retour, suivant, retour préserve à nouveau ces éléments. S vérifie le Top 20. |
| 3 | Prendre en charge clic, toucher, clavier et focus visible. Fournir une alternative textuelle aux infobulles et éviter les actions sans résultat. | Validé | [V119](../frontend/src/__tests__/virtualStats.test.tsx#L119) teste le clic. Q teste le toucher et Entrée ainsi que le retour du focus au clavier. Les liens ont un contour de focus et les tableaux et légendes donnent des libellés lisibles. L exclut les catégories vides. |
| 4 | Tester un titre et un identifiant présents dans les deux collections. Tous les liens virtuels aboutissent dans `/virtual` et les liens physiques gardent leur destination existante. | Validé | Q vérifie Aurora, ID 1, sur les deux boutiques en présence de son homonyme physique. La seconde boutique ne propose aucune action Steam. Les liens physiques utilisent toujours leurs routes propres. |

### [#203](https://github.com/romlugas/games-collection/issues/203) · Adapter les statistiques virtuelles à l’iPad et aux grands catalogues

| N° | Critère GitHub | Verdict | Contrôle et résultat |
|---|---|---|---|
| 1 | Comparer les espacements, titres, cartes, légendes et couleurs avec la page physique. Tester sur iPad en portrait et paysage, en thèmes clair et sombre, et sur ordinateur. | Simulation | Q compare les styles calculés des grilles, cartes, titres et légendes sur ordinateur et tablettes simulées. Les quatre couples orientation et thème passent sur chaque moteur. Safari sur iPad réel reste à vérifier. |
| 2 | Vérifier les titres longs, les grands nombres, les jaquettes manquantes et les gestes tactiles. Aucun débordement horizontal de page, libellé tronqué sans alternative ou contrôle inaccessible. | Validé | Q utilise un titre sans espaces de 140 caractères, 9 876 543 minutes et des jaquettes absentes. Aucun débordement horizontal de page sur les captures testées. S étend la vérification à 320 pixels. |
| 3 | Mesurer le chargement, la bascule et le filtrage sur un jeu de données de 5 000 possessions virtuelles avec historique. Documenter les mesures et supprimer les recalculs et requêtes répétitifs identifiés. | Validé | Q mesure le chargement, le filtrage et les deux bascules sur 5 000 jeux et 159 936 relevés. Le classement lit désormais les détails avec une requête groupée. Voir les douze mesures jointes. |
| 4 | Tester les changements rapides de collection avec des réponses décalées. Aucun flash de statistiques de l’autre vue et aucun chargement d’historique virtuel nécessaire à l’affichage physique. | Validé | [V43](../frontend/src/__tests__/virtualStats.test.tsx#L43) et Q bloquent une réponse virtuelle puis basculent. Aucun affichage physique pendant le chargement virtuel et aucun retour tardif du rapport virtuel. Zéro appel au rapport virtuel à l’ouverture physique. |

### [#204](https://github.com/romlugas/games-collection/issues/204) · Automatiser la recette de séparation et documenter les indicateurs

| N° | Critère GitHub | Verdict | Contrôle et résultat |
|---|---|---|---|
| 1 | Ajouter des tests de calcul et d’intégration couvrant bibliothèque vide, zéro, durée inconnue, doublons, notes manquantes, plusieurs boutiques et synchronisations répétées. | Validé | [B35](../backend/test/steam.test.ts#L35) à [B557](../backend/test/steam.test.ts#L557), [V33](../frontend/src/__tests__/virtualStats.test.tsx#L33) à [V268](../frontend/src/__tests__/virtualStats.test.tsx#L268), A et L couvrent les valeurs absentes, les zéros, les doublons, les notes, les deux boutiques, les répétitions et le vide. Les suites complètes passent. |
| 2 | Automatiser un parcours avec un même titre physique et virtuel. Comparer les résultats physiques avant et après import, édition et synchronisation Steam, puis vérifier le sens inverse après édition physique. | Validé | Q automatise les deux sens sur Aurora avec comparaison des cartes rendues et de la réponse complète. [B109](../backend/test/steam.test.ts#L109) contrôle aussi souhaits, consoles, valeur et photo physiques. |
| 3 | Vérifier les liens directs, la navigation arrière, les filtres par boutique et l’historique après redémarrage. Comparer les valeurs aux données de référence et joindre les résultats de recette iPad. | Simulation | Q vérifie URL directe, rechargement, retour et boutiques. [B194](../backend/test/steam.test.ts#L194) rouvre la base et retrouve les deux rapports. Les mesures sur profils iPad sont jointes. La recette matérielle reste à confirmer. |
| 4 | Documenter les formules, dénominateurs, genres multiples, périodes, corrections de cumul, date de première mesure et limites liées aux synchronisations. Expliquer comment changer de vue et l’absence de total fusionné. | Validé | Les sections « Virtual statistics » et « Virtual activity » du guide documentent les formules, la couverture, les corrections, la première mesure et la navigation entre les deux collections indépendantes. |

## Vérification restante sur iPad

Sur un iPad réel, ouvrir la page des statistiques avec une collection physique et une bibliothèque Steam importée. En portrait puis en paysage, répéter en clair et en sombre les étapes suivantes.

1. Comparer les titres, cartes et légendes des deux vues. Vérifier les grands nombres, le retour à la ligne des titres et le défilement du calendrier annuel.
2. Ouvrir un statut depuis le tableau, une tranche, un genre puis une fiche. Vérifier au retour la boutique, la période, le Top, la position et les tableaux ouverts, y compris après un aller-retour supplémentaire.
3. Basculer rapidement entre les deux collections pendant le chargement. Vérifier que seules les valeurs de la vue active apparaissent. Noter le modèle, la version iPadOS et tout écart observé.
