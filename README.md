# Quartier Général

Le QG est un bureau en pixel art isométrique où travaillent 29 agents IA simulés, répartis en deux ailes : « Vidéo · Adrien » et « Dev · Maxime ». L'accès est réservé à deux comptes (Maxime et Adrien), derrière une connexion Supabase ; les inscriptions sont désactivées et la page est `noindex`. Stack : Next.js 16, Supabase, canvas 2D.

## Prérequis

- Node 22 et npm
- Docker (pour le Supabase local)

## Installation locale

```bash
npm install
npx supabase start            # stack locale (API sur http://127.0.0.1:55421)
npx supabase status -o env    # affiche API_URL, ANON_KEY, SERVICE_ROLE_KEY
```

Crée `.env.local` (jamais commité) avec :

```
NEXT_PUBLIC_SUPABASE_URL=<API_URL>
NEXT_PUBLIC_SUPABASE_ANON_KEY=<ANON_KEY>
```

Crée ensuite les deux comptes locaux (choisis tes propres mots de passe) :

```bash
node scripts/create-account.mjs maxime@exemple.local '<mot-de-passe>' Maxime dev maxime
node scripts/create-account.mjs adrien@exemple.local '<mot-de-passe>' Adrien video adrien
```

Arguments : e-mail, mot de passe, prénom, aile (`dev` ou `video`), `agent_id` (`maxime` ou `adrien`). Le script lit l'URL et la clé `service_role` du Supabase local, ou de `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` si définies.

## Commandes

