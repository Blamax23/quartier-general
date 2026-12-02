# qg-runner

Moteur des missions réelles du QG. Ce dossier est poussé tel quel dans le dépôt privé `Blamax23/qg-runner` : son contenu devient la racine de ce dépôt.

- `.github/workflows/mission.yml` : le workflow, déclenché par le QG (`workflow_dispatch`, entrées `mission_id`, `token`, `mode`).
  - `triage` (10 min au plus) : l'agent de Maxime lit la demande et le dépôt en lecture seule, puis rend `{size, lead, reason, cahier}`.
  - `prepare` (10 min au plus) : lit la mission, crée un jeton **en lecture seule** de l'application « QG » limité au dépôt du projet, récupère le projet, retire ses réglages Claude (`.claude/`, `.mcp.json` ; `CLAUDE.md` reste) et tout identifiant de `.git`, puis transmet le projet en archive au job suivant.
  - `dev` (45 min au plus) : le lead (Léa, Noah ou Jules) travaille sur une branche `<lead>/<slug>-<id>` à partir de cette archive, **sans aucun jeton du projet ni clé de l'application**, et lance les vérifications du dépôt (test, lint, build ; 600 s en tout).
  - `publish` (10 min au plus, sur une machine neuve) : contrôle le correctif (20 Mo au plus, rien sous `.github/`, pas de fichier binaire ; sinon la mission échoue avec le motif dans le compte rendu), puis seulement crée un jeton d'écriture, applique le correctif, commit « Prénom (QG) : … », pousse **uniquement** la branche de la mission, ouvre la PR vers la branche par défaut, attend au plus 3 min un lien d'aperçu, écrit le compte rendu et relance la file.

Pourquoi trois jobs : dans le job `dev`, Claude exécute du code (`npm`, `npx`, scripts du dépôt) influencé par un texte qu'on ne contrôle pas. Si la clé privée de l'application « QG » y était présente, ce code pourrait s'en servir pour créer des jetons **en écriture** sur tous les dépôts où l'application est installée, `qg-runner` compris. Le job `dev` ne référence donc aucun secret `QG_APP_*` : seuls `prepare` (avant Claude) et `publish` (après, sur une autre machine, sans exécuter de code du dépôt) les utilisent. De même, les réglages `.claude/` d'un projet pourraient ajouter des hooks ou élargir les permissions de Claude : ils sont retirés avant qu'il démarre.
- `.github/actions/claude/action.yml` : le seul endroit qui appelle Claude Code. C'est là qu'on bascule du jeton d'abonnement à une clé API.
- `agents/` : les consignes de l'agent de Maxime (`maxime.md`) et des leads (`lea.md`, `noah.md`, `jules.md`).
- `scripts/qg.mjs` : les appels à Supabase (brief, événements, tri, fin, file).

Le texte d'une demande n'est jamais placé dans une commande ni dans le YAML : Claude le lit dans `brief.json`, comme une donnée.

### Risques acceptés

- Dans le job `dev`, le code lancé par Claude (scripts du dépôt, `npx`) peut lire le jeton de la mission. Ce jeton ne donne accès qu'à la ligne de cette mission (journal, fin) : au pire, la mission est mal terminée.
- Ce même code peut extraire le jeton OAuth de Claude : le nettoyage de l'environnement est fait au mieux, sans garantie. Si cela devient un souci, passe à une clé API avec un plafond de dépense (voir « Passer à une clé API ») : une fuite coûte alors au plus ce plafond.

### File d'attente

Si le balayage ou un déclenchement échoue, une mission acceptée peut rester en file. Elle repart dès qu'une personne ouvre le QG : le chargement de la page relance la file (`mission_kick`).

## Mise en route (Maxime)

Fais ces étapes dans l'ordre. Aucune valeur secrète ne doit être écrite dans un fichier du dépôt : elles vont uniquement dans les réglages de Supabase, GitHub et Vercel.

### 1. Supabase hébergé

1. Si ce n'est pas déjà fait, crée le second compte Supabase et le projet hébergé (voir « Mise en ligne » dans le README du QG). Relève l'URL du projet et la clé `anon` (Project Settings → API).
2. Envoie les migrations (dont `0002_missions.sql`) depuis le dossier du QG :
   ```bash
   npx supabase link --project-ref <ref-du-projet>
   npx supabase db push
   ```
