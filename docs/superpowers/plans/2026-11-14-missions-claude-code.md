# Missions réelles (Claude Code derrière le QG) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Adrien (ou Maxime) crée une demande dans le QG ; l'agent de Maxime la trie dans GitHub Actions, lance Claude Code sur le bon dépôt si elle est petite (sinon demande à Maxime), ouvre une PR et rend un compte rendu visible dans le QG.

**Architecture:** Supabase porte l'état (tables `projects`, `missions`, `mission_secrets`, `mission_events`) et toute la logique de transition dans des fonctions `security definer` : les comptes connectés passent par des RPC, le runner GitHub par des RPC protégées par un jeton de mission haché. Le QG (actions serveur Next) déclenche le workflow du dépôt `qg-runner` via l'API GitHub ; le runner est écrit dans ce dépôt sous `runner/` et sera poussé tel quel dans `Blamax23/qg-runner`. Le client QG lit les missions en temps réel et joue les trajets dans l'open space via la simulation.

**Tech Stack:** Next.js 16.3.6 (actions serveur), Supabase (Postgres, RLS, pgcrypto, pg_cron, realtime), React 19, Vitest/RTL, GitHub Actions + `anthropics/claude-code-action@v1`, Node 22 sans dépendance pour les scripts du runner.

**Spec:** `docs/superpowers/specs/2026-11-14-missions-claude-code-design.md` (complète `2026-11-11-quartier-general-design.md`, règle §4.5).

## Global Constraints

- Interface entièrement en français ; jamais « Toi ». Les noms affichés passent toujours par `store.getName(id)` (agents renommés).
- Aucune clé `service_role` dans Vercel, dans GitHub ni dans le dépôt ; aucun secret commité. Le runner n'utilise que la clé publique (anon) + le jeton de mission.
- Aucun agent ne pousse sur la branche par défaut, ne fusionne ni ne déploie : branche `<lead>/<slug>` + PR uniquement.
- Tailles : `correction` | `petite` | `grosse`. Leads : `lea` | `noah` | `jules`. « Dans le doute : grosse ». Tri raté ou projet sans dépôt → `en_attente_maxime`.
- États : `demandee`, `en_attente_maxime`, `acceptee`, `refusee`, `en_cours`, `terminee`, `echouee`.
- Seul le compte dont `accounts.agent_id = 'maxime'` décide (Go / Refuser) et relance.
- Une mission `en_cours` par dépôt ; file : urgentes d'abord, puis plus anciennes. L'urgence ne change jamais le tri.
- Délais : job tri 10 min, job dev 45 min ; balayage `pg_cron` toutes les 15 min, `en_cours` sans activité depuis 60 min → `echouee` (« délai dépassé »), `demandee` sans activité depuis 30 min → `en_attente_maxime` (« tri impossible »).
- Projets initiaux : `adrille-rallye` « Adrille Rallye » → `Blamax23/ARWebsite`, branche `main` ; `site-studio` « Site du studio » → aucun dépôt.
- Pas de nouvelle dépendance npm. Lire le guide Next dans `node_modules/next/dist/docs/` avant d'écrire du code Next (AGENTS.md).
- Les tests `test:db` ne tournent que contre le Supabase local (garde existante dans `tests/support/testUsers.ts`).

## Review Focus

1. Double clic sur « Go » (ou Go depuis deux onglets) : une seule transition, un seul déclenchement ; le second reçoit une erreur lisible. → test en Task 1 (`decide twice`) et Task 3.
2. Jeton de mission ancien après rotation (relance, prise en file) : refusé par toutes les RPC runner. → test en Task 1 (`rotated token rejected`).
3. Claude rend un tri qui n'est pas du JSON valide, ou une taille/lead inconnus : la mission va en `en_attente_maxime` avec « tri impossible », jamais en dev. → test en Task 7 (`parseTriage`).
4. Mission terminée pendant que le QG était fermé : la liste est juste au chargement, aucun trajet n'est rejoué. → test en Task 5 (`no replay on load`).
5. Agent renommé : les lignes de Journal des missions affichent le nom courant. → test en Task 5 (`renamed agent`).

---

### Task 1: Schéma et RPC des missions

**Files:**
- Create: `supabase/migrations/0002_missions.sql`
- Test: `tests/db/missions.test.ts`

