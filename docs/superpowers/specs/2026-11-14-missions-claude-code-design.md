# Missions réelles : Claude Code derrière le QG — cadrage

Date : 14 novembre 2026. Complète le cadrage v1 (`2026-11-11-quartier-general-design.md`), en particulier la règle §4.5 « Demande de fonctionnalité de l'aile vidéo ».

## 1. Intention

Quand le QG est en ligne, Adrien doit pouvoir demander un développement à Maxime depuis le QG, et du vrai travail doit en sortir sans que Maxime ait à ouvrir son ordinateur : l'agent de Maxime trie la demande, la fait coder par le bon lead avec Claude Code, et rend un compte rendu. L'open space montre ce trajet comme il montre déjà la vie simulée.

Pourquoi : aujourd'hui les demandes d'Adrien passent à l'oral et attendent que Maxime ait le temps. Les petites corrections pourraient être faites tout de suite ; les gros chantiers doivent rester une décision de Maxime.

## 2. Ce que veut Maxime (décisions prises par lui)

- **Le trajet** : Adrien → agent de Maxime → Victor (CTO) → le lead concerné (Léa web, Noah IA, Jules jeux). Aucune demande de l'aile vidéo n'arrive directement à l'aile dev (règle §4.5 v1).
- **Le tri par l'agent de Maxime** : il estime si la demande est une **correction de bug**, une **petite fonctionnalité** ou une **grosse fonctionnalité**.
  - Correction ou petite : il lance le développement **directement**.
  - Grosse : il **demande à Maxime** dans le QG, et rien ne démarre avant son accord.
- **Un compte rendu à la fin, dans tous les cas**, y compris en cas d'échec ou de refus.
- **Le dépôt dépend du projet.** Au départ, deux projets :
  - **Adrille Rallye** → `Blamax23/ARWebsite` (privé) ;
  - **Site du studio** → pas encore de dépôt (à créer par Maxime).