3. Vérifie que l'extension `pg_cron` est active (Database → Extensions) et que la tâche de balayage existe (Integrations → Cron) : elle passe en échec les missions bloquées.
4. Crée les deux comptes sur le projet hébergé avec le script existant, en le pointant vers ce projet (la clé `service_role` et les mots de passe restent dans ton terminal, jamais dans un fichier ni dans l'historique du shell : `read -rs` les lit sans les afficher) :
   ```bash
   export SUPABASE_URL='https://<ref-du-projet>.supabase.co'
   read -rs SUPABASE_SERVICE_ROLE_KEY && export SUPABASE_SERVICE_ROLE_KEY   # colle la clé, puis Entrée
   read -rs QG_PASSWORD   # tape le mot de passe de Maxime, puis Entrée
   node scripts/create-account.mjs <email-de-maxime> "$QG_PASSWORD" Maxime dev maxime
   read -rs QG_PASSWORD   # tape le mot de passe d'Adrien, puis Entrée
   node scripts/create-account.mjs <email-d-adrien> "$QG_PASSWORD" Adrien video adrien
   unset SUPABASE_SERVICE_ROLE_KEY QG_PASSWORD
   ```

### 2. Dépôt `qg-runner`

1. Sur GitHub, crée le dépôt **privé** `Blamax23/qg-runner`, vide, branche par défaut `main` (le QG déclenche le workflow sur `main`).
2. Copie le contenu de `runner/` à sa racine :
   ```bash
   git clone git@github.com:Blamax23/qg-runner.git ../qg-runner
   cp -R runner/. ../qg-runner/
   cd ../qg-runner
   git add -A
   git commit -m "Moteur des missions du QG"
   git push origin main
   ```
3. Settings → Actions → General : laisse Actions activé ; « Workflow permissions » peut rester en lecture seule (le workflow déclare lui-même ses droits).

### 3. Application GitHub « QG »

1. Settings (de ton compte) → Developer settings → GitHub Apps → New GitHub App :
   - nom : `QG` (ou un nom libre s'il est pris) ; Homepage URL : l'URL du QG ;
   - Webhook : décoche « Active » ;
   - Repository permissions : **Contents : Read and write**, **Pull requests : Read and write**, **Deployments : Read-only** (pour le lien d'aperçu), Metadata : Read-only (imposé). Ne donne **pas** la permission « Workflows » : le QG ne pourra jamais modifier les workflows d'un projet ;
   - « Only on this account ».
2. Après la création : note l'**App ID**, puis « Generate a private key » (un fichier `.pem` est téléchargé ; garde-le hors de tout dépôt).
3. Install App → ton compte → « Only select repositories » : `qg-runner` et `ARWebsite`.

### 4. Jeton Claude

Dans un terminal où Claude Code est connecté à ton abonnement :

```bash
claude setup-token
```

Copie le jeton affiché : il ne servira qu'au secret ci-dessous.

### 5. Secrets GitHub de `qg-runner`

Settings → Secrets and variables → Actions → New repository secret (ou `gh secret set <NOM> --repo Blamax23/qg-runner`, qui demande la valeur) :

| Secret | Valeur |
| --- | --- |
| `CLAUDE_CODE_OAUTH_TOKEN` | le jeton de `claude setup-token` |
| `QG_APP_ID` | l'App ID de l'application « QG » |
| `QG_APP_PRIVATE_KEY` | le contenu complet du fichier `.pem` |
| `SUPABASE_URL` | l'URL du projet Supabase hébergé |
| `SUPABASE_ANON_KEY` | la clé `anon` (publique) du projet |

Jamais de clé `service_role` dans GitHub. Facultatif : `ANTHROPIC_API_KEY` (voir « Passer à une clé API »).

### 6. Variables Vercel du QG

Project Settings → Environment Variables (Production et Preview), puis redéploie :

| Variable | Valeur |
| --- | --- |
| `QG_GITHUB_DISPATCH_TOKEN` | un jeton GitHub *fine-grained* : Repository access « Only select repositories » → `qg-runner`, permission **Actions : Read and write**, rien d'autre |
| `QG_RUNNER_REPO` | `Blamax23/qg-runner` |

### 7. Protéger `main` sur `ARWebsite` (recommandé)

Le workflow ne pousse que sur la branche de la mission, mais protège quand même `main` : `ARWebsite` → Settings → Rules → Rulesets → New branch ruleset, cible « Default branch », coche « Restrict deletions », « Block force pushes » et « Require a pull request before merging ». N'ajoute pas l'application « QG » à la liste de contournement.

À savoir : les PR du QG viennent d'une branche du même dépôt. Les workflows CI d'`ARWebsite` et les aperçus Vercel exécutent donc leur code avec les secrets de prévisualisation : n'y mets pas de secret de production, et relis la PR avant de fusionner.

## Relier un dépôt à un projet

Un projet sans dépôt (ex. Site du studio) ne peut pas recevoir de mission dev : « Go » reste grisé. Pour le relier :

1. Crée le dépôt sur GitHub, puis installe l'application « QG » dessus (GitHub Apps → QG → Configure → ajoute le dépôt).
2. Dans le Studio Supabase du projet hébergé → SQL Editor :
   ```sql
   update public.projects
   set repo = 'Blamax23/<nom-du-depot>', default_branch = 'main'
   where id = 'site-studio';
   ```
3. Les missions en attente sur ce projet peuvent alors recevoir « Go ».

## Brancher un connecteur

Un connecteur donne à un agent réel (`maxime`, `lea`, `noah`, `jules`) l'accès à un vrai logiciel par un serveur MCP. Le catalogue est `connectors.json` ; il est vide au départ.

1. Ajoute une entrée dans `connectors.json` :
   ```json
   {
     "tool": "vercel",
     "secret": "QG_TOOL_VERCEL",
     "access": "lecture",
     "agents": ["lea"],
     "server": { "type": "http", "url": "https://…", "headers": { "Authorization": "Bearer ${SECRET}" } }
   }
   ```
   - `tool` : l'identifiant du logiciel dans le QG (`src/data/tools.ts`) ;
   - `secret` : `QG_TOOL_<NOM>` ; `${SECRET}` est remplacé par sa valeur dans `url`, `headers`, `args` ou `env` ;
   - `access` : `lecture` ou `ecriture`. **Un connecteur en écriture n'entre jamais dans le job `dev`** (Claude y exécute du code influencé par la demande) : il ne sert qu'au tri ;
   - `server` : `{"type": "http", "url", "headers"}` ou `{"type": "stdio", "command", "args", "env"}` (commande simple, sans chemin, ex. `npx` avec une version épinglée).
   Préfère toujours un jeton **en lecture seule et limité**.
2. Déclare le secret dans `.github/workflows/mission.yml`, dans l'`env:` de l'étape « Connecteurs de l'agent de Maxime » (si `maxime` est dans `agents`) et/ou « Connecteurs du lead » (si un lead est dans `agents` et que l'accès est `lecture`) :
   ```yaml
   QG_TOOL_VERCEL: ${{ secrets.QG_TOOL_VERCEL }}
   ```
   Les tests (`tests/runner/files.test.ts`) vérifient que le workflow et le catalogue concordent.
3. Crée le secret dans `qg-runner` (Settings → Secrets and variables → Actions, ou `gh secret set QG_TOOL_VERCEL --repo Blamax23/qg-runner`).
4. Pousse le runner. À la prochaine mission de l'agent, le QG affiche le logiciel « Branché » (la fenêtre de l'outil et la fiche de l'agent).

Le fichier de config MCP contient les secrets : il est écrit hors du dépôt (`$RUNNER_TEMP/qg-mcp.json`, mode 600), passé à Claude avec `--strict-mcp-config`, puis effacé juste après Claude.

## Passer à une clé API

Si le jeton d'abonnement coince (conditions ou quota), crée une clé API Anthropic avec un plafond de dépense, enregistre-la dans le secret `ANTHROPIC_API_KEY` de `qg-runner` : l'action composite l'utilise en priorité, sans autre changement. Tu peux ensuite supprimer `CLAUDE_CODE_OAUTH_TOKEN`.

## Vérification de bout en bout (manuelle)

- [ ] **Petite demande** : depuis le QG, « Demander une fonctionnalité » sur Adrille Rallye (ex. corriger un texte). Dans `qg-runner` → Actions, un run `triage` puis un run `dev` apparaissent. Le Journal montre « lit la demande », « lit le code », « ouvre la PR #… ». Sur `ARWebsite`, une PR « Léa (QG) : … » part d'une branche `lea/…` vers `main`, avec le compte rendu dans son texte. La mission passe « terminée » avec le compte rendu (et le lien d'aperçu s'il existe).
- [ ] **Grosse demande** (ex. « ajouter une connexion des membres ») : la mission attend Maxime avec le classement, la raison et le cahier. « Go » → le run `dev` démarre et ouvre une PR.
- [ ] **Refus** : une autre grosse demande, « Refuser » → mission « refusée », aucun run `dev`.
- [ ] **Échec simulé** : pendant un run `dev`, annule-le dans Actions (« Cancel workflow run »). La mission passe « échouée » avec un compte rendu. « Relancer » la remet en file et un nouveau run `dev` repart sur la même branche.
- [ ] **Deux missions sur le même dépôt** : envoie deux petites demandes sur Adrille Rallye coup sur coup. La seconde attend « acceptée » ; à la fin de la première, le run `dev` de la seconde démarre seul, déclenché par `next` (acteur `github-actions[bot]`). Cela vérifie `allowed_bots` de l'action Claude.
- [ ] **Projet sans dépôt** : une demande sur Site du studio est classée grosse ; « Go » est grisé avec « Relie d'abord un dépôt à ce projet ».
- [ ] Aucun push sur `main` d'`ARWebsite` dans l'historique, aucun secret visible dans les journaux des runs.