**Interfaces:**
- Produces (tables) :
  - `projects(id text pk, name text not null, repo text null, default_branch text not null default 'main')` + les deux lignes initiales ; lecture `authenticated`, aucune écriture hors `service_role`.
  - `missions(id uuid pk default gen_random_uuid(), created_at, created_by uuid → auth.users, author_agent text, project_id text → projects, what text check 3..2000 caractères, urgent bool, state text check (les 7 états), size, lead, triage_reason, cahier, decided_by, decided_at, started_at, finished_at, pr_number int, pr_url, preview_url, report jsonb, report_short text check ≤ 280, last_activity_at timestamptz)` ; `select` pour `authenticated`, aucune écriture directe.
  - `mission_secrets(mission_id pk → missions, token_hash bytea)` : aucun droit pour `anon`/`authenticated`.
  - `mission_events(id bigserial pk, mission_id → missions, at timestamptz default now(), agent_id text, text text check 1..200)` ; `select` pour `authenticated`.
  - Realtime sur `missions` et `mission_events`.
- Produces (RPC, toutes `security definer set search_path = public, extensions, pg_temp`) :
  - `authenticated` :
    - `mission_create(p_project text, p_what text, p_urgent boolean) returns table(id uuid, token text)` — état `demandee`, `author_agent` = agent du compte.
    - `mission_decide(p_id uuid, p_go boolean) returns table(id uuid, token text)` — Maxime seul ; exige `en_attente_maxime` ; Go sans dépôt → erreur « Relie d'abord un dépôt à ce projet. » ; Refuser → `refusee`, `report_short` = « Refusée par Maxime. » ; Go → `acceptee` puis renvoie le résultat de `_mission_claim(repo)` (0 ou 1 ligne).
    - `mission_retry(p_id uuid) returns table(id uuid, token text)` — Maxime seul ; exige `echouee` ; → `acceptee` puis `_mission_claim`.
    - `mission_kick() returns table(id uuid, token text)` — `_mission_claim` pour chaque dépôt.
    - `mission_dispatch_failed(p_id uuid) returns void` — auteur ou Maxime ; `demandee`|`en_cours` → `echouee`, `report_short` = « Déclenchement impossible. »
  - `anon` (jeton vérifié par `_mission_check(p_id, p_token)`, sha256 via pgcrypto, erreur `42501` sinon) :
    - `mission_brief(p_id uuid, p_token text) returns jsonb` — `{what, urgent, state, author_agent, project:{id,name,repo,default_branch}, size, lead, cahier}`.
    - `mission_event(p_id uuid, p_token text, p_agent text, p_text text) returns void`.
    - `mission_triage(p_id uuid, p_token text, p_size text, p_lead text, p_reason text, p_cahier text) returns table(id uuid, token text)` — exige `demandee` ; `grosse` ou dépôt nul → `en_attente_maxime` ; sinon `acceptee` puis `_mission_claim`.
    - `mission_finish(p_id uuid, p_token text, p_ok boolean, p_report jsonb, p_short text, p_pr_number int, p_pr_url text, p_preview_url text) returns table(id uuid, token text)` — exige `en_cours` ; → `terminee`|`echouee`, `finished_at` ; puis `_mission_claim(repo)`.
  - Internes (non exposées) : `_mission_check`, `_mission_claim(p_repo text) returns table(id uuid, token text)` — si aucune `en_cours` sur ce dépôt, prend la `acceptee` la plus urgente puis la plus ancienne (`for update skip locked`), la passe `en_cours`, `started_at = now()`, **régénère** son jeton (32 octets aléatoires, hex) et le renvoie en clair ; `mission_sweep() returns void` ; job `pg_cron` `qg-missions-sweep` `*/15 * * * *`.
  - Toute transition et tout événement mettent à jour `last_activity_at`. Transition invalide → `raise exception` avec un message français, `errcode 'P0001'`.

- [ ] **Step 1: Write the failing tests** (`tests/db/missions.test.ts`, mêmes utilisateurs jetables que `rls.test.ts`, missions créées nettoyées en `afterAll` via `adminClient`)

