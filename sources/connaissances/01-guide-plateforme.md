# Guide d'utilisation d'ESME Forge

ESME Forge est l'atelier de conception pédagogique d'ESME Executive Education. Le travail suit un ordre logique : on **observe** (veille), on **imagine** (idées), on **conçoit** (formations : fiche, déroulé, support, exercices), puis on **diffuse** (catalogue, newsletter, e-learning).

## Rôles et droits

- **Admin** : tout, plus Utilisateurs, Réglages et Journal.
- **Concepteur·rice** : veille, idées, création et conception des formations, import, changement de statut, attribution des formateurs.
- **Formateur·rice** : ne voit que les formations qui lui sont attribuées ; les modifie tant qu'elles sont en *Brouillon* ou *En revue formateur* ; ensuite lecture seule mais peut commenter. Ne voit ni la veille, ni les idées, ni l'import.
- **Lecteur·rice** : consulte (formations, veille, idées) sans modifier ni commenter.

Si un bouton n'apparaît pas, c'est le plus souvent une question de rôle : demander à l'admin.

## Se repérer dans l'interface

- **Menu à gauche**, en quatre groupes : *Pilotage* (Tableau de bord, Cartographie), *Conception* (Veille, Idées, Formations, E-learning s'il est activé), *Diffusion et outils* (Newsletter, Import, Accès Claude), *Administration* (Utilisateurs, Réglages, Journal). Le bouton en bas du menu le réduit aux pictogrammes.
- **Recherche rapide** : `Ctrl K` (ou `⌘ K` sur Mac), ou le champ en haut de chaque page. Trouve une formation par référence (« IA 300 ») ou par titre, et les pages de l'application. Flèches et Entrée pour ouvrir, Échap pour fermer.
- **Barre du haut** : raccourcis « Idées par l'IA » et « Nouvelle formation » (admin et concepteurs), pastille « IA connectée » (verte si la clé Claude est branchée), **cloche des notifications**.
- **Notifications** : la cloche compte les non lues ; elle prévient quand un support, une fiche mémo, des exercices, une newsletter, une note de veille ou une conception guidée est prêt ou en échec, et quand une formation est attribuée à un formateur. Lien direct vers l'élément. Page complète : Notifications.
- **Assistant** (bouton en bas à droite) : répond aux questions sur la plateforme et les process, et lit les formations, idées et notes de veille auxquelles vous avez accès.

## Tableau de bord (`/`)

Indicateurs (formations, en conception, idées, notes de veille) avec tendance sur 12 semaines, courbe d'activité, statuts, répartition par domaine, volume en heures. Carte **« Formations publiées »** et carte **« Livrables par formation »** : combien de formations ont une fiche, un déroulé, un support, une fiche mémo, des exercices ; les liens « Avec » / « Sans » ouvrent la liste filtrée. Actions rapides et dernières formations modifiées.

## Cartographie (`/cartographie`)

L'offre en 4 familles et leurs sous-thématiques, en croisant le catalogue 2027, les formations en conception, les idées et les signaux de veille. Les **zones vides** sont signalées (« Aucune offre : signal de veille à exploiter »). Chaque vignette est cliquable.

## Veille (`/veille`)

- Notes classées en 5 flux : métiers et secteurs, réglementaire des secteurs, formation professionnelle, qualité Qualiopi, opportunités de formation. Filtres par flux, enjeu, secteur, dispositif, métier, statut, titre.
- **Lancer la veille** : « Lancer les 5 flux » ou un flux seul. On peut continuer à travailler : « Derniers lancements » passe de « En cours » au résultat. Elle tourne aussi automatiquement chaque lundi.
- **Règle : pas d'URL, pas de fait.** Un fait sans source vérifiable est écarté ; s'il n'en reste aucun, la note l'indique au lieu d'inventer.
- **Saisie manuelle** (`/veille/nouvelle`) : jusqu'à six faits, chacun avec son URL, le titre de la source et un extrait cité.
- **Fiche d'une note** : synthèse, faits avec sources, idées liées, bouton **« Générer des idées à partir de cette note »**, statut (nouvelle, lue, archivée).

## Idées (`/idees`)

- Liste triée par **note de pertinence /100** (6 critères pondérés, pondération réglée par l'admin), filtres statut / catalogue / enjeu, export Excel.
- **Saisie libre** (`/idees/nouvelle`) : intitulé, description, objectif, catalogue **socle ou niche** (obligatoire), enjeu, secteur, thématique, public, dispositifs (inter, intra, POEI, reconversion / VAE), durée indicative, 3 à 5 arguments reliés aux notes de veille, risques, note par critère avec justification.
- **Idées par l'IA** (`/idees/generer`) : à partir de notes de terrain (compte rendu client, appel d'offres…) et/ou de notes de veille cochées, Claude propose 1 à 5 idées argumentées et notées.
- **Règles automatiques** : une idée sur une thématique exclue (bureautique, RH, coaching / supervision d'équipes, santé avancée, restauration, négociateur technico-commercial) est enregistrée **rejetée** avec son motif ; une formation qui suppose un plateau technique lève l'**alerte plateau** (sauf fabrication additive) ; « argent public » est refusé.
- **Statuts** : proposée → retenue / rejetée (motif obligatoire) → développée.
- **Développer en formation** : sur la fiche idée, « Concevoir la fiche avec Claude » (Nouvelle formation préremplie) ou « Créer un brouillon de fiche » (sans IA). L'idée passe « développée ».

## Formations (`/programmes`)

- Filtres **Toutes / En conception / Publiées**, **Inter / Intra**, recherche par nom ou référence, domaine, filtres **Avec / Sans** par livrable ; liste déroulante pour aller directement à une formation. Bouton **Importer** et export **Queoval** (équipe).
- **Nouvelle formation** (`/programmes/nouveau`) : une idée libre (« IA générative pour chefs de projet industriels »), Inter ou Intra, nom exact facultatif, contraintes facultatives (thématique, durée, modalité, catalogue, public). Claude rédige la fiche complète au format catalogue ; champs **Client** et **Code de base du code ESME** (celui de la demande). La formation reçoit automatiquement un **code ESME** au format code de base + X + numéro (IA 100X2) ; sans code de base, Forge propose la formation du catalogue la plus proche, à valider sur la page de la formation (carte « Code ESME »). Les formations publiées gardent leur référence. Voir aussi **Codification ESME** (`/reglages/codes`) pour attribuer les codes aux formations en conception, noter les codes déjà pris dans le Tableau de suivi et consulter le registre.
- **Statuts** : Brouillon → En revue formateur → Validé pédagogie → Publié. Seuls l'admin et les concepteurs changent le statut et attribuent les formateurs (sur la page de la formation).
- **Supprimer** une formation : bouton « Supprimer » avec confirmation (fiche, versions, déroulé, supports, exercices et fichiers).

### Les rubriques d'une formation (onglets)

1. **Fiche programme** : affichage au modèle ESME « Fiche Prog » (deux pages A4). Téléchargement **PDF, Word, PowerPoint** ; **Voir le PDF** sans télécharger. Chaque rubrique (Public, Objectifs, Prérequis, Programme…) a deux boutons : **✎ Taper moi-même** et **✦ Reformuler avec l'IA** (reformuler, raccourcir, rendre plus opérationnel, mettre en conformité, consigne libre). La proposition de l'IA s'affiche en différences (ajouts en bleu, retraits barrés) : **Accepter**, **Modifier avant d'accepter** ou **Refuser**. Rien n'est appliqué sans accord.
2. **Déroulé pédagogique** (`/programmes/[id]/deroule`) : tant que la conception guidée n'est pas faite, un **déroulé de départ** est construit sans IA (bloc J-3 avec test de positionnement, un module par demi-journée, évaluation des acquis à la fin). Chaque séquence s'ouvre au clic : ✎ Taper moi-même, ✦ Reformuler avec l'IA, ajouter une séquence après, supprimer. Téléchargement **Excel et PDF** au format ESME. Les modifications servent partout (exports, support, exercices).
3. **Support de cours** : **Générer** une présentation PowerPoint au format ESME (avec notes du formateur) et une **fiche mémo** (Word et PDF). La génération se fait en arrière-plan, module par module : on peut quitter la page, une notification prévient. On peut partir **du déroulé** ou **d'un support déposé par le formateur** : « Mettre au format ESME », « Mettre au format ESME et étoffer », ou « Créer un vrai support à partir de mes notes ». **Voir le diaporama** sans télécharger.
4. **Exercices** : environ un exercice par heure, situations professionnelles réalistes ; livret Word avec énoncés par module et **corrigés réservés au formateur**.

Dans chaque rubrique : **déposer ses propres fichiers** (glisser-déposer, 50 Mo max : PowerPoint, Word, Excel, PDF, .txt, .md, images), bouton **Voir** pour chaque fichier, et **★ version finale** pour un document déjà prêt aux couleurs ESME (une seule par rubrique, affichée en tête).

**Rédiger avec l'abonnement Claude (claude.ai)** : alternative gratuite au bouton « Générer » (qui utilise la clé API payante) pour le support et les exercices. Une demande prête à copier et un bouton « Ouvrir claude.ai » ; il faut avoir ajouté une fois le connecteur ESME Forge dans claude.ai (voir Accès Claude).

### Autres pages d'une formation

- **Éditeur** (`/programmes/[id]/editer`) : chaque section et l'en-tête (titre, durée, modalité, catalogue, dispositifs) s'éditent séparément. Chaque enregistrement crée une **version**. Si quelqu'un a modifié la section entre-temps, l'enregistrement est refusé au lieu d'écraser son travail. **Commentaires** par section (réponses, résolution).
- **Versions** (`/programmes/[id]/versions`) : comparer n'importe quelle version avec l'actuelle, **restaurer** (crée une nouvelle version ; l'historique n'est jamais effacé).
- **Conception guidée en 16 étapes** (Options avancées de l'onglet Déroulé, `/programmes/[id]/pipeline`, équipe seulement) : analyse du besoin, situations cibles, objectifs, niveaux de Bloom, alignement, architecture, piliers de l'apprentissage, ressources, déroulé détaillé, quiz de positionnement J-3, évaluation des acquis, contrôle Qualiopi. Une étape seule ou « Enchaîner les étapes restantes ». Corriger une étape fait passer les suivantes « À relancer ». Exports Excel du déroulé et des quiz.

## Import (`/import`, admin et concepteurs)

Excel, CSV, Word ou PDF (4 Mo max, le fichier n'est pas conservé). Pour un tableau, chaque colonne est associée à un champ de la fiche (proposition automatique modifiable). Pour Word et PDF, les rubriques d'une fiche sont reconnues (le catalogue 2027 en PDF donne une fiche par page). **Aperçu avant import** : doublons signalés, sections à compléter signalées ; on coche les lignes à importer. Chaque ligne devient une formation en **brouillon**. Rien n'est inventé : ce qui manque reste vide, à compléter dans l'éditeur.

## Newsletter (`/newsletters`)

Chaque mois, Claude rédige un brouillon à partir des notes de veille du mois (édito, rubriques avec sources, quiz de 5 à 10 questions). L'équipe relit, corrige puis **publie**. Les formateurs la lisent et répondent au quiz **une seule fois** ; le corrigé apparaît après la réponse. L'équipe voit qui a répondu et avec quel score.

## E-learning (`/elearning`, si activé par l'admin)

Décliner une formation en module e-learning exportable en SCORM, depuis la carte « E-learning » de la formation. Il faut un **vrai déroulé** (modifié par l'équipe ou issu de la conception guidée). Cinq étapes : **Cadrage** (format, durée, public, benchmark) → **Transposition** (pour chaque séquence : e-learning, classe virtuelle, présentiel ou non transposable ; à valider) → **Storyboard** (scénario et écrans ; à valider) → **Production** (activités jouables, éditeur en trois colonnes, aperçu ordinateur / mobile, lien d'aperçu protégé pour un expert ou un client) → **Contrôle et export** (paquet SCORM 1.2 à déposer tel quel sur la plateforme LMS). Les objectifs de la formation sont repris mot pour mot et l'original n'est jamais modifié.

## Accès Claude (`/acces-claude`)

Brancher Claude (claude.ai ou Claude Code) sur Forge.
- **claude.ai** : Paramètres › Connecteurs › Ajouter un connecteur personnalisé, nom « ESME Forge », URL `https://<domaine de Forge>/api/mcp`, puis « Se connecter » et « Autoriser ».
- **Claude Code** : créer un **jeton personnel** (affiché une seule fois, validité au choix, révocable) et lancer la commande affichée.
Claude agit alors avec vos droits : un lecteur lit sans écrire, un formateur ne voit que ses formations.

## Administration (admin)

- **Utilisateurs** : créer un compte et choisir son rôle ; un **mot de passe provisoire** s'affiche une seule fois, à transmettre à la personne, qui choisit le sien à sa première connexion. Changer un rôle, réinitialiser un mot de passe, désactiver ou réactiver un compte.
- **Réglages** : pondération des critères de la note de pertinence (somme = 100), visibilité du module E-learning, consignes de la conception guidée (« Consignes de l'IA (avancé) »), état de la mise en ligne, modèles Claude utilisés (consultation), mentions fixes des fiches (référente handicap, NDA, contact).
- **Journal** : qui a fait quoi et quand, sur toutes les données.

## Connexion et mot de passe

Connexion par adresse et mot de passe. Mot de passe oublié : « Nouveau mot de passe » sur la page de connexion. Pas de compte : le demander à l'admin.

## Règles ESME appliquées partout

- Titre de formation à l'impératif ; durée à la demi-journée.
- Prérequis terminés par « Auto-positionnement individuel initial. »
- Méthodes introduites par « Une pédagogie active et expérientielle combinant : »
- Ligne « Évaluation individuelle finale des acquis ».
- Jamais « argent public ».
- ESME n'a pas de plateau technique hors fabrication additive : écrire « via partenaire / site employeur ».
- Thématiques exclues : bureautique, RH, coaching / supervision d'équipes, santé avancée, restauration, négociateur technico-commercial.
- Déroulé : test de positionnement J-3 en tête, évaluation des acquis au dernier module, questionnaire de satisfaction.