- **Pas de compte GitHub par agent.**
- **Supabase hébergé** : Maxime ouvre un second compte Supabase pour avoir un emplacement gratuit (après avoir vérifié les conditions d'utilisation). Le QG ne dépend que de l'URL et des clés du projet.

## 3. Objectifs, non-objectifs, anti-objectifs

**Objectifs**
1. Adrien (et Maxime) créent une demande depuis le QG en ligne.
2. L'agent de Maxime la classe et choisit le lead ; petite ou correction → développement lancé tout seul.
3. Grosse → Maxime reçoit la question dans le QG et répond « Go » ou « Refuser ».
4. Claude Code travaille sur le bon dépôt et ouvre une **pull request**.
5. Un compte rendu est produit et visible dans le QG ; une version courte est visible par Adrien.
6. L'open space et le Journal montrent les étapes réelles.

**Non-objectifs (pas dans ce chantier)**
- Fusionner une PR ou mettre en production : toujours Maxime, à la main.
- Les autres connecteurs (Notion, Figma, Adobe…), les missions de l'aile vidéo, le pont sur la machine d'Adrien.
- Créer des dépôts GitHub.
- Faire tourner Claude Code sur Vercel ou le VPS (possible plus tard, voir §9).

**Anti-objectifs (échec même si « ça marche »)**
- Du code lancé sur une grosse demande sans l'accord de Maxime.
- Un agent qui pousse sur `main`, fusionne ou déploie.
- Une mission qui disparaît sans compte rendu (bloquée, plantée, oubliée).
- Une clé `service_role` dans Vercel, dans GitHub ou dans le dépôt ; un secret commité.
- Une facture API au token imprévue.

## 4. Vue d'ensemble

```
QG (Vercel, Next.js)  ──insère──▶  Supabase hébergé : missions, mission_events
       │                                   ▲
       │ déclenche (workflow_dispatch)      │ rapporte les étapes (RPC + jeton de mission)
       ▼                                   │
GitHub Actions, dépôt Blamax23/qg-runner ──┘
   • job « tri »  : Claude Code (agent de Maxime) → classement + lead
   • job « dev »  : Claude Code (agent du lead) sur le dépôt du projet → branche + PR
```

**Où tourne Claude Code** : dans GitHub Actions, avec l'action officielle Claude Code et le jeton d'abonnement de Maxime (`claude setup-token`, stocké en secret GitHub `CLAUDE_CODE_OAUTH_TOKEN`). Pas de clé API Anthropic, pas de Vercel Pro, Mac éteint possible. Les missions consomment le quota de l'abonnement de Maxime.

**Un seul dépôt moteur `qg-runner`** (nouveau, privé) contient le workflow et les personnalités des agents (`.claude/agents/maxime.md`, `lea.md`, `noah.md`, `jules.md`). Il récupère le dépôt du projet avec une **application GitHub « QG »** installée sur les dépôts concernés. Ajouter un projet = installer l'application sur son dépôt + ajouter une ligne dans la liste des projets. Rien à copier dans les dépôts de projet.

**Identité** : tous les agents passent par l'application « QG ». On reconnaît l'agent par :
- la branche `<agent>/<slug>` (ex. `lea/page-mes-videos`) ;
- le message de commit « Léa (QG) : … » ;
- la PR, signée par l'agent dans son texte, avec le compte rendu.

## 5. Parcours d'une mission

États : `demandee` → `triee` → (`en_attente_maxime` → `acceptee` | `refusee`) → `en_cours` → `terminee` | `echouee`.

1. **Demande.** Formulaire « Demander une fonctionnalité » : quoi (texte libre), projet (menu), urgence (normale / urgente). Insertion dans `missions` (état `demandee`). L'open space : l'agent d'Adrien apporte le dossier à l'agent de Maxime.
2. **Tri.** Le QG (route serveur) déclenche le job « tri ». L'agent de Maxime lit la demande, regarde le dépôt du projet en lecture, et rend un JSON : `taille` (`correction` | `petite` | `grosse`), `lead` (`lea` | `noah` | `jules`), `raison` (une phrase), `cahier` (cahier des charges court reformulé).
   - Règle de tri, à écrire dans `maxime.md` : est **grosse** toute demande qui touche la base de données (migrations), l'authentification, les paiements, ajoute une dépendance, concerne plusieurs écrans, ou vise un projet **sans dépôt**. **Dans le doute : grosse.**
   - Si le tri échoue ou rend un JSON invalide : mission traitée comme **grosse** (question à Maxime), avec la raison « tri impossible ».
3. **Décision.**
   - correction / petite → état `acceptee` automatiquement, le job « dev » est lancé.
   - grosse → état `en_attente_maxime`. Maxime voit la question (classement, raison, cahier) avec deux boutons : **Go** / **Refuser**. Seul le compte de Maxime peut répondre. Refus → compte rendu « refusée par Maxime », état `refusee`.
   - **Projet sans dépôt** (ex. Site du studio) : « Go » est grisé avec le message « Relie d'abord un dépôt à ce projet ». La mission reste `en_attente_maxime` jusqu'à ce qu'un dépôt soit relié ; « Refuser » reste possible.
   - L'open space : agent de Maxime → Victor → lead, au moment où le dev démarre.
4. **Développement.** Job « dev » : récupère le dépôt, crée la branche `<lead>/<slug>`, fait travailler Claude Code avec la personnalité du lead et le cahier, lance les vérifications du dépôt s'il en a (tests, lint, build), pousse la branche et ouvre une PR vers la branche par défaut. Le Journal montre les étapes (« Léa lit le code », « Léa ouvre la PR #12 »).
5. **Compte rendu.** Toujours écrit à la fin, même en échec. Contenu :
   - la demande, le classement et sa raison ;
   - ce qui a été fait, les fichiers touchés ;
   - le lien de la PR et le lien d'aperçu Vercel s'il existe ;
   - ce qui reste à vérifier par un humain ;
   - la durée ; en cas d'échec, pourquoi.
   Il est stocké dans la mission et recopié dans le texte de la PR. Version courte pour Adrien : statut, une phrase, liens PR et aperçu. L'open space : le lead rapporte à Maxime, l'agent de Maxime rapporte à Adrien.

**Une mission ne reste jamais bloquée** : une mission `en_cours` sans nouvelle depuis plus que la durée maximale du job (voir §6) passe en `echouee` avec un compte rendu « délai dépassé ».

## 6. Garde-fous

- **Jamais de push sur la branche par défaut** : le workflow ne pousse que sur la branche `<lead>/<slug>`. Il est recommandé à Maxime de protéger `main` sur `ARWebsite` (à noter dans le README).
- **Durée et effort bornés** : délai maximal par job (proposition : 10 min pour le tri, 45 min pour le dev) et nombre de tours Claude Code limité.
- **Une mission dev à la fois par dépôt** ; les suivantes attendent leur tour (état `acceptee`, en file).
  - La file vit dans Supabase (pas dans les groupes `concurrency` de GitHub, qui annulent les runs en attente). Une fonction « prendre la prochaine mission » choisit atomiquement la mission `acceptee` la plus ancienne d'un dépôt libre, **urgentes d'abord**.
  - Qui relance la file : la dernière étape du job dev déclenche le workflow pour la mission suivante ; le QG déclenche aussi la file quand une mission devient `acceptee`.
  - Balayage des missions bloquées (« délai dépassé ») : tâche planifiée `pg_cron` dans Supabase toutes les 15 minutes, pour ne pas consommer de minutes GitHub.
- **Urgence** : n'agit que sur l'ordre de la file et l'affichage. Elle ne change jamais le tri (« dans le doute : grosse » tient toujours).
- **Échec du déclenchement** (GitHub indisponible, jeton invalide) : mission `echouee` avec compte rendu ; Maxime a un bouton **Relancer** sur les missions échouées, qui la remet `acceptee`.
- **Authentification de Claude isolée** dans une seule étape du workflow, pour pouvoir passer du jeton d'abonnement à une clé API (avec plafond de dépense) sans toucher au reste.
- **Texte d'Adrien = données** : la demande est passée à Claude comme contenu à traiter, pas comme instructions système. Le job n'a accès qu'au dépôt du projet (jeton de l'application limité à ce dépôt) et à son jeton de mission ; pas d'autre secret dans l'environnement de Claude.
- **Secrets** :
  - Vercel : URL + clé publique Supabase (déjà là), plus un jeton GitHub fin limité au déclenchement des workflows de `qg-runner`.
  - GitHub (`qg-runner`) : `CLAUDE_CODE_OAUTH_TOKEN`, identifiants de l'application « QG », URL + clé publique Supabase.
  - Jamais de `service_role` ni dans Vercel ni dans GitHub.