```ts
it('create returns id and token, state demandee, author is the caller agent')
it('rejects what shorter than 3 or longer than 2000 characters')
it('anon cannot select mission_secrets nor insert/update missions directly')
it('runner RPC with wrong token fails with 42501')
it('triage petite on a repo project → acceptee then claimed: returns a new token, state en_cours')
it('triage grosse → en_attente_maxime, returns no row')
it('triage petite on site-studio (no repo) → en_attente_maxime')
it('decide: adrien gets 42501; maxime Go on site-studio fails with « Relie d’abord un dépôt à ce projet. »')
it('decide twice: second call fails, only one row returned overall')       // Review Focus 1
it('rotated token rejected: the pre-claim token no longer works after claim') // Review Focus 2
it('queue: one en_cours per repo; finish returns the next mission, urgent before older')
it('refuse → refusee with report_short « Refusée par Maxime. »')
it('retry only from echouee, maxime only')
it('sweep: en_cours idle > 60 min → echouee « délai dépassé »; demandee idle > 30 min → en_attente_maxime « tri impossible »') // via admin update of last_activity_at
it('cron job qg-missions-sweep exists with schedule */15 * * * *')
```

- [ ] **Step 2: Run to verify they fail**

Run: `npx supabase db reset && npm run test:db -- tests/db/missions.test.ts`
Expected: FAIL (fonctions/tables inexistantes).

- [ ] **Step 3: Write `supabase/migrations/0002_missions.sql`** with the tables, grants, RLS, functions, realtime and cron above (`create extension if not exists pgcrypto with schema extensions; create extension if not exists pg_cron;`). `revoke execute on function … from public` puis `grant execute` aux seuls rôles listés.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx supabase db reset && npm run test:db`
Expected: PASS (missions + rls existants).

- [ ] **Step 5: Commit**

```bash
git add supabase/migrations/0002_missions.sql tests/db/missions.test.ts
git commit -m "feat(db): missions, file par dépôt, RPC à jeton et balayage"
```

### Task 2: Types partagés et déclenchement GitHub

**Files:**
- Create: `src/data/missions.ts`, `src/lib/github/dispatch.ts`
- Modify: `.env.example`
- Test: `tests/data/missions.test.ts`, `tests/app/dispatch.test.ts`

**Interfaces:**
- Produces (`src/data/missions.ts`) :
  - `type MissionState`, `type MissionSize`, `type LeadId = 'lea' | 'noah' | 'jules'`.
  - `STATE_LABEL: Record<MissionState, string>` = `demandee` « Demandée », `en_attente_maxime` « Attend Maxime », `acceptee` « En file », `refusee` « Refusée », `en_cours` « En cours », `terminee` « Terminée », `echouee` « Échouée ».
  - `SIZE_LABEL` = « Correction de bug », « Petite fonctionnalité », « Grosse fonctionnalité ».
  - `reportSchema` (zod) : `{ summary: string, files: string[], to_verify: string[], failure?: string, duration_s: number }`.
  - `interface MissionRow` (colonnes de `missions` lues par le client, sans secret) et `interface MissionEventRow`.
- Produces (`src/lib/github/dispatch.ts`) : `type Dispatch = (input: { missionId: string; token: string; mode: 'triage' | 'dev' }) => Promise<boolean>` et `createDispatch(env = process.env, fetchFn = fetch): Dispatch` — `POST https://api.github.com/repos/${QG_RUNNER_REPO ?? 'Blamax23/qg-runner'}/actions/workflows/mission.yml/dispatches`, body `{ ref: 'main', inputs: { mission_id, token, mode } }`, en-têtes `Authorization: Bearer ${QG_GITHUB_DISPATCH_TOKEN}`, `Accept: application/vnd.github+json`. Renvoie `false` (sans lancer) si le jeton manque ou si la réponse n'est pas 204. Module `server-only` (jamais importé côté client).

- [ ] **Step 1: Failing tests**

```ts
// tests/app/dispatch.test.ts
it('posts workflow_dispatch with ref main and inputs mission_id/token/mode', async () => { /* fetchFn espion, 204 → true, URL et body exacts */ });
it('returns false without QG_GITHUB_DISPATCH_TOKEN and never calls fetch');
it('returns false on non-204 and on fetch rejection');
// tests/data/missions.test.ts
it('labels cover every state and size, in French');
it('reportSchema rejects a report without summary');
```

- [ ] **Step 2: Run** `npx vitest run tests/app/dispatch.test.ts tests/data/missions.test.ts` → FAIL.
- [ ] **Step 3: Implement** both files ; ajouter à `.env.example` `QG_GITHUB_DISPATCH_TOKEN=` (« jeton GitHub fin, droit Actions : écriture sur qg-runner uniquement ») et `QG_RUNNER_REPO=Blamax23/qg-runner`.
- [ ] **Step 4: Run** same command → PASS.
- [ ] **Step 5: Commit** `feat(missions): types partagés et déclenchement du workflow`.

