# Mettre ESME Forge en ligne (Vercel + Supabase cloud)

Tout se fait dans le navigateur, sans terminal. Compter une heure environ.
Ordre : **Supabase** (la base), puis **Vercel** (le site), puis les **réglages croisés**, puis la **vérification**.

> Les clés (Supabase, Anthropic) ne se collent que dans les écrans de Supabase et de Vercel indiqués ci-dessous.
> Jamais dans un e-mail, un chat ou un fichier du dépôt.

---

## 1. Supabase : créer la base

1. Sur [supabase.com](https://supabase.com), créer une organisation (ESME Executive Education), puis **New project** :
   - nom : `esme-forge` ;
   - **région : Europe, Paris (`eu-west-3`)** pour garder les données en France (RGPD) ;
   - mot de passe de la base : en générer un et le ranger dans le gestionnaire de mots de passe de l'équipe.
2. Une fois le projet prêt : **SQL Editor → New query**. Ouvrir le fichier
   [`supabase/deploiement/schema-complet.sql`](../supabase/deploiement/schema-complet.sql) du dépôt, tout copier, coller, **Run**.
   Le message attendu est « Success. No rows returned ». Le fichier crée tout le schéma (étapes 1 à 8) en une seule fois ; s'il échoue, rien n'est créé.
3. **Authentication → Sign In / Providers** :
   - **Allow new users to sign up : désactivé** (indispensable : sinon n'importe qui pourrait créer un compte et lire le portefeuille) ;
   - Email : activé ; « Confirm email » peut rester activé.
4. **Aucun serveur d'envoi d'e-mails n'est nécessaire** : la connexion se fait par adresse et mot de passe, les comptes sont créés par l'admin
   avec un mot de passe provisoire (voir 3.2 et 3.3). Les points 4 bis et 5 ne servent que si un SMTP est disponible un jour.
   - 4 bis. *(Facultatif)* **Authentication → Emails → SMTP Settings** : serveur d'envoi d'ESME (ou Brevo, Mailjet, SendGrid),
     puis ajouter `CONNEXION_PAR_LIEN=1` dans Vercel pour proposer aussi le lien de connexion par e-mail.
     Sans SMTP, Supabase n'envoie qu'une poignée d'e-mails par heure, seulement aux membres de l'organisation Supabase, et ne laisse pas modifier les modèles.
5. *(Facultatif, avec SMTP)* **Authentication → Emails → Templates** (textes en français, liens qui fonctionnent même ouverts sur un autre appareil) :
   - **Magic Link** : objet `Votre lien de connexion à ESME Forge`, corps = contenu de [`supabase/templates/lien-magique.html`](../supabase/templates/lien-magique.html) ;
   - **Invite user** : objet `Votre accès à ESME Forge`, corps = contenu de [`supabase/templates/invitation.html`](../supabase/templates/invitation.html).
6. Noter, dans **Project Settings → API Keys** (onglet des clés « legacy » `anon` / `service_role`, ou les nouvelles clés publishable / secret) :
   - l'**URL du projet** (`https://xxxx.supabase.co`, dans Project Settings → Data API) ;
   - la clé **anon** (ou publishable) : publique ;
   - la clé **service_role** (ou secret) : **secrète**, elle contourne toutes les règles d'accès.

## 2. Vercel : publier le site

1. Sur [vercel.com](https://vercel.com), créer l'équipe ESME. Usage professionnel : les conditions de Vercel demandent le plan **Pro**.
   Il autorise aussi les fonctions longues (génération de fiche, pipeline, veille : jusqu'à 300 secondes).
2. **Add New → Project → Import Git Repository** : `ESMEExed/conception-p-dagogique`.
   Vercel déploie en production la branche par défaut du dépôt (aujourd'hui `claude/fervent-tesla-eh07al`). Framework : Next.js, détecté seul ; ne rien changer aux commandes.
3. Avant **Deploy**, ouvrir **Environment Variables** et ajouter (environnement **Production**) :

   | Variable | Valeur | Secrète |
   |---|---|---|
   | `NEXT_PUBLIC_SUPABASE_URL` | URL du projet Supabase | non |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | clé anon (ou publishable) | non |
   | `SUPABASE_SERVICE_ROLE_KEY` | clé service_role (ou secret) | **oui** (cocher *Sensitive*) |
   | `NEXT_PUBLIC_SITE_URL` | adresse publique du site, sans `/` final : `https://<projet>.vercel.app` ou le domaine ESME | non |
   | `ANTHROPIC_API_KEY` | clé de la console Anthropic (organisation ESME) | **oui** |
   | `CRON_SECRET` | 32 caractères aléatoires (générateur de mots de passe) | **oui** |

   Rien d'autre : l'export PDF utilise automatiquement un Chromium adapté à Vercel.
4. **Deploy**. Au premier déploiement, l'adresse finale s'affiche : si elle diffère de `NEXT_PUBLIC_SITE_URL`, corriger la variable puis **Redeploy**
   (les variables `NEXT_PUBLIC_…` sont figées au moment de la construction du site).
5. Domaine ESME (facultatif, par exemple `forge.esme-executive.fr`) : **Settings → Domains**, puis mettre à jour `NEXT_PUBLIC_SITE_URL` et redéployer.

## 3. Réglages croisés

1. Supabase → **Authentication → URL Configuration** :
   - **Site URL** : l'adresse publique (même valeur que `NEXT_PUBLIC_SITE_URL`) ;
   - **Redirect URLs** : ajouter `https://<adresse publique>/auth/callback` (utile seulement pour le lien e-mail, mais sans inconvénient).
2. Premier compte admin (aucun e-mail envoyé) :
   - Supabase → **Authentication → Users → Add user → Create new user** : votre adresse e-mail, un mot de passe de 12 caractères au moins,
     case **Auto Confirm User** cochée ;
   - puis **SQL Editor → New query** (remplacer l'adresse) :
     ```sql
     update auth.users set raw_app_meta_data = raw_app_meta_data || '{"role": "admin"}'
     where email = 'prenom.nom@esme.fr';
     ```
   - se connecter sur la page de connexion du site avec cette adresse et ce mot de passe.
3. Les autres comptes se créent ensuite dans l'application (**Utilisateurs → Créer un compte**), avec leur rôle.
   Un mot de passe provisoire s'affiche une seule fois : le transmettre de vive voix ou par message interne.
   La personne choisit son propre mot de passe à sa première connexion. Mot de passe oublié : **Nouveau mot de passe** sur sa ligne.

## 4. Vérifier

1. Se connecter en admin, ouvrir **Réglages → État du déploiement** : tout doit être « OK ». Chaque ligne en rouge ou en rose dit quoi corriger.
2. Charger le catalogue : **Import** → `ESME-EE Catalogue 2027.pdf`, puis le classeur Excel, puis les fiches « Fiche Prog ».
3. Ouvrir une fiche : export **PDF** et **Word**.
4. **Nouveau programme** : générer une fiche avec l'IA (une à trois minutes) ; c'est le test de validation de l'étape 2.
5. **Pipeline de conception** sur une fiche : lancer PROMPT4.
6. Vercel → **Settings → Cron Jobs** : la veille hebdomadaire apparaît (lundi 5 h UTC). Bouton **Run** pour la tester tout de suite.
7. **Accès Claude (MCP)** : créer un jeton ; la commande affichée doit contenir l'adresse publique.

## Ensuite

- Chaque nouvelle version poussée sur la branche de production est déployée automatiquement par Vercel.
- Si une version ajoute une migration (`supabase/migrations/`), l'exécuter dans le SQL Editor **avant** que la version soit en ligne,
  ou utiliser `npx supabase link` puis `npx supabase db push` depuis un poste (le schéma complet a déjà marqué les migrations existantes comme appliquées).
- Sauvegardes : le plan Pro de Supabase fait une sauvegarde quotidienne. Le plan gratuit met en pause un projet inactif une semaine.