| Commande | Rôle |
| --- | --- |
| `npm run dev` | serveur de développement (http://localhost:3000) |
| `npm test` | tests unitaires (Vitest) |
| `npm run test:db` | tests des règles d'accès, sur le Supabase local |
| `npm run test:e2e` | tests de bout en bout (Playwright, Chromium) |
| `npm run logos` | télécharge les logos des logiciels dans `public/logos` |
| `npm run build` | build de production |

Les tests `test:db` et `test:e2e` créent des utilisateurs jetables `qg-test-*` dans le Supabase local et les suppriment ensuite. Si un compte local non-test occupe `maxime` ou `adrien`, ils s'arrêtent avec un message : supprime ce compte avant de les lancer. Première fois pour Playwright : `npx playwright install chromium`.

`canvas` est une dépendance optionnelle (utilisée seulement par quelques tests de rendu) : s'il ne s'installe pas, ces tests sont ignorés.

## Mise en ligne (Maxime)

Le build télécharge la police Silkscreen depuis Google Fonts : Vercel doit avoir accès à Internet pendant le build (c'est le cas par défaut).

1. **Projet Supabase** : sur https://supabase.com/dashboard, crée un projet (note le mot de passe de la base). Dans Project Settings → API, relève l'URL du projet et la clé `anon` (publique).
2. **Migration** :
   ```bash
   npx supabase link --project-ref <ref-du-projet>
   npx supabase db push
   ```
3. **Inscriptions désactivées** : Authentication → Sign In / Providers → désactive « Allow new users to sign up ».
4. **Mot de passe** : Authentication → Sign In / Providers → Email → « Minimum password length » à 12 au moins (Save).
5. **Les deux utilisateurs** : Authentication → Users → « Add user » → « Create new user », avec e-mail et mot de passe solide, case « Auto Confirm User » cochée, pour Maxime puis pour Adrien. Copie leurs `UID`.
6. **Lignes `accounts`** : SQL Editor, en remplaçant les deux identifiants :
   ```sql
   insert into public.accounts (user_id, first_name, wing, agent_id) values
     ('<UID-DE-MAXIME>', 'Maxime', 'dev',   'maxime'),
     ('<UID-D-ADRIEN>',  'Adrien', 'video', 'adrien');
   ```
7. **Projet Vercel** : sur https://vercel.com/new, importe le dépôt GitHub (framework Next.js détecté), ou en CLI : `npx vercel` depuis le dossier du projet.
8. **Variables d'environnement** (Project Settings → Environment Variables, pour Production et Preview) :
   - `NEXT_PUBLIC_SUPABASE_URL` : l'URL du projet Supabase ;
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` : la clé `anon`.
   Ne renseigne jamais la clé `service_role` sur Vercel.
9. **Déployer** : Deploy (ou `npx vercel --prod`). Si les variables ont été ajoutées après un premier déploiement, redéploie.

### Vérification manuelle sur l'URL Vercel

- [ ] `/` sans session renvoie vers `/login` ; une inscription n'est pas possible.
- [ ] Connexion du compte de Maxime, puis de celui d'Adrien (chacun dans son navigateur ou après déconnexion).
- [ ] Le rendu s'affiche : bureau, agents qui bougent, barre « Quartier Général », aucun « Toi » à l'écran.
- [ ] Le plein écran fonctionne (bouton et touche Échap pour quitter).
- [ ] Le bureau tient dans la fenêtre (hors plein écran) : le fil de bulles, le sélecteur d'ambiance et le bouton « Plein écran » sont visibles sans défiler.
- [ ] Avec les deux comptes ouverts côte à côte (deux navigateurs) : renommer un agent de son aile ; le nouveau nom apparaît sur l'autre compte **sans recharger** (temps réel).
- [ ] Modifier son avatar et l'enregistrer ; le nouvel avatar apparaît sur l'autre compte **sans recharger**.
- [ ] Ouvrir un logiciel : la fenêtre affiche « Branché » ou « Pas branché » (état rapporté par le runner) et, pour un connecteur du catalogue sans secret, le nom du secret à créer.
- [ ] Laisser un onglet en arrière-plan quelques minutes, faire un changement depuis l'autre compte, revenir : l'onglet se met à jour tout seul.

## Missions réelles

« Demander une fonctionnalité » lance un vrai travail : l'agent de Maxime trie la demande, puis Léa, Noah ou Jules la développent avec Claude Code dans GitHub Actions et ouvrent une PR sur le dépôt du projet. Le moteur vit dans `runner/`, poussé tel quel dans le dépôt privé `Blamax23/qg-runner`. Le pas-à-pas détaillé est dans [`runner/README.md`](runner/README.md) ; en résumé :

1. **Supabase hébergé** : second compte et projet, `npx supabase link --project-ref <ref>` puis `npx supabase db push`, vérifie `pg_cron` (Database → Extensions), puis crée les deux comptes avec `scripts/create-account.mjs` en exportant `SUPABASE_URL` et `SUPABASE_SERVICE_ROLE_KEY` du projet hébergé dans ton terminal seulement.
2. **Dépôt `qg-runner`** : crée-le en privé (branche `main`), copie le contenu de `runner/` à sa racine et pousse.
3. **Application GitHub « QG »** : permissions Contents (écriture), Pull requests (écriture), Deployments (lecture), sans « Workflows » ni webhook ; installe-la sur `qg-runner` et `ARWebsite`. Note l'App ID et génère une clé privée.
4. **Jeton Claude** : `claude setup-token`.
5. **Secrets GitHub de `qg-runner`** : `CLAUDE_CODE_OAUTH_TOKEN`, `QG_APP_ID`, `QG_APP_PRIVATE_KEY`, `SUPABASE_URL`, `SUPABASE_ANON_KEY` (facultatif : `ANTHROPIC_API_KEY` pour passer à une clé API). Jamais de `service_role`.
6. **Variables Vercel** : `QG_GITHUB_DISPATCH_TOKEN` (jeton *fine-grained* limité à `qg-runner`, permission Actions en écriture) et `QG_RUNNER_REPO` = `Blamax23/qg-runner`, puis redéploie.
7. **Protège `main` sur `ARWebsite`** (ruleset sur la branche par défaut : PR obligatoire, pas de force push, pas de suppression). Le workflow ne pousse jamais sur la branche par défaut, mais la règle reste une sécurité de plus.

**Relier un dépôt au Site du studio** : crée le dépôt, installe l'application « QG » dessus, puis dans le Studio Supabase (SQL Editor) :

```sql
update public.projects set repo = 'Blamax23/<nom-du-depot>', default_branch = 'main' where id = 'site-studio';
```

### Vérification manuelle des missions

- [ ] Petite demande sur Adrille Rallye → runs `triage` puis `dev` dans `qg-runner`, PR « Léa (QG) : … » vers `main` avec le compte rendu, mission « terminée ».
- [ ] Grosse demande → question à Maxime (classement, raison, cahier) ; « Go » → PR.
- [ ] Grosse demande refusée → mission « refusée », aucun run `dev`.
- [ ] Run `dev` annulé dans Actions → mission « échouée » avec compte rendu ; « Relancer » → nouveau run.
- [ ] Demande sur Site du studio → « Go » grisé tant qu'aucun dépôt n'est relié.
