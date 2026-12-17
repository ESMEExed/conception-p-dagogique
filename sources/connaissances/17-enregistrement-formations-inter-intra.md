---
visible: admin, concepteur, lecteur
---
# Process d’enregistrement des formations spécifiques Inter et Intra

Source : document transmis le 17/12/2026. Plusieurs règles sont encore **à faire valider** (voir la dernière partie) : signale-le quand la question y touche.

Toute formation spécifique, Inter ou Intra, reçoit un **code ESME unique** au format code de base + X + n° d’ordre et s’enregistre en **10 étapes** dans le **Tableau de suivi des références** (onglet Formations).

Une formation reprise telle quelle du catalogue, sans adaptation, garde son code catalogue : elle ne passe pas par ce process.

## Lien avec ESME Forge

Dans ESME Forge, la référence d’une formation est attribuée automatiquement au format catalogue (pas de 10 après la plus haute de la thématique, par exemple IA 430). Forge ne gère pas les codes spécifiques en « X » : à l’import, une réf. comme « IA 100X2 » est remplacée par la prochaine réf. catalogue libre de la thématique. **Le code ESME d’une formation spécifique s’attribue et s’enregistre donc dans le Tableau de suivi des références, hors de Forge**, selon ce process. La fiche programme peut être conçue dans Forge (Nouvelle formation, choix Inter ou Intra), puis le code ESME est reporté sur la fiche (étape 7).

## Inter ou Intra : ce qui change

Le process est le même dans les deux cas. Seuls le libellé du client, le classement et le nom du fichier changent.

| Élément | Inter | Intra |
|---|---|---|
| Public | Participants de plusieurs entreprises, session ouverte | Salariés d’une seule entreprise |
| Colonne « Au catalogue 2027 » | SPECIFIQUE | SPECIFIQUE |
| Code | Code de base + X + n° | Code de base + X + n° |
| Colonne Client | NOM CLIENT (Inter) | NOM CLIENT |
| Dossier de la fiche | Spécifiques / NOM CLIENT / Inter | Spécifiques / NOM CLIENT / Intra |
| Nom du fichier | CODE - Intitulé court - NOM CLIENT Inter - AAAA-MM-JJ.pdf | CODE - Intitulé court - NOM CLIENT Intra - AAAA-MM-JJ.pdf |

## Règle de codification

- **Format** : code de base, espace, numéro, puis X et un numéro d’ordre. Exemples : IA 100X2, CYB 100X1.
- **Code de base** : celui indiqué dans la demande (client ou direction). À défaut, le code catalogue le plus proche par le contenu, validé avant saisie.
- **Numéro après le X** : séquentiel par code de base, tous clients confondus, dans l’ordre de création. Prochain numéro = plus grand numéro existant + 1.
- **Jamais de réutilisation** : un code attribué reste pris, même si la formation est abandonnée. On l’indique en Observation.
- **Toujours un numéro** : pas de code en « X » seul.
- **Code du client** : si le client a ses propres codes, ils vont dans une colonne « Code client », jamais dans la colonne Code. Un code client peut être identique à un code ESME désignant une autre formation.

## Étapes d’enregistrement

1. **Qualifier la demande** : client, Inter ou Intra, nombre de fiches programme reçues, correspondance de codes fournie ou non, ordre de programmation éventuel.
2. **Fixer le code de base** : reprendre celui de la demande, sinon proposer le code catalogue le plus proche et le faire valider.
3. **Trouver le prochain numéro libre** : filtrer la colonne Code sur « [code de base]X », relever le plus grand numéro, ajouter 1.
4. **Vérifier l’absence de doublon** : recherche exacte (Ctrl+F, « Cellule entière ») sur le code envisagé, puis sur l’intitulé. Si la formation existe déjà, mettre à jour la ligne au lieu d’en créer une.
5. **Saisir la ligne** selon le tableau ci-dessous.
6. **Ranger la ligne** juste après la dernière ligne portant le même code de base, dans l’ordre X1, X2, X3…
7. **Reporter le code ESME sur la fiche programme** (en-tête ou pied de page).
8. **Nommer et classer le fichier** selon la convention Inter ou Intra. Nouvelle version : nouveau fichier daté, l’ancien va dans un sous-dossier Archives.
9. **Dater** : colonne « Date création / MAJ » au jour de la saisie.
10. **Confirmer par mail au demandeur** les codes attribués et l’ordre de programmation, en signalant tout écart entre la demande et les fiches reçues.

## Colonnes du Tableau de suivi des références (onglet Formations)

| Colonne | Contenu | Exemple |
|---|---|---|
| Code | Code ESME | IA 100X2 |
| Au catalogue 2027 | SPECIFIQUE | SPECIFIQUE |
| Domaine | Liste déroulante | Numérique |
| Durée | Format n j ou ½ j | 1 j |
| Intitulé | Titre exact de la fiche programme | Initiation à l’IA générative pour les professionnels |
| Formateur | NOM en majuscules, ou « A définir » | OGER |
| Client | NOM CLIENT (Inter) ou NOM CLIENT | FORMAPELEC (Inter) |
| Code client | Code du client, s’il en a un | IA 100 |
| Parcours / ordre | Si la formation s’inscrit dans une suite de sessions | Inter FORMAPELEC – 1/3 |
| Date création / MAJ | JJ/MM/AAAA | 17/12/2026 |
| Observation | Statut, attente, écart constaté | Fiche reçue le 17/12 |

Avant la première saisie, corriger les validations de données du tableau : à partir de la ligne 71, la liste des domaines s’applique à la colonne Durée et le contrôle de date à la colonne Observation.

## Contrôles avant clôture

- [ ] Aucun code client dans la colonne Code
- [ ] Aucun code en double dans la colonne Code
- [ ] Numéros après le X dans l’ordre, sans trou non expliqué
- [ ] Client libellé selon la convention Inter ou Intra
- [ ] Intitulé et durée identiques à la fiche programme
- [ ] Code ESME présent sur la fiche
- [ ] Fichier nommé et classé selon la convention
- [ ] Date de création ou de mise à jour renseignée
- [ ] Mail de confirmation envoyé

## Points à faire valider

Ces choix fixent la règle pour toutes les formations à venir. Tant qu’ils ne sont pas tranchés, présente-les comme ouverts et renvoie vers la direction (Hervé Jacques) ou la responsable pédagogique et opérations (Yousra Ouaaddi).

1. **Choix du code de base** : reprendre le code du client, ou retenir la formation ESME la plus proche par le contenu ?
2. **Modules d’une formation spécifique** : quel format ? Le tableau contient déjà IA 100X21 à IA 100X27, qu’on peut lire comme des déclinaisons de IA 100X2.
3. **Nouvelles colonnes « Code client » et « Parcours / ordre »** : à ajouter, ou ces informations vont-elles en Observation ?
4. **Ordre de programmation** : simple ordre du calendrier des sessions, ou prérequis obligatoire entre formations ?
5. **Arborescence des fiches sur le drive** : la convention Spécifiques / NOM CLIENT / Inter ou Intra convient-elle ?