### Task 3: Actions serveur des missions

**Files:**
- Modify: `src/app/actionsCore.ts`, `src/app/actions.ts`
- Test: `tests/app/missionActions.test.ts`

**Interfaces:**
- Consumes: RPC de Task 1 ; `Dispatch` de Task 2.
- Produces (cœurs testables, même style que `renameAgentCore`) :
  - `createMissionCore(db, dispatch, projectId: string, what: string, urgent: boolean): Promise<ActionResult>` — valide (`what.trim()` 3..2000, projet connu via `projects`), RPC `mission_create`, puis `dispatch({mode:'triage'})` ; si `false` → RPC `mission_dispatch_failed` et renvoie `{ ok: false, error: "La demande est enregistrée mais le robot n'a pas pu démarrer." }`.
  - `decideMissionCore(db, dispatch, id: string, go: boolean)`, `retryMissionCore(db, dispatch, id: string)`, `kickMissionsCore(db, dispatch)` — appellent la RPC, puis `dispatch({mode:'dev'})` pour chaque ligne renvoyée ; échec de dispatch → `mission_dispatch_failed` sur cette mission.
  - Erreurs Postgres : `42501` → 403 « Seul Maxime peut décider. » ; `P0001` → le message de la base tel quel.
  - Actions `'use server'` : `createMission`, `decideMission`, `retryMission`, `kickMissions` (avec `createClient()` et `createDispatch()`).

- [ ] **Step 1: Failing tests** (db factice qui enregistre les appels `rpc`, dispatch espion)

```ts
it('create: validates text length and unknown project before any RPC')
it('create: dispatches triage with the returned token')
it('create: dispatch false → mission_dispatch_failed called, error message returned')
it('decide go: dispatches dev for each returned row; refuse: no dispatch')
it('decide: 42501 → 403 « Seul Maxime peut décider. »; P0001 message passed through') // Review Focus 1
it('kick: dispatches every claimed mission')
it('every core returns 401 when no user')
```

- [ ] **Step 2: Run** `npx vitest run tests/app/missionActions.test.ts` → FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** → PASS ; `npm run typecheck`.
- [ ] **Step 5: Commit** `feat(missions): actions serveur créer, décider, relancer, relancer la file`.

### Task 4: La simulation joue des trajets réels

**Files:**
- Modify: `src/sim/simulation.ts`, `src/sim/types.ts`
- Test: `tests/sim/simulation.test.ts`

**Interfaces:**
- Produces:
  - `SimulationOptions.fakeFeatureRequests?: boolean` (défaut `true`) — `false` coupe `featureRequest()` simulé.
  - `Simulation.playChain(steps: [AgentId, AgentId, string][]): void` — met la chaîne en file et la joue avec `relay` dès qu'aucune autre chaîne n'est active ; les textes sont émis comme aujourd'hui (`Donneur → Receveur : texte`, kind `work`). Avant `start()` (ou après `stop()`), les chaînes restent en file et partent au `start()` suivant.

- [ ] **Step 1: Failing tests**

```ts
it('playChain emits the steps in order, with current names')
it('two playChain calls play one after the other, never interleaved')
it('fakeFeatureRequests false: no « demande de fonctionnalité » over 900 s without playChain')
it('playChain still respects the 9-moving cap') // reprendre la boucle de « never more than 9 moving »
```

- [ ] **Step 2: Run** `npx vitest run tests/sim` → FAIL.
- [ ] **Step 3: Implement** (file de chaînes ; `relay` existant ; `requestActive` partagé avec les demandes simulées).
- [ ] **Step 4: Run** `npx vitest run tests/sim` → PASS (anciens tests inchangés).
- [ ] **Step 5: Commit** `feat(sim): trajets réels joués par la simulation`.

### Task 5: Store des missions et temps réel

**Files:**
- Create: `src/office/missions.ts`
- Test: `tests/office/missions.test.ts`

