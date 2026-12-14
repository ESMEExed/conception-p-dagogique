# ESME FORGE — Plan de conception (v0, à valider)

Atelier de conception pédagogique d'ESME Executive Education.
Ce document est le plan demandé avant de coder : architecture, modèle de données, étapes, tests.

---

## 0. Ce que j'ai lu dans les sources

| Source | Statut | Ce que j'en retiens |
|---|---|---|
| Charte graphique ESME Exed (9 p.) | lue | Bleu ESME `#174290`, Framboise `#EB63A0` ; secondaires `#162259` (nuit), `#3D276E` (violet), `#6A2B62` (prune), `#F4E4D9` (sable), `#D1D9E8` (gris bleu), `#A879B4` (lilas), `#F4ABBF` (rose), `#FBF4EE` (crème). Typo unique **Kumbh Sans** (Light → ExtraBold). Gimmicks : rond, chevron `>`, triangle framboise ; trame de points. Pictos bleu + framboise. |
| Catalogue 2027 (68 p.) | lu (structure + ~20 fiches) | Gabarit de fiche décrit en §4. 4 thématiques, chacune avec sa couleur de bandeau. Coordonnées et accessibilité p. 68. |
| Catalogue IA & Robotique (xlsx, 6 onglets) | lu | Colonnes réelles : Réf., Formation, Bloc, Domaine, Sous-domaine, « Pourquoi c'est pertinent », Niveau (1 Découvrir → 4 Coder), Public, Durée j/h, Statut (Existant/Nouveau/En préparation), Lancement, Outils, Évolution. → sert de jeu de test pour l'import. |
| Nouveau catalogue IA cyber (HTML) | lu | Contient le logo en base64 (je peux l'extraire) et les variables CSS déjà alignées sur la charte. |
| Signature pédagogique (PDF v2) | lue | Transcrite intégralement dans `sources/signature-pedagogique.md` pour les prompts. |
| **PROMPT4 à PROMPT19** | **absents** | Nécessaires pour l'étape 8 (pipeline). |
| Déroulés pédagogiques types (2 xlsx) | lus | Colonnes : Jour, Horaire, Durée, Objectifs généraux, Sous-objectifs opérationnels, Méthodes et activités, Contenus, Ressources, Modalité de suivi et d'évaluation ; test de positionnement à J-3. Modèle de sortie du déroulé (étape 8). |
| Logo | provisoire | Extrait du HTML (180×240) et recoloré aux couleurs de la charte. À remplacer par le fichier original pour les exports PDF/Word. |

---

## 1. Architecture

```
┌─────────────────────────────── Next.js 15 (App Router, TypeScript) ───────────────────────────────┐
│  UI (Tailwind, Kumbh Sans, tokens charte)        Routes serveur / Server Actions                  │
│  ├─ /veille   ├─ /idees   ├─ /programmes         ├─ lib/ai      → SDK Anthropic (cache, outils)   │
│  ├─ /import   ├─ /reglages (admin)               ├─ lib/rules   → filtres métier déterministes    │
│  └─ /programmes/[id] : fiche + éditeur Tiptap    ├─ lib/export  → PDF (Chromium), DOCX, XLSX, CSV  │
│                                                  ├─ lib/import  → xlsx, csv, docx, pdf → mapping  │
│  /api/mcp  (serveur MCP Streamable HTTP)         └─ /api/cron/veille (hebdo)                       │
└───────────────────────────────────────────┬───────────────────────────────────────────────────────┘
                                            │
                     Supabase : Postgres + Auth + RLS (rôles) + Storage (fichiers importés, exports)
                                            │
                     API Anthropic : claude-opus-5-5 (conception), claude-sonnet-5-5 (réécritures, résumés)
                                     outils serveur web_search / web_fetch pour la veille
```

Choix et justification :

- **Next.js + Tailwind + Supabase + Tiptap** : je valide ta stack. Migrations **SQL Supabase** versionnées (`supabase/migrations`) et accès aux données par le client Supabase, pour que **toutes les requêtes utilisateur passent par la RLS** (un ORM en connexion directe la contournerait). Validation **Zod** partout (entrées UI, sorties IA, outils MCP).
- **Un seul schéma « Programme » (JSON typé)** est la source de vérité : la fiche écran, le PDF, le Word, l'export Dokelio et les outils MCP lisent tous ce même objet. Aucune mise en page n'est dupliquée.
- **PDF** : rendu HTML de la fiche → PDF via Chromium (Playwright), pour une fidélité pixel au gabarit catalogue. **Word** : librairie `docx`, mêmes styles (Kumbh Sans embarquée, couleurs, encadrés).
- **IA** :
  - Bloc système commun mis en cache (`cache_control`) : signature pédagogique complète + règles métier + 6 à 8 fiches catalogue de référence (few-shot) + PROMPT4–19. Il est réutilisé par toutes les générations, ce qui limite coût et latence.
  - Sorties structurées (schéma JSON) validées par Zod ; en cas d'échec, une relance de correction automatique.
  - **Filtres métier déterministes après l'IA**, en plus des instructions : thèmes interdits, « argent public », prérequis terminés par « Auto-positionnement individuel initial. », mentions fixes, titre à l'impératif, plateau technique (hors fabrication additive) → signalé « via partenaire / site employeur ».
- **Veille** : outils serveur `web_search` + `web_fetch`. Chaque fait stocké doit porter une URL ; un fait sans URL est rejeté, et si aucune source n'est trouvée la note le dit.
- **Planification** : route `/api/cron/veille` protégée par secret, déclenchée par Vercel Cron ou `pg_cron` Supabase (selon l'hébergement retenu).
- **MCP** : SDK `@modelcontextprotocol/sdk`, transport Streamable HTTP sur `/api/mcp`, authentification par jeton personnel (table `api_tokens`, rôle hérité de l'utilisateur), puis OAuth si on veut l'ajouter comme connecteur claude.ai partagé.
- **RGPD** : aucune donnée apprenant ; journal `audit_log` de toutes les actions (qui, quand, quoi, objet).

---

## 2. Modèle de données (Postgres)

```
profils            id (=auth.users), nom, email, role ∈ {admin, concepteur, formateur, lecteur}, actif
thematiques        code (ENR, IA, PROJ…), libelle, famille (Énergies, Industrie, Numérique, Management), couleur
veille_notes       id, flux ∈ {sectorielle, reglementaire, pedagogique, metiers}, titre, resume, date_publication,
                   date_veille, tags_enjeux[], tags_secteurs[], tags_metiers[], tags_dispositifs[], statut, cree_par
veille_sources     id, note_id, url (obligatoire), titre, extrait_cite, date_consultation
idees              id, titre, catalogue ∈ {socle, niche}, enjeu, secteur, public_cible, dispositifs[], duree_indicative,
                   arguments jsonb [{texte, note_ids[]}], risques[], statut, origine ∈ {veille, libre, import, mcp},
                   score_total, alerte_plateau bool, cree_par
idee_notes         idee_id, note_id                          (liens sourcés)
scores             id, idee_id, critere, poids, note (0–poids), justification
score_criteres     code, libelle, poids                      (modifiable en réglages, somme = 100)
programmes         id, idee_id?, ref (ex. IA 430, unique), thematique_code, sous_thematique, titre, duree_jours,
                   duree_heures, modalite, dispositifs[], statut ∈ {brouillon, revue_formateur, valide_pedagogie, publie},
                   version_courante, cree_par, publie_par, publie_le
programme_sections id, programme_id, type ∈ {public_cible, objectif_general, objectifs_pedagogiques, prerequis,
                   methodes, programme, evaluation, les_plus, deroule, quiz_positionnement, quiz_acquis, pipeline_*},
                   contenu jsonb, ordre, verrou_par?
programme_formateurs programme_id, profil_id               (attribution)
versions           id, programme_id, numero, snapshot jsonb, auteur, motif, cree_le     (retour à une version)
commentaires       id, programme_id, section_id, ancre_texte, contenu, type ∈ {commentaire, suggestion},
                   suggestion jsonb?, resolu, auteur, parent_id
ia_propositions    id, section_id, action, consigne, avant, apres, statut ∈ {propose, accepte, modifie, refuse}, auteur
pipeline_etapes    id, programme_id, etape (PROMPT4…PROMPT19), entree jsonb, sortie jsonb, modele, statut
imports            id, fichier (storage), type ∈ {xlsx, csv, docx, pdf}, cible ∈ {veille, idees, programmes, deroules},
                   mapping jsonb, nb_lignes, statut, cree_par
import_lignes      id, import_id, donnees jsonb, objet_cree_type, objet_cree_id, statut
api_tokens         id, profil_id, hash, libelle, dernier_usage, revoque
audit_log          id, profil_id, action, objet_type, objet_id, details jsonb, cree_le
reglages           cle, valeur jsonb                          (poids, modèles, compteur de réf., etc.)
```

Rôles appliqués par **RLS** : un formateur ne voit et n'édite que les programmes qui lui sont attribués. Seuls admin et concepteur publient, éditent les réglages et lancent la veille. Le lecteur ne fait que lire.

---

## 3. Règles métier encodées (`lib/rules`)

- Thèmes exclus : bureautique, RH, coaching/supervision d'équipes, santé avancée, restauration, négociateur technico-commercial → l'idée est rejetée avec un motif visible.
- Pratique sur équipements → `alerte_plateau = true` et mention « via partenaire / site employeur », sauf fabrication additive.
- Catalogue `socle` / `niche` obligatoire ; dispositifs ∈ {Inter, Intra, POEI, Reconversion/VAE}, avec leurs règles (Intra = une entreprise ; POEI = client entreprise, construit d'après des offres d'emploi).
- Interdit dans tout texte généré : « argent public ».
- Fiche : titre à l'impératif, prérequis terminés par « Auto-positionnement individuel initial. », méthodes introduites par « Une pédagogie active et expérientielle combinant : », dernière ligne du programme « Évaluation individuelle finale des acquis », mentions fixes (référente handicap Aude Bosvieux, NDA 11941432494, « Cet enregistrement ne vaut pas agrément de l'État »).

Chaque règle a son test unitaire.

---

## 4. Gabarit de fiche (relevé dans le catalogue)

- **Bandeau haut** coloré selon la famille : Énergies `#3D276E`, Industrie `#174290`, Numérique `#6A2B62`, Management `#F4ABBF` (texte bleu). En haut : sous-thématique en capitales, filet blanc, **titre** ExtraBold sur 2–3 lignes.
- **Cartouches à droite** : DURÉE / MODALITÉ (fond rose `#F4ABBF`, ou blanc en Management) et RÉF. (framboise, ou bleu en Management).
- **Ligne 2** : picto public + PUBLIC CIBLE | picto cible + OBJECTIF GÉNÉRAL.
- **Colonne gauche (fond crème)** : OBJECTIFS PÉDAGOGIQUES (« À l'issue de la formation, le participant sera capable de : » + puces framboise), PRÉREQUIS, MÉTHODES ET MOYENS PÉDAGOGIQUES. En bas, encadré **LES +** à coin arrondi (framboise, ou bleu en Management).
- **Colonne droite** : PROGRAMME, séquences en capitales bleues, puces avec libellé gras facultatif (« **Cas pratique :** », « **Atelier collectif :** »), puis ÉVALUATION INDIVIDUELLE FINALE DES ACQUIS.
- **Pied** : « Nous contacter : 01 56 20 62 04 – executive-education@esme.fr », pastille du numéro de page. Les mentions NDA et handicap, absentes des fiches du catalogue, sont ajoutées en pied de fiche exportée.

Durées au format catalogue : « ½ journée », « 1 jour », « 2 jours consécutifs ». Réf. au format `CODE NNN` : centaine = niveau/famille, comme dans le catalogue (IA 100 stratégie, 300 prise en main, 400 métier).

---

## 5. Étapes de livraison (chacune : tests, démo locale, README à jour)

| # | Étape | Contenu | Critère « terminé » vérifié |
|---|---|---|---|
| 1 | **Socle** | Next.js, Tailwind + tokens charte + Kumbh Sans, Supabase (auth, profils, RLS), migrations, layout et navigation, journal d'audit, seed (thématiques, critères, 1 compte par rôle) | Tests RLS par rôle ; capture de l'interface |
| 2 | **Génération libre → fiche → PDF/Word** | Schéma Programme, prompt système mis en cache, filtres métier, rendu fiche, export PDF et DOCX | Fiche réellement générée pour « IA générative pour chefs de projet industriels », PDF comparé côte à côte avec IA 200 / PROJ 210 (captures jointes) |
| 3 | **Éditeur formateur** | Sections Tiptap, menu IA (7 actions + consigne libre), diff avant/après, versions et restauration, commentaires et suggestions, workflow de statuts | Tests e2e Playwright : un formateur édite, accepte une réécriture, un concepteur publie |
| 4 | **Import** | xlsx/csv (SheetJS, papaparse), docx (mammoth), pdf (pdf-parse) ; détection des colonnes, écran de mapping, aperçu, « Développer en programme » à l'unité ou en lot | Import du xlsx IA & Robotique : 50 lignes mappées sans retouche manuelle des colonnes connues |
| 5 | **Idéation** | Génération d'idées depuis des notes ou en saisie libre, score détaillé sur 6 critères, arguments liés aux notes, risques, poids éditables, export Excel avec ligne de moyennes | Tests de calcul du score ; règles d'exclusion testées |
| 6 | **Veille** | 4 flux, web search/fetch, URL obligatoire, tags, lancement manuel + cron hebdo | Une note par flux générée avec sources vérifiables ; test du rejet d'un fait sans URL |
| 7 | **Serveur MCP** | `list_programmes`, `get_programme`, `create_programme_from_table`, `add_idee`, `search_veille` ; jetons personnels | Test avec l'inspecteur MCP, puis branchement depuis Claude |
| 8 | **Pipeline PROMPT4–19** | Étapes visibles et modifiables (Mager/Biggs/Bloom → Dehaene + rétro-ingénierie), déroulé détaillé, quiz positionnement + acquis, export Queoval, export Dokelio/Carif-Oref | Pipeline complet sur l'exemple de référence ; chaque étape relançable |

Tests : Vitest (règles, schémas, score, mapping), Playwright (parcours et rendu fiche), tests d'intégration IA en option, derrière une variable d'environnement, pour ne pas consommer l'API à chaque `npm test`.

---

## 5 bis. Vue transversale : cartographie par domaine (toujours présente)

Page `/cartographie`, visible par tous les rôles : l'offre en 4 colonnes (Énergies & services, Industrie, Numérique, Management de la transformation), découpées par sous-thématique, avec trois natures d'éléments, filtrables :

- **au catalogue 2027** (pavé plein) ;
- **en conception** (pointillés, avec le statut) ;
- **idées** (contour lilas, avec socle/niche et note sur 100).

Une sous-thématique sans rien est signalée « zone vide : piste à explorer ». Chaque étape alimente cette vue : programmes générés (étape 2), lignes importées (étape 4), idées notées (étape 5). Un programme publié dont la référence est déjà au catalogue n'est pas compté deux fois.

## 6. Contraintes techniques de cette session à connaître

- Le réseau de cette session cloud **n'autorise pas `api.anthropic.com` ni `*.supabase.co`**. Pour vérifier une vraie génération (exigée à l'étape 2), il faut autoriser l'hôte Anthropic et fournir une clé (formulaire sécurisé, jamais dans le chat ni dans le code).
- En développement ici, j'utilise Postgres local (+ GoTrue / Supabase CLI via Docker si disponible). Le code reste identique pour Supabase cloud.
- Identifiants de modèles retenus : `claude-opus-5-5` (conception) et `claude-sonnet-5-5` (tâches courantes), configurables dans `.env` et dans les réglages.
