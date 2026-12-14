# ESME Forge

Atelier de conception pédagogique d'ESME Executive Education : veille, idéation, génération de programmes au format du catalogue 2027, édition par les formateurs avec l'IA, connexion à Claude.

Le plan complet (architecture, modèle de données, étapes) est dans [`docs/PLAN.md`](docs/PLAN.md).

## Avancement

| Étape | Contenu | État |
|---|---|---|
| 1 | Socle : authentification, rôles, modèle de données, charte | **terminée** |
| 2 | Génération libre → fiche catalogue → PDF / Word | à venir |
| 3 | Éditeur formateur, réécriture IA en diff, versions, commentaires | à venir |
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

Tests unitaires et tests d'intégration des rôles contre la base locale (30 tests).

```bash
npm run build && npm run test:e2e
```

Parcours de bout en bout dans Chromium : vrai lien magique, navigation et refus d'accès par rôle, réglages, cartographie (6 tests).

## Mise en production (Vercel + Supabase cloud)

1. Créer le projet Supabase, puis appliquer les migrations : `npx supabase link` puis `npx supabase db push`.
2. Dans Supabase → Authentication : URL du site = URL Vercel, ajouter `https://<domaine>/auth/callback` aux URL de redirection, configurer un SMTP d'envoi.
3. Dans Vercel, renseigner les variables de `.env.example` (la clé service et la clé Anthropic uniquement côté serveur).
4. Créer le premier compte admin : inviter l'adresse depuis le tableau de bord Supabase, puis lui donner le rôle `admin` dans `app_metadata` (`{"role": "admin"}`).

## Organisation du code

```
supabase/migrations/   schéma, RLS, triggers d'audit, référentiels (source de vérité de la base)
src/proxy.ts           rafraîchissement de session et redirection des visiteurs non connectés
src/lib/auth.ts        profil courant, contrôle de rôle des pages et actions serveur
src/lib/roles.ts       rôles et navigation par rôle
src/lib/scoring.ts     note de pertinence (pondération, score)
src/app/(app)/         pages de l'application connectée
sources/               documents de référence (charte, catalogue, signature pédagogique, déroulés types)
tests/  e2e/           Vitest (unitaires + RLS) et Playwright
```
