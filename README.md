# ESME Forge

Atelier de conception pédagogique d'ESME Executive Education : veille, idéation, génération de programmes au format du catalogue 2027, édition par les formateurs avec l'IA, connexion à Claude.

Le plan complet (architecture, modèle de données, étapes) est dans [`docs/PLAN.md`](docs/PLAN.md).

## Avancement

| Étape | Contenu | État |
|---|---|---|
| 1 | Socle : authentification, rôles, modèle de données, charte | **terminée** |
| 2 | Génération libre → fiche catalogue → PDF / Word | **construite, en attente de la génération réelle de validation** |
| 3 | Éditeur formateur, réécriture IA en diff, versions, commentaires | **terminée** (réécriture IA : circuit vérifié, appel réel à tester avec la clé) |
| 4 | Import Excel / CSV / Word / PDF avec correspondance des colonnes | **terminée** |
| 5 | Idéation avec note de pertinence détaillée | **terminée** (génération IA des idées : circuit vérifié, appel réel à tester avec la clé) |
| 6 | Veille sourcée et planification hebdomadaire | **terminée** (recherche web réelle : circuit vérifié sur une API simulée, appel réel à tester avec la clé) |
| 7 | Serveur MCP (connexion avec Claude) | **terminée** (vérifiée avec l'inspecteur MCP et un client MCP réel ; branchement depuis votre Claude à faire après déploiement) |
| 8 | Pipeline PROMPT4–19, déroulé détaillé, quiz, export Queoval | **terminée** (circuit complet vérifié avec un modèle simulé ; consignes PROMPT4–19 livrées en brouillon, à remplacer ; exécution réelle à tester avec la clé) |

### Interface

- **Navigation dans un ordre logique** : *Pilotage* (Tableau de bord, Cartographie), *Conception* (Veille, Idées, Formations : on part de la veille, on en tire des idées, on conçoit la formation), *Diffusion et outils* (Newsletter, Import, Accès Claude), *Administration* (Utilisateurs, Réglages, Journal), avec un pictogramme par entrée ; le menu se **réduit aux pictogrammes** (bouton en bas du menu) et le navigateur s'en souvient.
- **Recherche rapide** : `Ctrl K` (ou `⌘ K`), ou le champ en haut de chaque page, ouvre une palette qui trouve une formation par référence ou titre et les pages de l'application (sans tenir compte des accents) ; flèches et Entrée pour ouvrir, Échap pour fermer.
- **Barre du haut** : raccourcis « Idées par l'IA » et « Nouvelle formation » pour l'admin et les concepteurs.
- **Tableau de bord analytique** : bandeau ESME ; quatre indicateurs en verre dépoli (formations, en conception, idées, notes de veille) avec mini-courbe des 12 dernières semaines et tendance (↗ / ↘ en %) ; **courbe d'activité** hebdomadaire (formations, idées, notes de veille créées), dont chaque point indique sa valeur au survol ; **anneau des statuts** ; **barres par domaine** (lien vers la cartographie) ; **volume pédagogique** en heures ; actions rapides et dernières formations modifiées. Les données des graphiques sont aussi fournies en tableau pour les lecteurs d'écran.
- **Style futuriste aux couleurs ESME** : fond « aurore » bleutée avec une trame fine, cartes en **verre dépoli** (transparence, flou, reflet), **accents bleus lumineux** (onglet actif du menu, boutons principaux, champs au focus, courbes), bordures dégradées bleu → framboise sur les cartes d'analyse, titres en dégradé, transitions plus douces (courbes qui se dessinent, barres qui se remplissent, apparition avec léger flou).
- **Pastille « IA connectée »** en haut à droite (point qui pulse) : indique d'un coup d'œil si la clé Claude est branchée sur le serveur.
- **Boutons IA animés** (dégradé ESME qui ondule) pour toutes les actions qui font travailler Claude ; menu flottant aux coins arrondis ; chiffres du tableau de bord qui défilent ; halo lumineux qui suit la souris sur les cartes ; apparition en cascade.
- Champs de saisie redessinés : trait fin, halo bleu au focus, flèche de liste dessinée.
- Cartes et boutons qui réagissent au survol, tableaux aux en-têtes sobres, étiquettes de statut discrètes ; animations désactivées si le système demande de réduire les animations.

### Étape 1 : ce qui fonctionne

- **Connexion par adresse et mot de passe**, sans aucun e-mail : l'admin crée le compte (Utilisateurs), un mot de passe provisoire s'affiche une seule fois, la personne choisit le sien à sa première connexion (l'application reste inaccessible avant) ; « Nouveau mot de passe » en cas d'oubli ; message identique que l'adresse existe ou non. Le lien de connexion par e-mail reste disponible en local et en ligne avec `CONNEXION_PAR_LIEN=1` (serveur d'envoi requis).
- **Quatre rôles** (admin, concepteur, formateur, lecteur), appliqués dans la base par la sécurité au niveau des lignes (RLS), pas seulement dans l'interface :
  - un formateur ne voit que les programmes qui lui sont attribués, et ne les édite que tant qu'ils ne sont ni validés ni publiés ;
  - seuls l'admin et les concepteurs changent le statut d'un programme (Brouillon → En revue formateur → Validé pédagogie → Publié) ; la publication enregistre qui et quand ;
  - le rôle d'un compte n'est modifiable que par un admin (il est stocké dans `app_metadata`, que l'utilisateur ne peut pas écrire) ;
  - l'historique des versions est immuable ; une source de veille sans URL est refusée.
- **Modèle de données complet** (toutes les tables des étapes 1 à 8), avec les référentiels du catalogue 2027 : 4 familles et leurs couleurs de fiche, 16 thématiques, les 48 formations existantes, les 6 critères de pertinence et les mentions fixes.
- **Journal d'audit** automatique (qui, quand, quels champs) sur les tables métier, consultable par l'admin.
- **Administration** : création des comptes et rôles des utilisateurs, pondération des critères (contrôle somme = 100), journal.
- **Cartographie par domaine** (`/cartographie`) : l'offre en 4 familles et leurs sous-thématiques, en croisant le catalogue 2027, les programmes en conception et les idées ; filtres, zones vides signalées. Vue mise à jour à chaque étape.
- **Interface à la charte** : Kumbh Sans, bleu ESME `#174290`, framboise `#EB63A0`, couleurs secondaires, trame de points.

### Étape 2 : ce qui fonctionne

- **Nouveau programme** (`/programmes/nouveau`, admin et concepteurs) : une idée libre (« IA générative pour chefs de projet industriels »), des contraintes facultatives (thématique, durée, modalité, catalogue, public), et Claude (`claude-opus-5-5`, réflexion adaptative, effort élevé) rédige la fiche complète en sortie structurée (schéma Zod validé).
- **Mise en cache du prompt** : règles ESME, signature pédagogique intégrale, liste des 48 formations du catalogue et fiche exemple IA 300 forment un préfixe stable avec un point de cache ; seule l'idée change d'une génération à l'autre. Les jetons relus depuis le cache sont affichés sur chaque programme.
- **Repli côté serveur** (`fallbacks: "default"`) : si le modèle décline une demande, l'API la rejoue sur un modèle de repli au lieu d'échouer ; les refus et les réponses tronquées sont détectés et expliqués.
- **Règles ESME appliquées après génération**, de façon déterministe : prérequis terminés par « Auto-positionnement individuel initial. », méthodes introduites par « Une pédagogie active et expérientielle combinant : », ligne « Évaluation individuelle finale des acquis », durée à la demi-journée. Alertes **à corriger** (« argent public », thématique exclue, plateau technique sans « via partenaire / site employeur », sauf fabrication additive) et **à vérifier** (titre non impératif, nombre d'objectifs…).
- **Référence attribuée automatiquement** (pas de 10 après la plus haute de la thématique, catalogue imprimé compris : la prochaine en IA est IA 430).
- **Rendu au format catalogue** : bandeau à la couleur de la famille, cartouches durée/modalité et réf., colonne crème, encart « Les + », programme séquencé, contact, mentions handicap et NDA.
- **Exports** : PDF A4 (Chromium, police Kumbh Sans embarquée, une page) et Word `.docx` (même structure et mêmes couleurs ; installer la police Kumbh Sans pour une typographie identique). Chaque export est journalisé.
- **Traçabilité** : version 1 enregistrée, étape « generation_fiche » (idée, contraintes, modèle, alertes, jetons) et entrée de journal.
- **Fiche de référence IA 300** transcrite du catalogue (p. 34) dans les données de démonstration : elle sert à comparer le rendu Forge à la fiche imprimée.

### Étape 3 : ce qui fonctionne

- **Éditeur section par section** (`/programmes/[id]/editer`) : chaque section (public, objectifs, prérequis, méthodes, programme, les +…) s'édite séparément dans un format texte simple (une ligne par objectif ; pour le programme, `## Titre de séquence`, une phrase d'introduction, puis `- Libellé : texte`). L'en-tête (titre, durée, modalité, catalogue, dispositifs) s'édite à part. Les règles ESME sont réappliquées à chaque enregistrement et le contrôle est recalculé à l'affichage.
- **Réécriture par l'IA, affichée en différences** : reformuler, raccourcir, rendre plus opérationnel, mettre en conformité, ou consigne libre (`claude-sonnet-5-5`, effort moyen, règles et signature mises en cache, sortie structurée au format de la section). La proposition est enregistrée, affichée mot à mot (ajouts en bleu, retraits barrés) et n'est appliquée qu'après décision : **Accepter**, **Modifier avant d'accepter** ou **Refuser**. Elle survit au rechargement de la page.
- **Versions** : chaque enregistrement crée une version numérotée (numérotation atomique en base, testée avec des enregistrements simultanés), avec auteur, date et motif. Page `/programmes/[id]/versions` : comparaison de n'importe quelle version avec l'actuelle, section par section, et **restauration** (qui crée une nouvelle version ; l'historique reste immuable).
- **Édition concurrente** : si quelqu'un a modifié une section pendant que vous l'éditiez, l'enregistrement est refusé avec un message, au lieu d'écraser son travail.
- **Commentaires** par section, avec réponses et résolution ; un lecteur ne commente pas, personne ne commente au nom d'un autre.
- **Circuit de validation** sur la page du programme (admin et concepteurs) : statut Brouillon → En revue formateur → Validé pédagogie → Publié, et attribution des formateurs. Un formateur attribué édite tant que le programme est en brouillon ou en revue ; une fois validé, il passe en lecture seule mais peut encore commenter.

Captures : [`etape3-editeur.png`](docs/captures/etape3-editeur.png), [`etape3-proposition-ia.png`](docs/captures/etape3-proposition-ia.png), [`etape3-versions.png`](docs/captures/etape3-versions.png).

**Limite connue** : sans clé API, le bouton « Réécrire avec l’IA » est désactivé. Le circuit d'une proposition (affichage en différences, acceptation, retouche, refus, version créée) est testé avec une proposition insérée par le test ; l'appel réel au modèle sera vérifié en même temps que la génération de l'étape 2.

### Étape 4 : ce qui fonctionne

- **Import** (`/import`, admin et concepteurs ; bouton « Importer » sur la page Programmes) : Excel `.xlsx`, CSV, Word `.docx` ou PDF, 4 Mo au maximum. **Le fichier n'est pas conservé** : seules les lignes lues sont enregistrées, avec le compte rendu de chaque ligne.
- **Excel et CSV** : tous les onglets sont lus ; la ligne d'en-têtes est détectée sous les titres de feuille (« Catalogue 2027 » : en-têtes en ligne 2) ; la feuille qui contient le plus de formations est proposée, les autres restent sélectionnables. Chaque colonne est associée à un champ de la fiche (réf., titre, durée en jours ou en heures, public, objectifs, programme…), avec une proposition automatique modifiable. Plusieurs colonnes peuvent alimenter la note de conception (« Pourquoi c'est pertinent », « Évolution »…), reprises sous la forme « Colonne : valeur ».
- **Word et PDF** : les rubriques d'une fiche sont reconnues (Objectifs pédagogiques, Prérequis, Méthodes, Programme, Les +, Durée, Modalité, Réf., Public cible, Objectif général), quel que soit leur ordre dans le texte extrait ; les phrases coupées par la mise en page sont recollées, les titres de séquence en capitales remis en casse de phrase en gardant les sigles (IA, R·C·T·F·C·E, HTA/BT). Le catalogue 2027 en PDF donne **48 fiches, une par page de programme**. Les fiches individuelles au gabarit « Fiche Prog » (2 pages, titres de rubriques éclatés par l'extraction, « RÉF : CYB 100 » sur une ligne, séquences « Titre : » ou numérotées « 1 – … (1h) ») sont aussi reconnues : une page sans réf. complète la fiche précédente ; les rubriques sans équivalent catalogue (tarifs, adresse, infos utiles, indicateurs, lieu, signature pédagogique, modalités et délais d’accès…) sont écartées. Au modèle IA 100X21, le texte sous « Objectifs pédagogiques » devient l’objectif général et la liste sous « Les objectifs opérationnels visés » les objectifs ; « Notre proposition pédagogique », « Intervenants » et « Suite de parcours » sont relus dans leurs rubriques. Les titres imprimés en lettres espacées (« R AP P E L S T E C H N I Q U E S ») sont recomposés à partir du vocabulaire de la fiche ; une séquence rédigée en « sous-titre / description » sans puces donne des points à libellé ; un programme imprimé avant sa rubrique est retrouvé. Vérifié sur 45 fiches réelles (CYB, DATAC, ENRJ, FA, HT, IA, INTR, LEAD, PROJ, PV, SGRID, STK, STRA) ; une réf. hors format (« IA 100X2 ») est remplacée par la suivante libre, la thématique étant déduite de son préfixe.
- **Aperçu avant import** : thématique déduite du préfixe de la réf., sinon de la colonne Thématique, de la sous-thématique ou d'une valeur par défaut ; durée (« ½ journée », « 2 jours consécutifs », « 14 h ») ; intertitres, lignes de total et lignes sans titre ignorés ; **doublons** signalés et non importables (réf. ou titre déjà dans Forge, titre en double dans le fichier) ; sections à compléter signalées. Rien n'est créé avant validation, et on choisit les lignes à importer.
- **Création** : chaque ligne cochée devient un programme en brouillon (origine « import »), au format catalogue (règles ESME appliquées : prérequis, méthodes, durée), avec sa réf. d'origine si elle est libre, sinon la suivante de la thématique ; version 1, provenance dans la note de conception (« Importé depuis … , ligne 12 »), journal. Une ligne déjà importée n'est jamais recréée. Aucun contenu n'est inventé : ce qui manque reste vide, à compléter dans l'éditeur.
- **Cartographie** : un programme importé depuis le catalogue n'est pas compté deux fois ; la puce du catalogue mène désormais au programme (avec ou sans filtre).

Vérification visuelle : la fiche IA 310 importée depuis la page 35 du PDF ([`etape4-ia310-importee.png`](docs/captures/etape4-ia310-importee.png)) reprend titre, réf., durée, modalité, public, objectif général, objectifs, prérequis, méthodes, les trois séquences avec leurs libellés en gras et les deux « Les + » de la page imprimée. La fiche IA 300 relue depuis le PDF est identique, champ par champ, à la transcription de référence (test unitaire). Captures : [`etape4-correspondance.png`](docs/captures/etape4-correspondance.png), [`etape4-apercu-pdf.png`](docs/captures/etape4-apercu-pdf.png).

**Limite connue** : la lecture Word et PDF vise des fiches au format ESME (rubriques du catalogue). Un document libre sans ces rubriques est refusé avec un message ; sa structuration par l'IA viendra avec le pipeline (étape 8), une fois la clé API en place.

Comparaison visuelle : [`docs/captures/etape2-fiche-ia300.png`](docs/captures/etape2-fiche-ia300.png) (rendu Forge) face à la page 34 du catalogue 2027.

### Étape 5 : ce qui fonctionne

- **Idées** (`/idees`, admin et concepteurs ; lecture seule pour les lecteurs, invisible pour les formateurs) : liste triée par note, filtres (statut, catalogue, enjeu), barre de note /100, motif de rejet et alerte plateau visibles dans la liste, ligne de moyennes par critère.
- **Saisie libre** (`/idees/nouvelle`, fonctionne sans clé API) : intitulé, description, **catalogue socle ou niche (obligatoire)**, l'un des six enjeux de la signature, secteur, thématique, public, dispositifs (inter, intra, POEI, reconversion / VAE), durée indicative, 3 à 5 arguments **reliés aux notes de veille**, risques, et une note par critère sur son poids, avec justification ; le total se calcule à la saisie.
- **Génération par Claude** (`/idees/generer`) : à partir de notes de terrain (compte rendu client, appel d'offres…) et/ou de notes de veille cochées, Claude propose 1 à 5 idées, les argumente en citant les notes (repères N1, N2… reliés aux notes en base), liste les risques et note chaque critère sur 10. Modèle de conception, sortie structurée, règles + critères + signature + catalogue mis en cache. L'outil convertit ensuite les notes sur les poids en vigueur et applique les règles ESME : le modèle ne calcule jamais le total.
- **Règles déterministes** (testées) : une idée sur une thématique exclue (bureautique, RH, coaching / supervision d'équipes, santé avancée, restauration, négociateur technico-commercial) est **enregistrée rejetée, avec le motif affiché** (« Thématique hors périmètre : bureautique. ») et ne peut pas être retenue ni développée ; l'exclusion porte sur le sujet, pas sur le public. Une formation qui suppose un plateau technique lève l'**alerte plateau** (sauf fabrication additive). « Argent public » est refusé à la saisie et retiré des sorties du modèle.
- **Note de pertinence** : total calculé en base (`sauver_idee`), chaque note bornée à son poids. Quand l'admin change la pondération (Réglages), les notes existantes sont **ré-échelonnées** (16/20 devient 12/15) et les totaux recalculés, en une transaction (`appliquer_poids`), avec trace au journal.
- **Fiche idée** (`/idees/[id]`) : note détaillée critère par critère (barres, justifications), arguments avec renvois [N1] vers les notes de veille et leurs sources, risques, statut (proposée, retenue, rejetée avec motif obligatoire, développée).
- **Développer en programme** : « Concevoir la fiche avec Claude » ouvre Nouveau programme prérempli (idée, arguments, thématique, catalogue, public) ; « Créer un brouillon de fiche » (sans IA) crée le programme relié à l'idée, à compléter dans l'éditeur. L'idée passe « développée » et renvoie à son programme.
- **Export Excel** (bouton « Exporter en Excel », filtres repris) : une ligne par idée, une colonne par critère (note sur son poids), la note /100, statut, motif de rejet, alerte plateau, arguments, risques ; **dernière ligne « Moyenne »** avec la formule `AVERAGE` et sa valeur calculée (lisible aussi par les outils qui n'évaluent pas les formules). Fichier écrit sans dépendance supplémentaire (JSZip).
- **Cartographie** : les idées (hors rejetées) apparaissent sous leur thématique, contour lilas, socle/niche et note /100, avec un lien vers leur fiche.
- Démonstration locale : `npm run seed:dev` ajoute cinq idées notées (dont une rejetée pour bureautique et une avec alerte plateau).

Captures : [`etape5-idees.png`](docs/captures/etape5-idees.png), [`etape5-idee-detail.png`](docs/captures/etape5-idee-detail.png), [`etape5-saisie.png`](docs/captures/etape5-saisie.png).

### Étape 6 : ce qui fonctionne

- **Veille** (`/veille`, admin et concepteurs ; lecture seule pour les lecteurs, invisible pour les formateurs) : notes par flux (métiers et secteurs, réglementaire des secteurs, formation professionnelle, qualité Qualiopi, opportunités de formation ; les anciens flux « sectorielle » et « pédagogique » restent lisibles), filtres par flux, enjeu, secteur, dispositif, métier, statut et titre, historique des derniers lancements (date, déclencheur, faits retenus et écartés).
- **Lancement manuel** : « Lancer les 5 flux » ou un flux seul. Le bouton rend la main tout de suite : la recherche se poursuit sur le serveur, l'écran reste utilisable (autre flux, autre page) et « Derniers lancements » affiche « En cours » puis le résultat, la page se rafraîchissant seule toutes les 5 secondes. Un flux déjà en cours n'est pas relancé ; un lancement resté « en cours » plus de 10 minutes est affiché « Interrompu » et ne bloque plus le flux. Pour chaque flux, Claude (modèle des tâches courantes) cherche avec l'outil serveur `web_search`, lit les pages clés avec `web_fetch`, puis rend sa note par un outil `enregistrer_note_veille` au schéma strict. Les tours mis en pause par les outils serveur (`pause_turn`) sont repris automatiquement ; règles, référentiels et catalogue sont mis en cache, la date du jour reste hors du préfixe mis en cache.
- **Pas d'URL, pas de fait** (testé) : chaque fait est stocké avec son URL dans `veille_sources`. Un fait sans URL, avec une adresse non http(s) ou avec une URL que la recherche n'a **jamais consultée** est écarté, et son motif est affiché après le lancement. S'il ne reste aucun fait vérifiable, la note l'indique (« Aucune source vérifiable n'a été trouvée… ») au lieu d'inventer. La base le garantit aussi : une note sans source doit être marquée « aucune source », et une URL non http(s) est refusée.
- **Saisie manuelle** (`/veille/nouvelle`, sans clé API) : jusqu'à six faits, chacun avec son URL, le titre de la source et un extrait cité ; un fait sans URL bloque l'enregistrement avec un message (« Fait n° 2 : Fait sans URL… ») et la saisie est conservée.
- **Tags** : enjeux, secteurs et dispositifs pris dans les référentiels (les valeurs inventées par le modèle sont retirées), métiers libres, thématique du catalogue.
- **Fiche note** (`/veille/[id]`) : synthèse, faits numérotés avec lien vers la source, extrait cité et date de consultation, idées qui s'appuient sur la note, bouton « Générer des idées à partir de cette note » (note présélectionnée dans l'idéation, avec ses faits et URL transmis à Claude), statut (nouvelle, lue, archivée), suppression.
- **Planification hebdomadaire** : `vercel.json` déclare un Vercel Cron chaque lundi à 5 h UTC sur `/api/cron/veille`, protégé par `CRON_SECRET` (en-tête `Authorization: Bearer …`, comparaison en temps constant ; 401 sans le secret). Les cinq flux tournent en parallèle avec le client service ; chaque lancement est consigné dans `veille_executions`.
- **Cartographie** : les notes rattachées à une thématique apparaissent comme **signaux de veille** (filtre « Veille »). Une sous-thématique sans offre mais avec un signal affiche « Aucune offre : signal de veille à exploiter ».
- Démonstration locale : `npm run seed:dev` ajoute trois notes sourcées sur des textes officiels EUR-Lex (NIS 2, règlement IA, CSRD), dont l'une reliée à l'idée « Cyber-résilience », et une note « aucune source ».

Captures : [`etape6-veille.png`](docs/captures/etape6-veille.png), [`etape6-note.png`](docs/captures/etape6-note.png), [`etape6-fait-sans-url.png`](docs/captures/etape6-fait-sans-url.png), [`etape6-cartographie.png`](docs/captures/etape6-cartographie.png).

### Étape 7 : ce qui fonctionne

- **Serveur MCP** sur `/api/mcp` (SDK officiel `@modelcontextprotocol/sdk`, transport Streamable HTTP, sans état : un serveur par requête). Onze outils (les six outils de rédaction sont décrits plus bas, « Rédiger avec l'abonnement Claude ») :
  - `list_programmes` : programmes accessibles (filtres statut, thématique, texte dans le titre ou la référence), avec lien vers l'application ;
  - `get_programme` : fiche complète par identifiant ou par référence (« IA 300 », « ia300 ») ;
  - `create_programme_from_table` : brouillons créés depuis un tableau, avec **la même conversion que l'import** (correspondance des colonnes proposée et corrigeable, rien d'inventé, doublons écartés) ; aperçu d'abord, création avec `creer: true` ; origine « mcp » ;
  - `add_idee` : idée ajoutée au portefeuille avec les règles ESME (thématique exclue → rejetée avec motif, alerte plateau, « argent public » refusé), notes sur 10 converties selon la pondération, note /100 calculée par la base, liens vers les notes de veille ;
  - `search_veille` : notes de veille avec **chaque fait et son URL**.
- **Jetons personnels** (page « Accès Claude (MCP) », admin, concepteurs, lecteurs) : jeton aléatoire de 256 bits affiché une seule fois avec la commande Claude Code prête à copier ; seul son hash SHA-256 est stocké ; validité 30 jours, 90 jours, 1 an ou sans expiration ; dernier usage affiché ; révocation définitive (un jeton révoqué ne peut pas être réactivé). L'admin voit et peut révoquer les jetons actifs de tous les comptes. Un compte désactivé ne peut plus utiliser ses jetons.
- **Droits** : chaque appel agit avec la session Supabase du propriétaire du jeton, ouverte côté serveur (aucun e-mail envoyé) et gardée en mémoire jusqu'à son expiration. **Toutes les requêtes passent donc par la RLS de son rôle** : un lecteur lit sans écrire, un formateur ne voit que ses programmes et pas la veille, la création est réservée à l'équipe. Les lectures de fiche, créations et ajouts d'idées sont inscrits au journal (`via: mcp`). Sans jeton valide : 401 avec `WWW-Authenticate: Bearer`.
- **Brancher Claude Code** : créer un jeton, puis lancer la commande affichée :
  `claude mcp add --transport http esme-forge https://<domaine>/api/mcp --header "Authorization: Bearer forge_…"`.
  Pour claude.ai, voir « Rédiger avec l'abonnement Claude » : la connexion se fait par OAuth, sans jeton à copier.
- Vérifications : l'inspecteur MCP officiel (`npx @modelcontextprotocol/inspector --cli … --method tools/list`, puis `tools/call search_veille`) liste les outils et renvoie les faits avec leurs URL ; un client MCP réel est utilisé dans les tests d'intégration et de bout en bout.

Captures : [`etape7-jeton.png`](docs/captures/etape7-jeton.png), [`etape7-acces-claude.png`](docs/captures/etape7-acces-claude.png), [`claude-ai-consentement.png`](docs/captures/claude-ai-consentement.png), [`claude-ai-redaction.png`](docs/captures/claude-ai-redaction.png).

### Étape 8 : ce qui fonctionne

- **Pipeline de conception** (bouton « Pipeline de conception » sur chaque programme) : 16 étapes PROMPT4 à PROMPT19, exécutées **dans l'ordre** à partir de la fiche :
  - analyse : besoin et public, situations cibles (rétro-ingénierie), objectifs (Mager), niveaux (Bloom révisée), alignement constructif (Biggs), architecture en modules ;
  - les quatre piliers de Dehaene : attention, engagement actif, retour sur l'erreur, consolidation ;
  - ressources, **déroulé détaillé** (PROMPT15), **quiz de positionnement J-3** (PROMPT16), **évaluation des acquis** (PROMPT17), contrôle Qualiopi, retour sur la fiche.
- Chaque étape reçoit la fiche et toutes les sorties précédentes. Le prompt système (signature ESME, catalogue, règles du pipeline) et le contexte commun sont **mis en cache** ; seule la consigne de l'étape change d'un appel à l'autre. Les étapes de conception utilisent le modèle « conception », les étapes courantes (ressources, quiz, Qualiopi) le modèle « courant » ; le choix est modifiable par étape.
- Une étape se lance seule (avec une précision facultative pour cette exécution) ou toutes à la suite (« Enchaîner les étapes restantes », qui s'arrête à la première erreur).
- **Contrôles automatiques** de chaque sortie :
  - erreurs bloquantes : « argent public » ; durée totale des modules différente de la durée de la fiche ; déroulé sans positionnement J-3 en tête ou sans évaluation des acquis au dernier module ; quiz sans 4 propositions distinctes, sans bonne réponse valable ou qui ne couvre pas chaque objectif ;
  - alertes : plateau technique sans la mention « via partenaire / site employeur » (sauf fabrication additive), pas de questionnaire de satisfaction, nombre de modules différent d'un par demi-journée, quiz trop centré sur la mémorisation, bonne réponse toujours à la même place.
- **Corriger à la main** une étape d'analyse, ou la relancer : les étapes suivantes passent « À relancer ». On peut les relancer, ou les **garder telles quelles**.
- **Consignes modifiables** (Réglages → Pipeline de conception, admin) : texte, modèle, case « Texte définitif ». Les étapes déjà exécutées signalent que leur consigne a changé. « Revenir au brouillon livré » restaure le texte d'origine.
- **Exports** :
  - déroulé détaillé en Excel, au format du déroulé type ESME (formation, dispositif, modalité, durée, objectif stratégique, 9 colonnes, un bloc par module, total) ;
- **Déroulé pédagogique de chaque formation** (`/programmes/[id]/deroule`, bouton « Déroulé pédagogique » sur la fiche) : tant que l'étape 15 du pipeline n'est pas terminée, un **déroulé de départ** est construit sans IA (donc sans coût) à partir de la fiche : bloc J-3 avec le test de positionnement, un module par demi-journée (9 h – 12 h 30, 13 h 30 – 17 h), ouverture et rappel des acquis, une séquence par partie du programme avec l'objectif pédagogique correspondant, les points du programme en sous-objectifs, les ateliers repérés dans la fiche, les séquences de 1 h 30 ou plus scindées en apports puis mise en pratique, et en fin de formation l'évaluation des acquis et de la satisfaction. Il passe les contrôles du déroulé du pipeline et se télécharge en Excel au format du déroulé type ESME ; le formateur le complète, ou le pipeline le remplace par un déroulé détaillé rédigé par l'IA.
  - quiz en Excel : onglets « Positionnement J-3 » et « Évaluation des acquis », avec bonne réponse, objectif visé, niveau de Bloom et explication ;
  - **Queoval** (page Programmes, équipe) : classeur au format du modèle « Reprise données » (onglets « Reprise catégorie » et « Reprise Produits »), pour les programmes publiés ou publiés et validés.
- Un export est refusé tant que l'étape correspondante n'est pas terminée ou présente des erreurs.
- Droits : seuls l'admin et les concepteurs exécutent ; les lecteurs consultent ; les formateurs n'ont pas accès au pipeline. Toutes les exécutions, corrections et modifications de consignes sont journalisées.

**À faire par l'équipe** :
- **Remplacer les consignes PROMPT4–19** : les textes livrés sont des brouillons (repérés « Brouillon »), écrits faute d'avoir trouvé les prompts d'origine. Les coller dans Réglages → Pipeline de conception et cocher « Texte définitif ».
- **Valider la correspondance Queoval** : spécialité NSF par thématique, niveau « Autres formations professionnelles », nature de l'action. Les capacités et les tarifs sont laissés vides (à compléter dans Queoval).

**Limites** : l'export Dokelio / Carif-Oref (LHEO) n'est pas fait. L'exécution réelle des étapes demande `ANTHROPIC_API_KEY` ; le circuit est vérifié avec un modèle simulé.

Captures : [`etape8-pipeline.png`](docs/captures/etape8-pipeline.png), [`etape8-deroule.png`](docs/captures/etape8-deroule.png), [`etape8-consignes.png`](docs/captures/etape8-consignes.png).

**Reste à faire pour clore l'étape 2** : lancer la génération réelle de « IA générative pour chefs de projet industriels » une fois `ANTHROPIC_API_KEY` disponible (`npm run test:e2e` l'exécute automatiquement), puis comparer la fiche obtenue à une fiche du catalogue.

Captures : [`docs/captures/`](docs/captures).

### Après la mise en ligne : améliorations

- **Rapidité** : les fonctions Vercel tournent à Londres (`regions: ["lhr1"]`), à côté de la base Supabase (eu-west-2) ; un indicateur « Chargement… » s'affiche dès le clic sur une rubrique.
- **Idées** : champ **Objectif** (saisi ou proposé par l'IA), repris comme objectif général quand l'idée est développée en programme, et dans l'export Excel.
- **Veille, 5 flux** : métiers et secteurs, réglementaire des secteurs, formation professionnelle, qualité Qualiopi, opportunités de formation. Coût maîtrisé : 4 recherches web et 3 pages lues au plus par flux. Les notes sourcées alimentent la génération d'idées de programmes.
- **Newsletter des formateurs** (`/newsletters`) : chaque mois, Claude (modèle « conception ») rédige un brouillon à partir des notes de veille sourcées du mois écoulé (édito, rubriques avec sources, quiz de 5 à 10 questions). La rédaction se fait en arrière-plan : le numéro apparaît tout de suite « Rédaction en cours… », la page se met à jour seule et l'écran ne reste jamais bloqué ; en cas d'échec, le motif est affiché sur le numéro. L'équipe relit, corrige, puis publie. Les formateurs lisent et répondent au quiz une seule fois ; le score est calculé par la base, le corrigé n'est visible qu'après avoir répondu. L'équipe suit qui a répondu et avec quel score. Brouillon automatique le 5 de chaque mois à 6 h UTC, couvrant du 6 du mois précédent au 5 inclus (`/api/cron/newsletter`, protégé par `CRON_SECRET`), ou à la demande.
- **Fiche programme au modèle ESME** : la fiche s'affiche et s'exporte en PDF, Word et PowerPoint au format exact du modèle « Fiche Prog » de la fiche IA 100X21 (positions en cm et tailles en points relevées dans le modèle : titres de rubrique 10 pt en capitales roses, texte 9 pt, interligne 11,5 pt, puces roses ; police Arial, ou Liberation Sans aux mêmes métriques, embarquée pour le PDF ; trame de fond, logo, filet rose et icônes du modèle). **Recto** : titre et « RÉF : », bandeau « Notre proposition pédagogique » (accroche en gras italique, puis la démarche ; affiché s'il est renseigné), colonne bleue : Public concerné, Prérequis, Durée (« 1 jour (7 h) »), Modalités, Tarif (sur demande), Intervenants ; à droite : Objectifs pédagogiques (objectif général puis « Les objectifs opérationnels visés : »), Méthodes pédagogiques (« Libellé : description », libellé en gras), Notre signature pédagogique (Maîtrise, Terrain, Opérationnalité). **Verso** : « RÉF · Titre », colonne bleue : Modalités d’évaluation (positionnement et évaluation finale sur Queoval, questionnaires à chaud et à froid, bilan du formateur, attestation), Suite de parcours (si renseignée), Accessibilité (référente handicap Aude Bosvieux), Modalités et délais d’accès, Lieu (ESME Ivry-sur-Seine ou intra ; à distance en distanciel) ; à droite : Programme et « Les + » ; pied : « Mise à jour : mois année », NDA 11941432494. Les blocs se répartissent sur la hauteur de la colonne comme dans le modèle. Trois rubriques facultatives s'ajoutent à l'éditeur : Notre proposition pédagogique, Intervenants (à défaut : « Formateurs experts du domaine… ») et Suite de parcours ; la génération par IA les remplit. « Aucun prérequis n’est exigé » quand il n’y en a pas ; une séquence titrée par un créneau horaire est remise au format du modèle. La page au format catalogue reste disponible (« Page catalogue »). L'export Word suit le même modèle (trame en arrière-plan, logo et icônes en images, colonne bleue pleine hauteur) et reste relisible par l'import, nouvelles rubriques comprises.
- **Cadres fixes, comme le modèle** : quelle que soit la longueur du texte, la fiche fait toujours deux pages A4 et chaque bordure (colonne bleue, colonne blanche, bandeau, titre, pied de page) est au même endroit sur chaque fiche. Un texte trop long est réduit pour tenir dans son cadre, comme l'ajustement automatique de PowerPoint : à l'écran et en PDF (le PDF attend la fin de l'ajustement), en PowerPoint et en Word (même calcul de hauteur, largeur des caractères d'Arial ; hauteurs de lignes du tableau Word fixes).
- **Export PowerPoint** (bouton « Exporter en PowerPoint ») : la fiche est écrite dans le modèle ESME « Fiche Prog » de la fiche IA 100X21 (`sources/modele-fiche-prog.pptx`, débarrassé de ses métadonnées — auteur, historique de révision, propriétés SharePoint — et de son texte d'origine). Masques, trame, icônes et blocs sont ceux du modèle ; chaque paragraphe reprend sa mise en forme explicite (taille, couleur, espacement, puces). Les blocs sont replacés selon la longueur du texte (largeur des caractères d'Arial), sans chevauchement ; un texte trop long pour son cadre a sa police réduite dans le fichier lui-même (au plus de moitié), si bien qu'il ne déborde jamais, que le bandeau « Notre proposition pédagogique » garde la hauteur du modèle et que le rendu est identique dans PowerPoint, Keynote et LibreOffice. Le fichier reste modifiable dans PowerPoint comme une fiche faite à la main, et s'affiche aussi correctement dans LibreOffice.
- **Cartographie** : toute la vignette est cliquable et ouvre le programme (formation du catalogue reprise dans Forge, programme en conception), l'idée ou la note de veille ; une formation du catalogue pas encore importée n'est pas cliquable.
- **Export PDF sur Vercel** : `playwright-core` lit `browsers.json` à l'exécution ; ce fichier est désormais embarqué dans la fonction (`outputFileTracingIncludes`), faute de quoi le téléchargement échouait en production.
- **Navigation** : les rubriques du menu sont préchargées ; un clic s'affiche sans attendre le serveur.
- **Modèles** : Haiku est accepté dans les réglages (sans le repli automatique, qu'il ne prend pas en charge), mais la conception reste sur Opus.

### Formations : liste, rubriques, supports de cours et exercices

- **Page « Formations »** (ex-« Programmes », `/programmes`) : filtre d'état **Toutes / En conception / Publiées** avec le nombre de formations de chaque état (« en conception » : brouillon, revue formateur ou validée pédagogie), filtres **Toutes / Inter / Intra**, recherche par **nom** ou référence (accents et majuscules ignorés), **domaine** en liste déroulante, et une liste déroulante de **toutes les formations** pour y aller directement. Colonnes Type et Domaine. **Suppression** d'une formation (bouton « Supprimer », confirmation) : fiche, versions, déroulé, supports, exercices et fichiers déposés sont supprimés ; une formation publiée ne peut être supprimée que par l'admin (règle vérifiée aussi par la base). La suppression est inscrite au journal.
- **Nouvelle formation** : choix Inter ou Intra et, si on le souhaite, le nom exact de la formation, que l'IA reprend tel quel.
- **Chaque formation est organisée en rubriques** (onglets) : **Fiche programme** (modifier, télécharger en PDF, Word, PowerPoint), **Déroulé pédagogique** (format ESME, téléchargement Excel et PDF, consultation et modification séquence par séquence), **Support de cours** et **Exercices**. Dans chaque rubrique, l'équipe peut **déposer ses propres fichiers** (glisser-déposer ou bouton, PowerPoint, Word, Excel, PDF, notes .txt ou .md, images… 50 Mo au plus, barre de progression). Les fichiers vont directement du navigateur au stockage privé Supabase (`livrables`, un dossier par formation) et se téléchargent par un lien signé valable une minute.
- **Support de cours généré par l'IA** (modèle « tâches courantes », Sonnet : la conception pédagogique est faite en amont, avec Opus, dans la fiche et le déroulé ; ici l'IA rédige à partir de ce plan, environ deux fois moins cher) : une **présentation PowerPoint au format ESME** (couverture avec la trame, programme, un intercalaire par module avec ses objectifs, puis des diapositives variées : notions, schémas d'étapes, comparaisons, cas de terrain, repères chiffrés, activités, synthèses, encadré « À retenir », **notes du formateur** sur chaque diapositive, diapositive de clôture avec contact, référente handicap et NDA) et une **fiche mémo** Word (l'essentiel, méthode, pièges, glossaire, « dès demain »). **La longueur suit la durée** : environ 9 diapositives par heure de chaque module du déroulé (12 à 40 par module).
- **Exercices générés par l'IA** : environ un exercice par heure (2 à 6 par module), situations professionnelles réalistes, consignes numérotées, production attendue, critères de réussite ; livret Word avec les énoncés par module, puis les **corrigés réservés au formateur** sur des pages à part.
- **Génération en arrière-plan, module par module** : on peut quitter la page ; elle affiche l'avancement (« 2 parties sur 6 ») et se met à jour seule. Chaque module est un appel séparé (sortie structurée validée, réflexion adaptative, repli automatique), la fiche et le plan sont mis en cache pour les modules suivants. Un verrou empêche deux générations simultanées ; une génération interrompue reprend où elle s'était arrêtée. En cas d'échec, le motif s'affiche et on relance.
- **Support à partir du support du formateur** : le formateur dépose son support (PowerPoint, PDF ou Word) dans l'onglet Support de cours ; au moment de générer, on choisit le **point de départ** : rédiger à partir du déroulé, ou partir de ce support, avec trois traitements : **« Mettre au format ESME »** (le contenu du formateur, tel quel : notions, exemples, chiffres et activités repris dans son ordre, sans notion nouvelle ; les diapositives denses sont découpées et des diapositives de structure — ouverture, consigne d'activité, synthèse — sont ajoutées à partir du déroulé ; une notion du module absente du support est signalée « À compléter par le formateur ») ou **« Mettre au format ESME et étoffer »** (tout le contenu du formateur est gardé, puis enrichi : explications, cas de terrain, schémas, activités, synthèses) ou **« Créer un vrai support à partir de mes notes »**. Dans tous les cas, **le nombre de diapositives suit la durée** de chaque module. Le texte et les notes du formateur sont lus diapositive par diapositive (page par page pour un PDF) et mis en cache avec la fiche pour tous les modules ; les mentions d'un autre organisme sont retirées. La fiche mémo est rédigée à partir du même support. Un support composé uniquement d'images est refusé avec un message clair.
- **Version finale déposée telle quelle** : un support déjà aux couleurs ESME et complet se dépose puis se marque **« version finale »** (étoile) ; il s'affiche en tête de la rubrique avec son bouton de téléchargement. Une seule version finale par rubrique (règle vérifiée par la base) ; possible aussi pour les exercices et le déroulé.
- **PDF au graphisme ESME** : la **fiche mémo** se télécharge en PDF mis en page (bandeau ESME, rubriques numérotées, méthode en étapes, pièges, « dès demain », glossaire, mentions ESME), en plus du Word modifiable ; le **déroulé pédagogique** se télécharge en PDF A4 paysage (bandeau ESME, objectif de la formation, un tableau par bloc dont l'en-tête se répète sur chaque page, mentions), en plus de l'Excel. Aperçus : `/impression/programmes/[id]/memo` et `/impression/programmes/[id]/deroule`.
- **Modifier la fiche rubrique par rubrique** : sur la fiche, chaque rubrique (Public cible, Objectifs, Programme…) a deux boutons : **✎ Taper moi-même** (on écrit le texte) et **✦ Reformuler avec l'IA** (on choisit ce que l'IA doit faire, elle propose une version qu'on accepte, modifie ou refuse). Le bouton mène directement à la rubrique, déjà ouverte dans le bon mode.
- **Déroulé consultable et modifiable** : chaque séquence s'ouvre **au clic** (objectifs, sous-objectifs, méthodes, contenus, ressources, évaluation). Pour chaque séquence : **✎ Taper moi-même**, **✦ Reformuler avec l'IA** (reformuler, proposer des activités, détailler, ou consigne libre ; la proposition s'affiche à côté de l'ancienne version, on l'accepte, la retouche ou la refuse ; rien n'est enregistré sans accord), **ajouter une séquence après**, **supprimer**. L'objectif stratégique se modifie aussi. Les modifications sont enregistrées (table `programme_deroules`, journalisée) et **servent partout** : téléchargements Excel et PDF, support de cours, exercices. Une étiquette indique l'origine (« Déroulé de départ », « Rédigé par la conception guidée », « Modifié par l'équipe ») ; « Annuler toutes les modifications » revient au déroulé automatique.
- **Conception guidée en 16 étapes** (ex-« pipeline PROMPT4–19 ») : outil avancé, rangé dans les *Options avancées* de l'onglet Déroulé et expliqué en tête de page ; les étapes sont numérotées 1 à 16 au lieu des codes PROMPT. Dans les Réglages, la carte s'appelle « Consignes de l'IA (avancé) ».
- **Visionneuses intégrées** (sans téléchargement) : **👁 Voir le PDF** de la fiche, **👁 Voir le PDF** du déroulé, **👁 Voir la fiche mémo**, et **👁 Voir le diaporama** du support généré : diapositives 16:9 au graphisme ESME (couverture, sommaire, intercalaires, contenus, clôture), flèches ou clavier ←/→, vignettes cliquables, barre d'avancement, notes du formateur. Chaque fichier déposé a un bouton **Voir** : PDF et images affichés tels quels, PowerPoint, Word et notes affichés page par page. Rien ne passe par un service extérieur (pas de visionneuse Microsoft en ligne).
- **Charger un cours ou des notes** : on dépose un cours (PowerPoint, Word, PDF) ou de simples notes (.txt, .md) ; au moment de générer, on choisit **« Mettre au format ESME »**, **« Mettre au format ESME et étoffer »** ou **« Créer un vrai support à partir de mes notes »** (l'IA rédige un support complet à partir d'un plan, d'idées ou de mots-clés, à la longueur de la formation). Déjà prêt aux couleurs ESME : on le marque « version finale ».
- **Rédiger avec l'abonnement Claude (claude.ai), en plus de la clé API** : les deux voies sont possibles. Le bouton « Générer » utilise la clé API (payante à l'usage) ; la carte **« Ou rédiger avec mon abonnement Claude (claude.ai) »** (onglets Support de cours et Exercices) fait rédiger le livrable dans une conversation claude.ai, sans frais d'API, dans les limites d'utilisation de l'abonnement. Une demande prête à copier (avec le point de départ et le traitement choisis pour un cours déposé) et un bouton « Ouvrir claude.ai ».
  - **Connecteur claude.ai** (une seule fois) : Paramètres › Connecteurs › Ajouter un connecteur personnalisé, nom « ESME Forge », URL `https://<domaine>/api/mcp`, puis « Se connecter » : Forge demande la connexion (mot de passe), puis affiche un écran de consentement (« Autoriser » / « Refuser »). Mise en œuvre OAuth 2.1 : métadonnées `/.well-known/oauth-protected-resource` et `/.well-known/oauth-authorization-server`, enregistrement dynamique du client (`/api/oauth/register`, adresses de retour https seulement, ou http://localhost), code d'autorisation à usage unique valable 5 minutes, stocké haché, **PKCE S256 obligatoire**, échange sur `/api/oauth/token`. Le jeton remis est un jeton personnel ordinaire (90 jours, visible et révocable dans « Accès Claude (MCP) ») : claude.ai agit avec **exactement les droits du compte** (RLS). Autorisations et refus sont journalisés. Tables `oauth_clients` et `oauth_codes` (RLS activée, aucune politique : accès serveur uniquement).
  - **Outils de rédaction** : `preparer_redaction_livrable` (ouvre la rédaction et renvoie les règles ESME, la fiche, le plan, la consigne de chaque partie — la même que celle de la clé API, support du formateur compris — et le format JSON attendu), `enregistrer_partie_livrable` (partie validée contre le même schéma, dans l'ordre ; une partie déjà écrite peut être remplacée ; à la dernière, le livrable est prêt et Forge fabrique les fichiers au graphisme ESME), `lire_deroule` / `modifier_deroule` (déroulé complet validé, enregistré comme une modification de l'équipe), `lire_rubriques_fiche` / `modifier_rubrique_fiche` (texte au format de l'éditeur, nouvelle version de la fiche). Réservés à l'admin et aux concepteurs.
  - Une rédaction menée depuis claude.ai est marquée comme telle : la page suit l'avancement (« en cours de rédaction dans claude.ai ») et **ne la reprend jamais avec la clé API** ; cliquer sur « Générer » reprend en revanche la main avec la clé API.
- **Centre de notifications** : une cloche dans la barre du haut compte les notifications non lues (le nombre s'affiche aussi dans le titre de l'onglet) ; son panneau liste les dernières, avec un lien direct : **support de cours, fiche mémo ou exercices prêts ou en échec** (clé API ou claude.ai), **newsletter prête à relire** ou en échec (rédigée par la tâche planifiée : toute l'équipe est prévenue), **note de veille** lancée à la main (prête, sans source, échec), **conception guidée** terminée ou en erreur, **formation attribuée** à un formateur. Une notification arrivée pendant qu'on travaille s'affiche aussi en bas de l'écran ; « Être alerté même hors de l'onglet » active les alertes du navigateur. Relecture toutes les 30 secondes et au retour sur l'onglet. Page **Notifications** : historique (200 dernières), filtre « Non lues », « Tout marquer comme lu », « Effacer les notifications lues ». Les notifications sont créées **par la base** (déclencheurs), quelle que soit la voie ; chacun ne voit que les siennes (RLS), seule la date de lecture se modifie, les liens sont internes uniquement.
- **Interface plus vivante** : écran d'attente au logo ESME animé pendant les chargements et les générations, apparition douce des pages, barre de progression animée, boutons qui réagissent au survol et au clic, aperçu dépliable du contenu généré. Les animations sont coupées si le système demande de réduire les mouvements.

## Démarrer en local

Prérequis : Node 22+, Docker.

```bash
npm install
```

```bash
npm run db:start
```

```bash
npx supabase status -o env
```

Recopier `API_URL`, `ANON_KEY` et `SERVICE_ROLE_KEY` dans `.env.local` (modèle : `.env.example`), puis :

```bash
npm run db:reset
```

```bash
npm run seed:dev
```

```bash
npm run dev
```

Ouvrir http://localhost:3000. Les liens magiques arrivent dans la boîte de test locale : http://127.0.0.1:54324.

Comptes de démonstration (local uniquement) : `admin@`, `concepteur@`, `formateur@`, `lecteur@esme-forge.test`.

## Tests

```bash
npm test
```

Tests unitaires (règles ESME, références, format texte des sections, différences, prompt mis en cache, exports Word et PowerPoint (mise en forme et disposition du modèle IA 100X21), lecture des vrais fichiers sources : classeur Excel 2027, catalogue PDF, fiches « Fiche Prog », aller-retour Word) et tests d'intégration contre la base locale : rôles, RLS, versions simultanées, droits du formateur selon le statut, commentaires, propositions IA, import de bout en bout avec doublons, idées (calcul du score, règles d'exclusion, plateau, post-traitement de la sortie du modèle, export Excel relu, RLS, ré-échelonnement des notes), veille (rejet d'un fait sans URL ou d'une URL non consultée, note « aucune source », boucle de recherche avec reprise après pause sur une API simulée, enregistrement et journal d'exécution, contraintes SQL, RLS, secret de la route planifiée), serveur MCP (jetons hachés, révocation définitive, expiration, session au nom du propriétaire soumise à la RLS, les onze outils appelés par un client MCP réel, droits par rôle), notifications (créées par la base pour les livrables, la newsletter, la veille, la conception guidée et l'attribution ; droits, lien interne seulement), rédaction depuis claude.ai (préparation avec règles, consignes et format, parties refusées si mal formées ou hors ordre, livrable prêt, jamais repris par la clé API, « Générer » reprend la main, lecteur refusé, déroulé et rubrique de fiche réécrits), connexion OAuth (métadonnées, adresses de retour, PKCE, code à usage unique, jeton valide), pipeline (définition des 16 étapes, contrôles du déroulé et des quiz, placement du cache, exports déroulé, quiz et Queoval relus, ordre imposé, enchaînement complet avec un modèle simulé, étapes à relancer, correction à la main, consignes modifiables, RLS, journal), livrables (lecture d'un support PowerPoint, PDF ou Word du formateur avec ses notes, consignes de remise au format ESME ou d'enrichissement, support du formateur gardé avec le livrable, une seule version finale par rubrique, plan tiré du déroulé, longueur selon la durée, rédaction module par module avec un modèle simulé, verrou et reprise, échec, PowerPoint et Word relus, dépôt de fichiers et droits, suppression d'une formation publiée réservée à l'admin), tableau de bord (semaines, tendance, répartition, tracé des courbes), diaporama (même découpage que le PowerPoint), déroulé modifiable (remplacer, ajouter, supprimer une séquence, refus des opérations impossibles, consigne de l'IA), notes texte comme point de départ (336 tests, dont la configuration de mise en production, le schéma complet, le refus de l'inscription libre et les règles des mots de passe).

```bash
npm run build && npm run test:e2e
```

Parcours de bout en bout dans Chromium : vrai lien magique, navigation et refus d'accès par rôle, réglages, cartographie, rendu de la fiche IA 300, exports PDF et Word, édition par section et versions, proposition IA acceptée ou refusée, circuit formateur et verrouillage à la validation, import Excel (correspondance, valeurs par défaut), import du catalogue PDF (doublons, fiche fidèle, lien depuis la cartographie), import Word, idées (saisie notée, rejet motivé, statut, brouillon de fiche depuis une idée, cartographie, export Excel avec moyennes, lecteur en lecture seule), veille (fait sans URL refusé avec message, note sourcée, filtres, lien vers l'idéation, signal sur la cartographie, lecteur en lecture seule, route planifiée refusée sans secret), serveur MCP (jeton créé dans l'interface, appels par un client MCP en HTTP, idée créée depuis Claude visible dans l'application, révocation effective, 401 sans jeton), pipeline (16 étapes, déroulé et quiz téléchargés, correction puis étapes à relancer, consignes modifiées par l'admin, export Queoval, droits du formateur et du lecteur), état du déploiement, connexion par mot de passe (compte créé par l'admin, changement obligatoire du mot de passe provisoire, réinitialisation, journal), formations (filtres en conception/publiées, inter/intra et nom, suppression, rubriques, support prêt téléchargé en PowerPoint, dépôt puis téléchargement d'un fichier, point de départ « support du formateur » et ses deux traitements, version finale, fiche mémo et déroulé en PDF ESME, A4 paysage pour le déroulé), interface (recherche rapide au clavier, menu réduit mémorisé), diaporama du support et aperçu d'un fichier déposé, trois traitements d'un cours dont « vrai support à partir de mes notes », déroulé ouvert au clic, modifié, conservé puis remis à zéro, rubriques de la fiche en un clic, PDF de la fiche affiché dans l'interface, tableau de bord analytique, connexion de claude.ai par OAuth (découverte, enregistrement, consentement, code, jeton, outils de rédaction listés) et carte « rédiger avec mon abonnement Claude » à côté du bouton « Générer » centre de notifications (cloche, alerte en bas de l'écran, lien direct, lue, page avec filtre et effacement) (51 tests). Si `ANTHROPIC_API_KEY` est définie, un test supplémentaire génère réellement la fiche « IA générative pour chefs de projet industriels » (appel payant, quelques minutes) et enregistre sa capture et son PDF dans `docs/captures/`.

## Mise en production (Vercel + Supabase cloud)

Guide pas à pas, entièrement dans le navigateur : [`docs/DEPLOIEMENT.md`](docs/DEPLOIEMENT.md). En résumé :

1. Supabase (région Paris) : exécuter [`supabase/deploiement/schema-complet.sql`](supabase/deploiement/schema-complet.sql) dans le SQL Editor (toutes les migrations en une transaction ; regénéré par `npm run db:schema-complet`, un test vérifie qu'il est à jour). **Désactiver l'inscription libre**. Aucun serveur d'envoi d'e-mails n'est nécessaire (connexion par mot de passe) ; s'il y en a un, coller les e-mails en français de [`supabase/templates/`](supabase/templates).
2. Vercel : importer le dépôt, renseigner les 6 variables (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_SITE_URL`, `ANTHROPIC_API_KEY`, `CRON_SECRET`), déployer. Le Cron hebdomadaire de `vercel.json` s'active seul.
3. Supabase : Site URL et `https://<domaine>/auth/callback` dans les URL de redirection ; créer le premier admin (Users → Add user, avec mot de passe) puis lui donner le rôle par une requête SQL ; les autres comptes se créent dans Utilisateurs.
4. Vérifier dans **Réglages → État du déploiement** (admin) : adresse publique, base à jour, comptes admin, clé API, secret du Cron, export PDF. Aucune valeur secrète n'y est affichée.

Préparé et vérifié en local :
- **Export PDF sur Vercel** : Chromium allégé (`@sparticuz/chromium`), choisi automatiquement sur Vercel et embarqué dans la seule fonction PDF ; la suite de bout en bout passe avec ce Chromium.
- **E-mails de connexion** en français, liens `token_hash` : ils fonctionnent même ouverts sur un autre appareil que celui de la demande.
- **Inscription libre désactivée** (comme en production) : un test vérifie que la clé publique ne permet pas de créer un compte.
- Le schéma complet a été appliqué sur une base vierge : mêmes 24 tables qu'en local.

Capture : [`deploiement-etat.png`](docs/captures/deploiement-etat.png).

## Organisation du code

```
supabase/migrations/   schéma, RLS, triggers d'audit, référentiels (source de vérité de la base)
src/proxy.ts           rafraîchissement de session et redirection des visiteurs non connectés
src/lib/auth.ts        profil courant, contrôle de rôle des pages et actions serveur
src/lib/roles.ts       rôles et navigation par rôle
src/lib/scoring.ts     note de pertinence (pondération, score)
src/lib/idees/         idéation : référentiels (enjeux, secteurs), règles d'exclusion et de plateau, enregistrement, post-traitement IA, export Excel
src/lib/veille/        veille : flux, règle « pas d'URL, pas de fait », tags, exécution d'un flux, saisie manuelle, secret du Cron
src/lib/mcp/           serveur MCP : jetons (hash, session au nom du propriétaire), outils, déclaration des outils et de leurs schémas
src/lib/tableur.ts     écriture d'un classeur .xlsx (plusieurs onglets, préambule, en-tête figé, ligne de moyennes avec formules)
src/lib/fiche/         schéma de fiche, règles ESME (normalisation, contrôles, durées, références), fiche exemple IA 300
src/lib/ia/            client Anthropic, prompts système mis en cache, génération de fiche et d'idées, recherche web de veille
src/lib/export/        exports Word (.docx) et PowerPoint (.pptx) ; l'export PDF est dans src/app/api/programmes/[id]/pdf
src/components/fiche-catalogue.tsx   rendu d'une fiche au format du catalogue (écran, impression, PDF)
src/lib/fiche/texte.ts format texte des sections (édition) et différences mot à mot
src/lib/edition.ts     enregistrement des sections et de l'en-tête, versions, restauration
src/lib/ia/reecrire-section.ts       réécriture d'une section par l'IA (proposition, jamais appliquée d'office)
src/lib/deploiement.ts contrôles de mise en production (page Réglages → État du déploiement)
src/lib/pipeline/      pipeline PROMPT4–19 : étapes et consignes brouillon, schémas de sortie, contrôles, exécution, exports déroulé, quiz et Queoval
src/lib/livrables/     supports de cours, fiche mémo et exercices : schémas, plan par module, consignes, rédaction avec verrou, fichiers déposés
src/components/documents/  fiche mémo et déroulé au graphisme ESME (aperçu et PDF)
src/components/formation/  onglets, génération et suivi, dépôt de fichiers, page de rubrique
src/components/barre-laterale.tsx, barre-haut.tsx, icone.tsx, compteur.tsx, effets-interface.tsx  habillage : menu, recherche rapide (Ctrl K), pictogrammes, compteurs, halo au survol
src/lib/import/        lecture des fichiers (Excel, CSV, Word, PDF), en-têtes et correspondances, conversion en fiche, import
src/app/(app)/         pages de l'application connectée
sources/               documents de référence (charte, catalogue, signature pédagogique, déroulés types)
tests/  e2e/           Vitest (unitaires + RLS) et Playwright
```