## 7. Données

- **`projects`** : `id`, `name`, `repo` (`owner/name`, nullable = pas de dépôt), `default_branch`. Lignes initiales : Adrille Rallye → `Blamax23/ARWebsite` ; Site du studio → `null`. Lecture pour les comptes connectés ; modification par Maxime.
- **`missions`** : demande (texte, projet, urgence, auteur), état, résultat du tri (taille, lead, raison, cahier), décision de Maxime (qui, quand), PR (numéro, URL), aperçu (URL), compte rendu (complet + court), horodatages, et le **haché** d'un jeton de mission secret.
- **`mission_events`** : `mission_id`, horodatage, agent, texte court (une ligne du Journal).
- **Écriture depuis GitHub** : une fonction Postgres `security definer` (appelée avec la clé publique) qui vérifie le jeton de mission contre son haché, n'accepte que les transitions d'état valides et insère les événements. Le jeton est généré par le QG à la création, transmis au workflow en entrée, jamais stocké en clair.
- **Droits (RLS)** : les deux comptes lisent toutes les missions, compte rendu complet compris (la version courte pour Adrien est un choix d'affichage, pas une confidentialité) ; chaque compte crée des missions en son nom ; seul le compte de Maxime (agent `maxime`) répond Go / Refuser.
- **Temps réel** sur `missions` et `mission_events` pour que le QG se mette à jour seul.

## 8. Interface du QG

- **Bouton « Demander une fonctionnalité »** dans la barre du haut, pour les deux comptes.
- **Panneau « Missions »** : liste des missions avec leur état ; fiche détaillée avec le compte rendu. Pastille quand une mission attend Maxime (visible uniquement sur son compte).
- **Journal** : les événements réels s'y affichent comme les événements de travail, et l'open space joue les trajets correspondants (Adrien → Maxime, Maxime → Victor → lead, lead → Maxime → Adrien) par-dessus la simulation, via l'interface `OfficeSource` existante.
- Tout en français, jamais « Toi ».

## 9. Pour plus tard (hors de ce chantier)

- Déplacer l'exécution vers Vercel Sandbox ou le VPS : seul le lanceur change, le QG et les tables restent.
- Autres connecteurs, missions de l'aile vidéo, pont Adobe chez Adrien.
- Créer le dépôt du site du studio, puis le relier dans `projects`.

## 10. Ce que Maxime doit faire lui-même

1. Créer le second compte Supabase et le projet hébergé, envoyer les migrations, puis créer les deux comptes avec `scripts/create-account.mjs` (déjà existant, pointé vers le projet hébergé ; le README l'expliquera).
2. Créer le dépôt privé `qg-runner` et l'application GitHub « QG », l'installer sur `qg-runner` et `ARWebsite`.
3. Générer `claude setup-token` et remplir les secrets GitHub et Vercel listés en §6.
4. Déployer le QG sur Vercel (README).

Le README donnera ces étapes pas à pas.

## 11. Laissé au constructeur

- Le découpage exact du workflow (un fichier avec deux jobs ou deux workflows), tant que tri et dev restent séparés et que le dev ne démarre que sur `acceptee`.
- La mise en page du formulaire et du panneau Missions, dans le style du QG.
- La façon dont la simulation cède la place aux trajets réels (pause des agents concernés, reprise ensuite).
- La récupération du lien d'aperçu Vercel (statut de déploiement GitHub de la PR), sans bloquer le compte rendu s'il n'existe pas.

## 12. Choix faits par Claude (à vérifier par Maxime)

- GitHub Actions + abonnement Claude plutôt que Vercel Sandbox + clé API.
- Le tri (taille **et** lead) est fait en un seul passage par l'agent de Maxime ; Victor n'est qu'une étape visuelle dans l'open space.
- La frontière « grosse » (§5, étape 2) et « dans le doute : grosse ».
- Tri raté → traité comme grosse.
- Délais 10 min / 45 min, une mission dev à la fois par dépôt.
- Maxime peut aussi créer des demandes ; elles suivent le même tri.
- Projet sans dépôt : « Go » grisé jusqu'à ce qu'un dépôt soit relié.
- Urgence = ordre de la file uniquement.
- File dans Supabase, relancée par le job dev et le QG ; balayage des blocages par `pg_cron` toutes les 15 min.
- Échec de déclenchement → `echouee` + bouton « Relancer » pour Maxime.
- Adrien peut lire le compte rendu complet ; la version courte n'est qu'un affichage.
- **Risque à vérifier par Maxime** : l'usage du jeton d'abonnement Claude dans GitHub Actions. L'action officielle le prévoit, mais les missions puisent dans le quota de son abonnement ; si ça coince (conditions ou quota), on passe à une clé API avec plafond de dépense, sans autre changement.
