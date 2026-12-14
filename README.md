# ESME Forge

Atelier de conception pédagogique d'ESME Executive Education : veille, idéation, génération de programmes au format du catalogue 2027, édition par les formateurs avec l'IA, connexion à Claude.

Le plan complet (architecture, modèle de données, étapes) est dans [`docs/PLAN.md`](docs/PLAN.md).

## Avancement

| Étape | Contenu | État |
|---|---|---|
| 1 | Socle : authentification, rôles, modèle de données, charte | **terminée** |
| 2 | Génération libre → fiche catalogue → PDF / Word | **construite, en attente de la génération réelle de validation** |
| 3 | Éditeur formateur, réécriture IA en diff, versions, commentaires | **terminée** (réécriture IA : circuit vérifié, appel réel à tester avec la clé) |
| 4 | Import Excel / CSV / Word / PDF avec correspondance des colonnes | à venir |
| 5 | Idéation avec note de pertinence détaillée | à venir |
| 6 | Veille sourcée et planification hebdomadaire | à venir |
| 7 | Serveur MCP (connexion avec Claude) | à venir |
| 8 | Pipeline PROMPT4–19, déroulé détaillé, quiz | à venir |

### Étape 1 : ce qui fonctionne

- **Connexion par lien magique**, sur invitation uniquement : une adresse inconnue reçoit la même réponse qu'une adresse connue, sans e-mail envoyé.
- **Quatre rôles** (admin, concepteur, formateur, lecteur), appliqués dans la base par la sécurité au niveau des lignes (RLS), pas seulement dans l'interface :
  - un formateur ne voit que les programmes qui lui sont attribués, et ne les édite que tant qu'ils ne sont ni validés ni publiés ;
  - seuls l'admin et les concepteurs changent le statut d'un programme (Brouillon → En revue formateur → Validé pédagogie → Publié) ; la publication enregistre qui et quand ;
  - le rôle d'un compte n'est modifiable que par un admin (il est stocké dans `app_metadata`, que l'utilisateur ne peut pas écrire) ;
  - l'historique des versions est immuable ; une source de veille sans URL est refusée.
- **Modèle de données complet** (toutes les tables des étapes 1 à 8), avec les référentiels du catalogue 2027 : 4 familles et leurs couleurs de fiche, 16 thématiques, les 48 formations existantes, les 6 critères de pertinence et les mentions fixes.
- **Journal d'audit** automatique (qui, quand, quels champs) sur les tables métier, consultable par l'admin.
- **Administration** : invitation et rôles des utilisateurs, pondération des critères (contrôle somme = 100), journal.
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

Comparaison visuelle : [`docs/captures/etape2-fiche-ia300.png`](docs/captures/etape2-fiche-ia300.png) (rendu Forge) face à la page 34 du catalogue 2027.

**Reste à faire pour clore l'étape 2** : lancer la génération réelle de « IA générative pour chefs de projet industriels » une fois `ANTHROPIC_API_KEY` disponible (`npm run test:e2e` l'exécute automatiquement), puis comparer la fiche obtenue à une fiche du catalogue.

Captures : [`docs/captures/`](docs/captures).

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

Tests unitaires (règles ESME, références, format texte des sections, différences, prompt mis en cache, export Word) et tests d'intégration contre la base locale : rôles, RLS, versions simultanées, droits du formateur selon le statut, commentaires, propositions IA (66 tests).

```bash
npm run build && npm run test:e2e
```

Parcours de bout en bout dans Chromium : vrai lien magique, navigation et refus d'accès par rôle, réglages, cartographie, rendu de la fiche IA 300, exports PDF et Word, édition par section et versions, proposition IA acceptée ou refusée, circuit formateur et verrouillage à la validation (12 tests). Si `ANTHROPIC_API_KEY` est définie, un dixième test génère réellement la fiche « IA générative pour chefs de projet industriels » (appel payant, quelques minutes) et enregistre sa capture et son PDF dans `docs/captures/`.

## Mise en production (Vercel + Supabase cloud)

1. Créer le projet Supabase, puis appliquer les migrations : `npx supabase link` puis `npx supabase db push`.
2. Dans Supabase → Authentication : URL du site = URL Vercel, ajouter `https://<domaine>/auth/callback` aux URL de redirection, configurer un SMTP d'envoi.
3. Dans Vercel, renseigner les variables de `.env.example` (la clé service et la clé Anthropic uniquement côté serveur). La génération d'une fiche dure une à trois minutes : la page déclare `maxDuration = 300`, ce qui suppose un plan Vercel qui l'autorise.
4. Export PDF sur Vercel : les fonctions Vercel n'embarquent pas Chromium. Ajouter un Chromium compatible serverless (par exemple `@sparticuz/chromium`, chemin passé dans `PDF_CHROMIUM_PATH`), ou utiliser « Aperçu impression » puis « Enregistrer au format PDF » du navigateur, qui donne le même rendu.
5. Créer le premier compte admin : inviter l'adresse depuis le tableau de bord Supabase, puis lui donner le rôle `admin` dans `app_metadata` (`{"role": "admin"}`).

## Organisation du code

```
supabase/migrations/   schéma, RLS, triggers d'audit, référentiels (source de vérité de la base)
src/proxy.ts           rafraîchissement de session et redirection des visiteurs non connectés
src/lib/auth.ts        profil courant, contrôle de rôle des pages et actions serveur
src/lib/roles.ts       rôles et navigation par rôle
src/lib/scoring.ts     note de pertinence (pondération, score)
src/lib/fiche/         schéma de fiche, règles ESME (normalisation, contrôles, durées, références), fiche exemple IA 300
src/lib/ia/            client Anthropic, prompt système mis en cache, génération de fiche
src/lib/export/        export Word (.docx) ; l'export PDF est dans src/app/api/programmes/[id]/pdf
src/components/fiche-catalogue.tsx   rendu d'une fiche au format du catalogue (écran, impression, PDF)
src/lib/fiche/texte.ts format texte des sections (édition) et différences mot à mot
src/lib/edition.ts     enregistrement des sections et de l'en-tête, versions, restauration
src/lib/ia/reecrire-section.ts       réécriture d'une section par l'IA (proposition, jamais appliquée d'office)
src/app/(app)/         pages de l'application connectée
sources/               documents de référence (charte, catalogue, signature pédagogique, déroulés types)
tests/  e2e/           Vitest (unitaires + RLS) et Playwright
```