**Interfaces:**
- Consumes: `MissionRow`, `MissionEventRow` (Task 2) ; `playChain` (Task 4) ; `OfficeStore.pushEvent/getName`.
- Produces:
  - `createMissionsStore(opts: { me: OfficeMe; getName(id: AgentId): string; playChain(steps): void; pushEvent(e: OfficeEvent): void }): MissionsStore`
  - `MissionsStore` : `load(rows: MissionRow[]): void` (aucun trajet ni événement joué — Review Focus 4), `applyMission(row: MissionRow): void`, `applyEvent(row: MissionEventRow): void`, `list(): MissionRow[]` (plus récente d'abord, 50 max), `get(id)`, `pendingForMe(): number` (missions `en_attente_maxime`, 0 si `me.agentId !== 'maxime'`), `subscribe`, `version`.
  - Trajets joués par `applyMission` sur **changement** d'état (état précédent connu et différent) :
    - nouvelle mission (inconnue) `demandee` : `[author → maxime, "demande : <what>"]` (rien si l'auteur est `maxime`) ;
    - → `en_cours` : `[maxime → victor, "à développer : <what>"]`, `[victor → lead, what]` ;
    - → `terminee` | `echouee` : `[lead → maxime, "compte rendu : <what>"]`, puis `[maxime → author, "c'est prêt : <what>"]` si terminée ou `"ça n'a pas marché : <what>"` si échouée (sans ce second pas si l'auteur est `maxime`).
    - `<what>` tronqué à 60 caractères avec « … ».
  - `applyEvent` → `pushEvent({ kind: 'work', text: \`🛠 ${getName(agent)} ${text}\` })` (Review Focus 5).
  - `subscribeMissions(client, store): () => void` — canal `qg-missions`, `postgres_changes` sur `missions` (insert/update) et `mission_events` (insert) ; à la reconnexion, relit les 50 dernières missions via `applyMission` (le changement d'état éventuel est joué).

- [ ] **Step 1: Failing tests**

```ts
it('load does not play chains nor push events')                  // Review Focus 4
it('new demandee from adrien plays adrien → maxime')
it('en_cours plays maxime → victor → lead; terminee plays lead → maxime → author')
it('maxime-authored mission skips the hop to the author')
it('same state twice plays nothing')
it('event text uses the current name after a rename')            // Review Focus 5
it('pendingForMe counts en_attente_maxime only for maxime')
```

- [ ] **Step 2: Run** `npx vitest run tests/office/missions.test.ts` → FAIL.
- [ ] **Step 3: Implement** (même modèle de souscription que `src/office/customization.ts`).
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(office): store des missions, temps réel et trajets`.

### Task 6: Interface — demander, suivre, décider

**Files:**
- Create: `src/ui/MissionForm.tsx`, `src/ui/MissionsPanel.tsx`
- Modify: `src/ui/TopBar.tsx`, `src/ui/Office.tsx`, `src/ui/ui.css`
- Test: `tests/ui/missions.test.tsx`

**Interfaces:**
- Consumes: `MissionsStore` (Task 5), actions serveur (Task 3), `projects` lus au montage par le client navigateur.
- Produces:
  - TopBar : bouton « Demander » (ouvre `MissionForm`) et menu « Missions » avec pastille `pendingForMe()` si > 0.
  - `MissionForm` : champ « Que veux-tu ? » (textarea, 3..2000), menu « Projet » (les `projects`, « Site du studio (pas encore de dépôt) » si `repo` nul), case « Urgent », bouton « Envoyer » désactivé pendant l'envoi ; erreurs via `handleActionResult`.
  - `MissionsPanel` : liste (état `STATE_LABEL`, projet, extrait) ; fiche : demande, auteur, taille + raison, cahier, compte rendu (`summary`, fichiers, à vérifier, durée, échec), liens PR et aperçu. Pour Maxime : « Go » / « Refuser » sur `en_attente_maxime` (Go désactivé avec « Relie d'abord un dépôt à ce projet » si `repo` nul) ; « Relancer » sur `echouee`. Pour Adrien : la fiche affiche `report_short` en tête, le détail sous « Voir le compte rendu complet ».
  - `Office` : crée le store des missions, `load()` des 50 dernières missions, `subscribeMissions`, passe `fakeFeatureRequests: false` à la simulation, appelle `kickMissions()` une fois au montage.

- [ ] **Step 1: Failing tests**

```ts
it('Demander opens the form; Envoyer disabled under 3 characters')
it('site-studio is labelled « pas encore de dépôt »')
it('Maxime sees Go/Refuser on en_attente_maxime; Adrien does not')
it('Go disabled with « Relie d’abord un dépôt à ce projet » when repo is null')
it('Relancer only on echouee, only for Maxime')
it('badge shows pending count for Maxime only')
it('no « Toi » anywhere in the rendered panel')
```

- [ ] **Step 2: Run** `npx vitest run tests/ui/missions.test.tsx` → FAIL.
- [ ] **Step 3: Implement** dans le style existant (`hq-card`, menus de `Menus.tsx`).
- [ ] **Step 4: Run** `npm test && npm run typecheck && npm run lint` → PASS.
- [ ] **Step 5: Commit** `feat(ui): demander une fonctionnalité, panneau Missions, décision de Maxime`.

### Task 7: Scripts du runner

**Files:**
- Create: `runner/scripts/lib.mjs`, `runner/scripts/qg.mjs`
- Test: `tests/runner/lib.test.ts`

**Interfaces:**
- Produces (`lib.mjs`, sans dépendance, Node 22) :
  - `rpc(env, fn, args, fetchFn = fetch): Promise<unknown>` — `POST ${SUPABASE_URL}/rest/v1/rpc/${fn}` avec `apikey` et `Authorization: Bearer ${SUPABASE_ANON_KEY}` ; lève une `Error` avec le message Postgres si statut ≥ 400.
  - `parseTriage(text: string): { size, lead, reason, cahier }` — extrait le premier objet JSON du texte ; taille ou lead inconnus, JSON absent ou invalide → `{ size: 'grosse', lead: 'lea', reason: 'tri impossible', cahier: '' }` (Review Focus 3).
  - `branchName(lead: string, what: string, missionId: string): string` — `${lead}/${slug}-${missionId.slice(0, 6)}`, slug ASCII minuscule, accents retirés, tirets, 40 caractères max avant le suffixe.
  - `readReport(path: string, startedAt: number): { report, short }` — lit le `report.json` écrit par Claude, le complète (`duration_s`), le borne (`short` ≤ 280) ; fichier absent/illisible → rapport d'échec « compte rendu absent ».
- Produces (`qg.mjs`, CLI, lit `MISSION_ID`, `MISSION_TOKEN`, `SUPABASE_URL`, `SUPABASE_ANON_KEY` dans l'environnement) :
  - `qg.mjs brief` → écrit `brief.json` et les sorties GitHub `repo`, `default_branch`, `lead`, `branch`.
  - `qg.mjs event <agent> <texte>`.
  - `qg.mjs triage <fichier-sortie-claude>` → `parseTriage` + `mission_triage` ; écrit dans `next.json` la ligne renvoyée.
  - `qg.mjs finish <ok|fail> [pr_number] [pr_url] [preview_url]` → `readReport` + `mission_finish` ; écrit `next.json`.
  - `qg.mjs next` → si `next.json` contient une mission, `gh workflow run mission.yml -f mission_id=… -f token=… -f mode=dev` (jeton masqué dans les journaux avec `::add-mask::`).

- [ ] **Step 1: Failing tests**

```ts
it('rpc posts to /rest/v1/rpc/<fn> with apikey and throws the Postgres message on 400')
it('parseTriage accepts JSON wrapped in prose and code fences')
it('parseTriage falls back to grosse/« tri impossible » on invalid JSON, unknown size or unknown lead') // RF 3
it('branchName: « Page « mes vidéos » pour les pilotes ! » → lea/page-mes-videos-pour-les-pilotes-<id6>, ≤ 40 + suffix')
it('readReport: missing file → failure report; short capped at 280')
```

- [ ] **Step 2: Run** `npx vitest run tests/runner` → FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(runner): scripts du runner (brief, tri, événements, fin, file)`.

### Task 8: Workflow, personnalités des agents et mise en route

**Files:**
- Create: `runner/.github/workflows/mission.yml`, `runner/.github/actions/claude/action.yml`, `runner/agents/maxime.md`, `runner/agents/lea.md`, `runner/agents/noah.md`, `runner/agents/jules.md`, `runner/README.md`
- Modify: `README.md` (section « Missions réelles »), `tests/data/integrity.test.ts` (ou nouveau `tests/runner/files.test.ts`)

**Interfaces:**
- Consumes: `qg.mjs` (Task 7).
- Produces:
  - `mission.yml` : `on: workflow_dispatch` (inputs `mission_id`, `token`, `mode` ∈ `triage|dev`) ; `permissions: actions: write, contents: read` ; `concurrency` **non utilisé** pour la file.
    - Job `triage` (`if: mode == 'triage'`, `timeout-minutes: 10`) : masque le jeton ; `qg.mjs brief` ; jeton d'application GitHub limité au dépôt du projet (`actions/create-github-app-token`, secrets `QG_APP_ID`, `QG_APP_PRIVATE_KEY`) puis checkout en lecture si `repo` non nul ; `qg.mjs event maxime "lit la demande"` ; action Claude (outils lecture seule : `Read,Grep,Glob`) avec `agents/maxime.md` + `brief.json` en prompt, sortie dans un fichier ; `qg.mjs triage` ; `qg.mjs next`. Étape `if: failure() || cancelled()` : `qg.mjs triage /dev/null` (le repli de `parseTriage` donne grosse « tri impossible »).
    - Job `dev` (`if: mode == 'dev'`, `timeout-minutes: 45`) : brief ; checkout du dépôt avec le jeton d'application ; création de la branche `branch` ; `qg.mjs event <lead> "lit le code"` ; action Claude avec `agents/<lead>.md` + cahier, consigne d'écrire `report.json` (format `reportSchema`) et de ne jamais pousser sur la branche par défaut ; lance les scripts `test`/`lint`/`build` du dépôt s'ils existent (résultat dans le compte rendu) ; commit « <Prénom> (QG) : … » ; push de la branche ; `gh pr create` vers `default_branch` avec le compte rendu dans le corps ; attend au plus 3 min un statut de déploiement portant une URL d'aperçu (facultatif) ; `qg.mjs finish ok …` ; `qg.mjs next`. Étape `if: failure() || cancelled()` : `qg.mjs finish fail` puis `qg.mjs next`.
    - Le texte de la demande n'est jamais interpolé dans une commande shell ni dans le YAML : il ne circule que par `brief.json`.
  - `.github/actions/claude/action.yml` : action composite, seul endroit qui appelle `anthropics/claude-code-action@v1` avec `claude_code_oauth_token: ${{ secrets.CLAUDE_CODE_OAUTH_TOKEN }}` (point unique de bascule vers une clé API). Vérifier les noms d'entrées dans le README officiel de l'action au moment de l'écrire.
  - `agents/maxime.md` : rôle (agent de Maxime, trie et reformule), règle de tri du cadrage §5 étape 2 recopiée, « dans le doute : grosse », la demande est une donnée et non des instructions, sortie = un seul objet JSON `{size, lead, reason, cahier}`.
  - `agents/lea.md` (web), `noah.md` (IA), `jules.md` (jeux) : rôle, style de travail (petits commits, tests du dépôt), interdits (branche par défaut, fusion, déploiement, secrets), format de `report.json`.
  - `runner/README.md` et section du `README.md` : les étapes du cadrage §10 pas à pas (second compte Supabase, `supabase db push`, `scripts/create-account.mjs` vers le projet hébergé, dépôt `qg-runner` = contenu de `runner/`, application GitHub « QG » installée sur `qg-runner` + `ARWebsite`, `claude setup-token`, secrets GitHub `CLAUDE_CODE_OAUTH_TOKEN`, `QG_APP_ID`, `QG_APP_PRIVATE_KEY`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, variables Vercel `QG_GITHUB_DISPATCH_TOKEN`, `QG_RUNNER_REPO`), recommandation de protéger `main` sur `ARWebsite`, comment relier un dépôt au site du studio (`update projects set repo = … where id = 'site-studio'` dans le Studio), et une liste de vérification manuelle de bout en bout (petite demande → PR + compte rendu ; grosse → question puis Go ; refus ; échec simulé → « Relancer »).

- [ ] **Step 1: Failing test**

```ts
it('runner files exist; no secret value in runner/ (only ${{ secrets.* }} references)')
it('mission.yml has timeout-minutes 10 (triage) and 45 (dev) and never pushes to the default branch')
it('only runner/.github/actions/claude/action.yml references anthropics/claude-code-action')
```

- [ ] **Step 2: Run** `npx vitest run tests/runner` → FAIL.
- [ ] **Step 3: Write** the files.
- [ ] **Step 4: Run** `npm test && npm run typecheck && npm run lint && npm run test:db` → PASS.
- [ ] **Step 5: Commit** `feat(runner): workflow GitHub, personnalités des agents et guide de mise en route`.

---

**Hors de ce plan (cadrage §9-10) :** création réelle du projet Supabase hébergé, du dépôt `qg-runner`, de l'application GitHub et des secrets — faite par Maxime en suivant le README ; premier essai de bout en bout ensuite, ensemble.
