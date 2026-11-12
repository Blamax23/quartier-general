# Quartier Général — plan de construction

> **Pour les agents qui exécutent :** SOUS-SKILL REQUIS : superpowers:subagent-driven-development (recommandé) ou superpowers:executing-plans, tâche par tâche. Les étapes utilisent des cases à cocher (`- [ ]`).

**But :** construire le QG, un open space en pixel art isométrique où 29 agents IA simulés vivent et travaillent. Le site est accessible en ligne sur Vercel, derrière une connexion à deux comptes (Maxime et Adrien), avec avatars personnalisables, prénoms modifiables et connexions d'outils factices.

**Architecture :**
- **Application** : Next.js (App Router) en TypeScript.
- **Comptes et données partagées** : Supabase Auth et Postgres, avec des règles d'accès par ligne (RLS).
- **Moteur de rendu** : TypeScript pur, sans dépendance à React. Il dessine la scène sur un `<canvas>` 2D en basse résolution (960 × 540 pour la scène), agrandi sans lissage.
- **Simulation** : séparée du rendu, derrière une interface `OfficeSource` remplaçable plus tard par de vrais agents.
- **Interface** : la barre de navigation, la barre d'outils, les enseignes, les fiches et l'éditeur d'avatar sont des composants React posés par-dessus le canvas.

**Pile technique :** Node 22, Next.js 16.3.6, React 19.2.8, @supabase/ssr ^0.12.7, @supabase/supabase-js ^2.117.2, CLI supabase ^2.118.0 (dépendance de dev), zod ^4, Vitest, @testing-library/react et jsdom, Playwright. Police Silkscreen via `next/font/google`.

**Cadrage :** `docs/superpowers/specs/2026-11-11-quartier-general-design.md`. La maquette de référence est `docs/superpowers/specs/assets/maquette-v5.html`. Le cadrage fait foi en cas de différence avec la maquette.

## Contraintes globales

- Aucune ligne de code tierce. La maquette est **notre** prototype : ses objets de **données** (`ROOMS`, `SEATS`, `LOOK`, `SKIN`, `PROF`, `FLOWS`, `SPOTS`, `PROPS`, `SIGNS`, `ICONS`, `TOOLS`) peuvent être recopiés comme valeurs. Son code, lui, est réécrit proprement.
- Tout le texte visible est en français. **Jamais « Toi »** : le CEO dev s'appelle « Maxime » (id `maxime`), les ailes s'intitulent « Vidéo · Adrien » et « Dev · Maxime ».
- Pixel art net : `image-rendering: pixelated`, `imageSmoothingEnabled = false`. Les coins sont arrondis avec les retraits `{1:[1],2:[2,1],3:[3,1,1],4:[4,2,1,1]}`.
- Grille de l'open space : 48 × 26. Projection `P(x,y) = [348 + (x−y)·12, 78 + (x+y)·6]`. Hauteur des murs du fond : 56 px.
- Hauteur des parois : verre 14 px, toilettes (opaques) 22 px, muret du parking 10 px.
- Canvas : minimum 1024 × 620. La scène est centrée avec `offX = round((cw−960)/2)` et `offY = round((ch−540)/2) + 14`. Le rendu remplit tout le conteneur, et tout l'écran en plein écran.
- Ambiance automatique selon l'heure locale : `nuit` si h < 6 ou h ≥ 22, `matin` si h < 10, `jour` si h < 18, sinon `soir`.
- Simulation : vitesse de marche 2,2 cases/s, au plus 9 agents en mouvement, une décision par seconde. Premier rallye à T+7 s, puis un toutes les 60 à 80 s. Absence pendant un rallye : 40 s. Mégane : 3,2 cases/s à l'aller, 2,2 cases/s en marche arrière au retour.
- Le Journal garde les 40 derniers événements de **travail** uniquement. Les pauses n'y entrent jamais.
- 43 logiciels. Les 6 retirés (WeTransfer, DJI Fly, Google Alerts, Ren'Py, Aseprite, CapCut) n'apparaissent nulle part.
- Un prénom fait 1 à 16 caractères, avec lettres (accents compris), espace, tiret et apostrophe. Il doit être unique, sans tenir compte des majuscules.
- Deux comptes seulement, inscriptions désactivées, page `noindex`. Aucun secret dans le dépôt.
- Navigateurs cibles : Chrome et Safari récents sur ordinateur.

## Points de vigilance

1. **Prénom exotique** (16 caractères, accents, émoji collé). On attend que la validation refuse l'émoji, que tous les accents du français s'affichent en police pixel, et que la fiche ne déborde pas. Couvert par la tâche 9, test `rejects emoji and accepts accents`, et la tâche 2, test `every French letter has a glyph`.
2. **Adrien tente de renommer un agent de l'aile dev**, ou de modifier l'avatar de Maxime. On attend un refus de la base et un message clair dans l'interface, sans changement local fantôme. Couvert par la tâche 8 (`rls: adrien cannot rename dev agent`) et la tâche 11 (`shows error and keeps old name when save is refused`).
3. **Onglet laissé en arrière-plan puis repris.** On attend que les agents ne se téléportent pas et que les minuteurs ne s'emballent pas. Couvert par la tâche 6 (`clamps dt to 0.05 s`).
4. **Session expirée pendant que la page est ouverte.** On attend qu'une sauvegarde renvoie vers `/login`, sans écran blanc. Couvert par la tâche 9 (`redirects to login on 401`).
5. **Fenêtre très étroite ou écran ultra-large en plein écran.** On attend que le canvas remplisse la zone, que la scène reste centrée et que les enseignes suivent leur salle. Couvert par la tâche 7 (`fitCanvas fills ultrawide and narrow`).

---

## Arborescence

```
package.json · next.config.ts · tsconfig.json · vitest.config.ts · playwright.config.ts · .env.example · .gitignore
scripts/fetch-logos.mjs                 télécharge les logos (versions figées) dans public/logos
public/logos/<toolId>.svg
supabase/migrations/0001_qg.sql         tables, règles d'accès, données initiales
src/app/layout.tsx                      police, metadata robots noindex
src/app/login/page.tsx + LoginForm.tsx  écran de connexion
src/app/page.tsx                        page protégée qui monte <Office/>
src/app/actions.ts                      actions serveur : renommer, avatar, outil, déconnexion
src/proxy.ts                            redirection vers /login sans session (convention Next 16)
src/lib/supabase/{server.ts,client.ts}
src/data/  rooms.ts agents.ts profiles.ts tools.ts flows.ts spots.ts props.ts signs.ts names.ts
src/engine/ iso.ts pixel.ts font.ts sprites.ts world.ts furniture.ts decor.ts ground.ts avatar.ts car.ts renderer.ts fit.ts
src/sim/   types.ts routing.ts simulation.ts source.ts
src/office/ store.ts customization.ts
src/ui/    Office.tsx TopBar.tsx Menus.tsx ToolsBar.tsx Signs.tsx Feed.tsx AgentPanel.tsx ToolPopover.tsx AvatarEditor.tsx ui.css
tests/     (miroir de src/, *.test.ts[x]) · e2e/smoke.spec.ts
```

---

### Tâche 1 : socle du projet

**Fichiers :** créer `package.json`, `next.config.ts`, `tsconfig.json`, `vitest.config.ts`, `.gitignore`, `.env.example`, `src/app/layout.tsx`, `src/app/page.tsx` (provisoire), `tests/smoke.test.ts`.

**Interfaces produites :** les scripts `dev`, `build`, `test` (Vitest), `test:e2e` (Playwright), `typecheck` et `logos`.

- [ ] Lancer `git init` dans `Company/`, ajouter à `.gitignore` les entrées `.superpowers/`, `node_modules`, `.next`, `.env*.local` et `.vercel`, puis faire un commit initial du cadrage et de la maquette.
- [ ] Créer l'app Next 16.3.6 en TypeScript, App Router, dossier `src/`, sans Tailwind. Lire `node_modules/next/dist/docs/` avant de coder : Next 16 a changé des conventions, notamment `proxy.ts` à la place de `middleware.ts`.
- [ ] Dans `layout.tsx` : `lang="fr"`, `metadata.robots = { index:false, follow:false }`, police Silkscreen exposée en variable CSS `--font-pixel`.
- [ ] Écrire le test `tests/smoke.test.ts`, qui vérifie que `1+1` vaut 2 et que l'environnement de test démarre (jsdom).
- [ ] Lancer `npm test` (attendu : 1 test réussi) puis `npm run build` (attendu : build sans erreur).
- [ ] Commit : `chore: socle Next.js du QG`.

### Tâche 2 : primitives pixel et projection

**Fichiers :** créer `src/engine/iso.ts`, `src/engine/pixel.ts`, `src/engine/font.ts`. Tests dans `tests/engine/iso.test.ts`, `pixel.test.ts` et `font.test.ts`.

**Interfaces produites :**
- `iso.ts` : `P(x:number,y:number):[number,number]` ; `up(p,h)` ; constantes `HW=12, HH=6, OX=348, OY=78, WALL=56, SCENE_W=960, SCENE_H=540`.
- `pixel.ts` : `shade(hex,f):string` ; `rr(g,x,y,w,h,r,mode?:'t'|'b')` ; `poly(g,pts,fill?,stroke?)` ; `bx(g,x,y,w,d,h,z,color,opt?)` ; faces `FL(x,y,w,z)` / `FR(x,y,d,z)` ; `fr(g,F,i,j,w,h,c)`.
- `font.ts` : `glyph(ch):[number,number][]|null` ; `drawText(g,x,y,str,color,scale=1):number` (renvoie la largeur) ; `textWidth(str,scale=1)` qui vaut 4 × scale par caractère.

- [ ] Écrire les tests :
  - `P(0,0)` vaut `[348,78]` et `P(48,26)` vaut `[612,522]` ;
  - `rr` avec r=3 sur une zone 11×11 : la 1re ligne fait 5 px de large, la 2e en fait 9 (via un faux contexte qui enregistre les `fillRect`) ;
  - **every French letter has a glyph** : tous les caractères de `"ABCDEFGHIJKLMNOPQRSTUVWXYZÀÂÇÉÈÊËÎÏÔÛÙ0123456789·:!?'-.,/€+%>()"` renvoient un glyphe non nul ;
  - `textWidth("STUDIO WEB")` vaut 40.
- [ ] Vérifier que les tests échouent, puis implémenter. La police est le jeu 3×5 de la maquette (`FD` et `ACC`, recopiés comme données). Les minuscules passent en majuscules.
- [ ] Vérifier que les tests passent, puis commit : `feat(engine): projection iso, primitives pixel, police`.

### Tâche 3 : données de l'entreprise

**Fichiers :** créer `src/data/rooms.ts`, `agents.ts`, `profiles.ts`, `tools.ts`, `flows.ts`, `spots.ts`, `props.ts`, `signs.ts`. Test dans `tests/data/integrity.test.ts`.

**Interfaces produites :**
```ts
type Wing = 'video'|'dev'; type Facing = 'N'|'S'|'E'|'W';
interface Room { id:RoomId; rect:[x:number,y:number,w:number,h:number]; color:string; floor:Floor; role?:string; common?:boolean; solid?:boolean; wing:Wing|'common' }
interface Seat { x:number; y:number; facing:Facing; deskWidth?:number; screens:number; screen:ScreenKind; approach?:[number,number]; boss?:boolean; laptop?:boolean; accessories:Accessory[] }
interface Look { hair:HairStyle; hairColor:string; skin:string; shirt:string; pants:string; extras:{glasses?:true;beard?:true;headset?:true;phones?:string;tie?:true;jacket?:true;hoodie?:true;cap?:string;beanie?:string} }
interface AgentDef { id:AgentId; defaultName:string; room:RoomId; seat:Seat; look:Look }
interface Profile { title:string; job:string; skills:string[]; tools:ToolId[]; boss:AgentId|null; team:AgentId[] }
type ConnectorKind = 'officiel'|'api'|'communautaire';
interface Tool { id:ToolId; name:string; category:string; connector:ConnectorKind; logo:string|null; tileBg:string; monogram:string; monoFg:string }
```
`ROOMS` (24), `AGENTS` (29), `PROFILES: Record<AgentId,Profile>`, `TOOLS` (43), `FLOWS: [AgentId,AgentId,string][]`, `SPOTS`, `PROPS`, `SIGNS: Record<RoomId,SignStyle>`, `ICONS`.

- [ ] Écrire les tests d'intégrité :
  - 29 agents aux ids uniques ;
  - `PROFILES.maxime.boss === null`, `PROFILES.adrien.boss === null` ;
  - chaque `team` est l'inverse exact de `boss` ;
  - chaque outil cité dans les fiches existe dans `TOOLS`, et `TOOLS.length === 43` ;
  - aucun de `['WeTransfer','DJI Fly','Google Alerts','Ren’Py','Aseprite','CapCut']` n'est présent ;
  - chaque outil de `TOOLS` est utilisé par au moins un agent ;
  - les badges de connecteur valent exactement ceux du tableau 4.7 du cadrage (22 officiels, 17 API, 4 communautaires) ;
  - aucun libellé ni prénom n'est « Toi » ;
  - chaque siège est dans sa salle avec une marge de 0,3 ;
  - deux bureaux ne se chevauchent jamais.
- [ ] Vérifier que les tests échouent. Recopier ensuite les valeurs depuis la maquette, avec ces ajustements : l'id `maxime` remplace `Toi` ; les 6 logiciels retirés sont enlevés des fiches de Tom, Enzo, Lou, Sarah, Mila, Théo et Ilan ; « Adrille Rallye (app) » et « Boutique Adrille » deviennent « Adrille Rallye » ; « Planning des rallyes » devient « Google Sheets ».
- [ ] Vérifier que les tests passent, puis commit : `feat(data): pôles, agents, fiches, logiciels`.

### Tâche 4 : logos des logiciels

**Fichiers :** créer `scripts/fetch-logos.mjs` et `public/logos/*.svg`. Test dans `tests/data/logos.test.ts`.

**Interface produite :** `Tool.logo` vaut `"/logos/<id>.svg"` ou `null` (initiales) pour Frame.io, Pennylane, Sendcloud, TestFlight et Adrille Rallye.

- [ ] Écrire le test : pour chaque outil dont `logo` n'est pas nul, le fichier `public/logos/<id>.svg` existe et commence par `<svg`.
- [ ] Écrire le script, avec des versions figées : `simple-icons@16.30.0`, `@iconify-json/logos@1.2.4`, `@iconify-json/devicon` et `@iconify-json/arcticons` (versions figées relevées au moment de l'exécution). Le script écrit des fichiers SVG autonomes. Il ne charge jamais rien depuis un CDN au moment de l'exécution du site.

  Correspondance outil → source, avec la couleur de tuile entre crochets :
  - **`logos:`** sur fond blanc :
    - GitHub `github-icon`, Vercel `vercel-icon`, Supabase `supabase-icon` ;
    - Claude `claude-icon` (Claude Code identique mais sur fond `#1d1d1f`), Claude Console `anthropic-icon` [#f2ead8] ;
    - Notion `notion-icon`, Linear `linear-icon`, Sentry `sentry-icon`, Figma `figma` ;
    - Google Drive `google-drive`, Google Agenda `google-calendar`, Gmail `google-gmail`, Google Maps `google-maps`, Google Analytics `google-analytics` ;
    - WhatsApp `whatsapp-icon`, Telegram `telegram`, Instagram `instagram-icon`, TikTok `tiktok-icon`, YouTube Studio `youtube-icon`, Meta Business Suite `meta-icon`, LinkedIn `linkedin-icon` ;
    - Premiere Pro `adobe-premiere`, Photoshop `adobe-photoshop` ;
    - Hugging Face `hugging-face-icon`, Jupyter `jupyter`, Godot `godot-icon`, Playwright `playwright`, Perplexity `perplexity-icon`.
  - **`devicon:`** sur fond blanc : Canva `canva`.
  - **`arcticons:`**, trait blanc : Qonto `qonto` [#1d1d1b].
  - **`simple-icons`**, tracé blanc sur couleur : Stripe [#635bff], Google Sheets `googlesheets` [#0f9d58], X [#000000], DaVinci Resolve `davinciresolve` [#233a51], OpenRouter [#6467f2], itch.io `itchdotio` [#fa5c5c], Feedly [#2bb24c].
- [ ] Lancer `npm run logos` puis `npm test` : 38 fichiers attendus, test réussi.
- [ ] Commit : `feat: logos embarqués des logiciels`.

### Tâche 5 : construction du monde (murs, mobilier, décor, sol)

**Fichiers :** créer `src/engine/sprites.ts`, `world.ts`, `furniture.ts`, `decor.ts`, `ground.ts`, `car.ts`. Test dans `tests/engine/world.test.ts`.

**Interfaces produites :**
- `sprites.ts` : `Sprite{ canvases:HTMLCanvasElement[]; x:number; y:number; depth:number; frame():number }` et `makeItem(spec):Sprite[]`. Un objet de plus de 1,3 case est découpé en tranches de 1 case, avec un débord de 0,04, selon l'enveloppe convexe de sa boîte. Les contours sont nets (alpha < 120 → 0, sinon 255), sauf pour le verre.
- `world.ts` : `buildWorld(env:{ screenOn(id):boolean; flash(id):string|null; flags:WorldFlags; time():number }):World`, avec `World{ sprites:Sprite[]; staticLayer(mode):HTMLCanvasElement; deskOf(id):Rect; glowPoints:Map<AgentId,[number,number]>; lights:Light[] }`.
- `world.ts` : `wallSegments(room):Segment[]`, une fonction pure testable.
- `ground.ts` : `buildBackground(mode, cw, ch, offX, offY):HTMLCanvasElement` et `groundClip(ctx)`.
- `car.ts` : `makeCar():Sprite` (Mégane orange `#f07a1e`, n°27, « ADRIEN », losange sur le hayon).

- [ ] Écrire les tests :
  - `wallSegments` de la salle `web` saute le segment de porte x∈[35,36] côté bas ;
  - les salles du bas (`veille`, `finance`, `wc`, `print`, `box`, `parking`) ont leur porte en haut, à k = max(1, ⌊w⌋−2) ;
  - les hauteurs des segments valent 14 (verre), 22 (`wc`) et 10 (`parking`) ;
  - `buildWorld` produit un bureau par agent (29), dont les écrans sont visibles pour les orientations N et W.
- [ ] Vérifier que les tests échouent, puis implémenter en suivant le cadrage, sections 4.3 (salles, objets, murs du fond, fenêtres, horloge, porte de garage) et 4.4 (pelouse, trottoir, route, réverbères, lisière, Alpes, ciel en dégradé, nuages lents).
  - Le jsdom des tests n'a pas de canvas 2D. Utiliser le paquet `canvas` en dépendance de dev, ou isoler les fonctions pures et tester uniquement celles-ci.
- [ ] Vérifier que les tests passent, puis commit : `feat(engine): open space, mobilier, décor`.

### Tâche 6 : routage et simulation

**Fichiers :** créer `src/sim/types.ts`, `routing.ts`, `simulation.ts`, `source.ts`. Tests dans `tests/sim/routing.test.ts` et `simulation.test.ts`.

**Interfaces produites :**
```ts
interface AgentState { id:AgentId; x:number; y:number; dir:Facing; pose:'sit'|'stand'|'walk'; state:'desk'|'walk'|'stay'|'away'; hidden:boolean; hold:'mug'|'folder'|'paper'|'cam'|null; bubble:string; activity:string; flashColor:string|null; flashUntil:number }
interface OfficeEvent { at:Date; kind:'work'|'life'; text:string }
interface OfficeSource { start():void; stop():void; step(dt:number):void; agents():readonly AgentState[]; world():WorldFlags & { car:{dx:number; state:'parked'|'out'|'away'|'in'} }; onEvent(cb:(e:OfficeEvent)=>void):()=>void }
function createSimulation(opts:{ random?:()=>number; nameOf:(id:AgentId)=>string }):OfficeSource
function route(from:[number,number], fromLoc:Loc, to:[number,number], toLoc:Loc):[number,number][]
```
Les couloirs sont à y = 7 / 14,5 / 20,75, les allées à x = 0,5 / 18,25 / 29,75 / 47,5. Le trajet passe par l'allée de la salle, sa porte, le couloir, puis la voie verticale la plus proche si l'on change de couloir.

- [ ] Écrire les tests :
  - **route never crosses a wall** : pour 500 paires aléatoires siège ↔ spot, chaque segment du trajet ne coupe aucun segment de paroi (`wallSegments`), sauf dans les ouvertures de porte ;
  - **clamps dt to 0.05 s** : `step(10)` fait avancer un agent d'au plus 2,2 × 0,05 case ;
  - **never more than 9 moving** : sur 600 s simulées (pas de 0,05), on compte au plus 9 agents en `walk` ou `stay` à chaque instant ;
  - **everyone comes home** : après 600 s puis un arrêt des décisions, tous les agents sont `desk` en moins de 60 s ;
  - **rallye cycle** : à T ≈ 8 s, Lucas, Tom et Enzo partent ; la voiture passe par `out` puis `away`, et revient (`in` puis `parked`) après 40 s ; les 3 vidéastes passent chez Nina ; un événement de travail « Nina lance l’outil de tri Adrille Rallye » est émis ;
  - **journal filter** : les événements de pause (café, babyfoot, toilettes…) ont `kind:'life'` ; les passages de dossier, rallyes, ventes et publications ont `kind:'work'` ;
  - **names flow through** : renommer `romain` en « Bastien » via `nameOf` fait apparaître « Bastien » dans les textes d'événements suivants.
- [ ] Vérifier que les tests échouent, puis implémenter. Le contenu des pauses, des flux et du rallye suit le cadrage, section 4.5. L'aléatoire est injectable pour les tests.
- [ ] Vérifier que les tests passent, puis commit : `feat(sim): routage et vie du bureau`.

### Tâche 7 : avatar, rendu et mise à l'échelle

**Fichiers :** créer `src/engine/avatar.ts`, `renderer.ts`, `fit.ts`. Tests dans `tests/engine/avatar.test.ts` et `fit.test.ts`.

**Interfaces produites :**
- `avatar.ts` : `avatarParts(look:Look, dir:Facing, pose, hold):Part[]` (fonction pure) et `drawAvatar(g, parts, X, Y)`. `HAIR_STYLES = ['short','long','bun','pony','curly','bob','bald','cap','beanie']`.
- `fit.ts` : `fitCanvas(W:number, H:number):{ cw:number; ch:number; scale:number; offX:number; offY:number }`, avec un minimum de 1024 × 620.
- `fit.ts` : `modeForHour(h:number):'matin'|'jour'|'soir'|'nuit'`.
- `renderer.ts` : `createRenderer(canvas, world, source, getLook:(id)=>Look, getName:(id)=>string):{ setMode(m|'auto'); setSelected(id|null); setHover(id|null); setToolHighlight(toolId|null); pulseRoom(roomId); hitTest(clientX,clientY):AgentId|null; resize(W,H, fullscreen:boolean); destroy() }`.

- [ ] Écrire les tests :
  - en vue de dos (N et W), `avatarParts` ne contient pas de partie « yeux » ;
  - en position assise, pas de jambes ;
  - `jacket` ajoute une bande blanche ;
  - **fitCanvas fills ultrawide and narrow** : `fitCanvas(3440,1440)` donne `ch` = 620 et `cw` ≥ 1480, `fitCanvas(800,600)` donne `cw` = 1024, et dans les deux cas `cw × scale` vaut W à 1 px près ;
  - `modeForHour` renvoie `nuit` pour 5 et 22, `matin` pour 6 et 9, `jour` pour 10 et 17, `soir` pour 18.
- [ ] Vérifier que les tests échouent, puis implémenter. Ordre de rendu de chaque image :
  1. fond ;
  2. nuages ;
  3. couche statique ;
  4. horloge et porte de garage ouverte si la voiture n'est pas garée ;
  5. sprites, agents, voiture et robot, triés par profondeur `x+y` ;
  6. vapeur et gouttes d'arrosage ;
  7. teinte d'ambiance limitée à `groundClip` ;
  8. halos lumineux en mode `lighter` ;
  9. bulles, étiquettes de survol et de sélection, badges d'outil, salle mise en évidence.
- [ ] Vérifier que les tests passent, puis commit : `feat(engine): avatars, rendu, plein écran`.

### Tâche 8 : base Supabase et règles d'accès

**Fichiers :** créer `supabase/config.toml` (via `supabase init`), `supabase/migrations/0001_qg.sql` et `tests/db/rls.test.ts` (lancé par `npm run test:db`, qui nécessite Docker et `supabase start`).

**Interfaces produites (tables) :**
- `accounts(user_id uuid pk → auth.users, first_name text, wing text check in ('video','dev'), agent_id text unique)` ;
- `agent_overrides(agent_id text pk, wing text not null, name text, look jsonb, updated_by uuid, updated_at timestamptz default now())`, préremplie avec les 29 agents et leur aile ;
- `tool_connections(tool_id text pk, connected boolean not null default false, updated_by uuid, updated_at timestamptz)`.

Règles d'accès :
- tout compte connecté peut lire les trois tables ;
- `agent_overrides.name` n'est modifiable que si `wing` correspond à l'aile du compte ;
- `agent_overrides.look` n'est modifiable que si `agent_id` est celui du compte ;
- `tool_connections` est modifiable en insertion et mise à jour par tout compte connecté.

Une contrainte vérifie la longueur des prénoms (1 à 16), et un index unique porte sur `lower(name)`. Le temps réel est activé sur `agent_overrides` et `tool_connections`.

- [ ] Écrire les tests :
  - **rls: adrien cannot rename dev agent** ;
  - adrien peut renommer `romain` ;
  - maxime ne peut pas modifier le `look` de `adrien` ;
  - deux noms identiques à la casse près sont refusés ;
  - un compte anonyme ne lit rien.

  Les deux comptes de test sont créés par le test via la clé `service_role` locale.
- [ ] Lancer `supabase start` puis `npm run test:db` pour constater l'échec, écrire la migration, puis relancer : tests réussis.
- [ ] Commit : `feat(db): tables, règles d'accès, données initiales`.

### Tâche 9 : connexion, protection et actions serveur

**Fichiers :** créer `src/lib/supabase/server.ts`, `client.ts`, `src/proxy.ts`, `src/app/login/page.tsx`, `LoginForm.tsx`, `src/app/actions.ts` et `src/data/names.ts`. Tests dans `tests/app/names.test.ts`, `proxy.test.ts` et `actions.test.ts`.

**Interfaces produites :**
- `names.ts` : `validateName(name:string, others:string[]):{ ok:true; value:string } | { ok:false; error:string }`. Le nom est nettoyé (espaces en trop) puis comparé à `/^[\p{L}][\p{L} '’-]{0,15}$/u`.
- `actions.ts` (`'use server'`) :
  - `renameAgent(agentId, name)` ;
  - `saveMyLook(look)` ;
  - `setToolConnected(toolId, connected)` ;
  - `signOut()`.

  Les trois premières renvoient `{ ok:true } | { ok:false; error:string; status?:401|403|409 }`.
- `proxy.ts` : `isPublicPath(path)` vaut `true` pour `/login`, `/_next/*`, `/logos/*` et `/favicon.ico`. Toute autre page sans session redirige vers `/login`.

- [ ] Écrire les tests :
  - **rejects emoji and accepts accents** : « Zoé », « Jean-Éric » et « N’Golo » sont acceptés ; « 🚗Max », une chaîne vide, 17 lettres et « léa » quand « Léa » existe déjà sont refusés ;
  - `isPublicPath('/')` vaut `false` ;
  - **redirects to login on 401** : quand une action renvoie `status:401`, l'aide client `handleActionResult` appelle `router.push('/login')`.
- [ ] Vérifier que les tests échouent, puis implémenter.
  - L'écran de connexion reprend le style pixel arrondi : logo QG, champs e-mail et mot de passe, bouton, erreur en français (« Identifiants incorrects »).
  - Variables d'environnement : `NEXT_PUBLIC_SUPABASE_URL` et `NEXT_PUBLIC_SUPABASE_ANON_KEY` dans `.env.example`, sans valeurs.
- [ ] Vérifier que les tests passent et que `npm run build` réussit, puis commit : `feat(auth): connexion à deux comptes et actions`.

### Tâche 10 : magasin du bureau et personnalisations

**Fichiers :** créer `src/office/store.ts` et `customization.ts`. Test dans `tests/office/store.test.ts`.

**Interfaces produites :**
- `customization.ts` : `mergeOverrides(defs:AgentDef[], rows:OverrideRow[]):{ names:Record<AgentId,string>; looks:Record<AgentId,Look> }` (fonction pure) ;
- `customization.ts` : `subscribeRealtime(client, onChange):()=>void` ;
- `store.ts` : `createOfficeStore(init):OfficeStore`, avec :
  - `getName(id)`, `getLook(id)`, `connected:Set<ToolId>` ;
  - `journal():OfficeEvent[]` (40 au plus, travail seulement), `feed():OfficeEvent[]` (3 derniers, tous types) ;
  - `me:{ agentId; wing; firstName }` ;
  - `subscribe(cb)` et `apply(rowChange)`.

- [ ] Écrire les tests :
  - une ligne avec `name:null` garde le prénom par défaut ;
  - un `look` partiel est fusionné champ par champ avec le look par défaut ;
  - `journal()` ignore les événements `life` et coupe à 40 ;
  - `apply` d'un changement de prénom notifie les abonnés.
- [ ] Vérifier que les tests échouent, implémenter, vérifier que les tests passent.
- [ ] Commit : `feat(office): personnalisations partagées`.

### Tâche 11 : interface du bureau

**Fichiers :** créer `src/ui/Office.tsx`, `TopBar.tsx`, `Menus.tsx`, `ToolsBar.tsx`, `Signs.tsx`, `Feed.tsx`, `AgentPanel.tsx`, `ToolPopover.tsx`, `AvatarEditor.tsx` et `ui.css`. Modifier `src/app/page.tsx` : il charge le compte et les lignes côté serveur, puis monte `<Office/>`. Tests dans `tests/ui/*.test.tsx`.

**Interfaces consommées :** renderer (tâche 7), source (tâche 6), store (tâche 10), actions (tâche 9), données et logos (tâches 3 et 4).

- [ ] Écrire les tests RTL, avec un renderer simulé :
  - **TopBar** : logo QG, « Quartier Général », menus Équipe, Pôles et Journal, prénom du compte, bouton « Se déconnecter ». Le texte « Toi » n'apparaît nulle part dans le DOM.
  - **Équipe** liste 29 agents avec un point d'état ; un clic ouvre la fiche.
  - **Pôles** affiche « x/y au poste » ; un clic appelle `pulseRoom`.
  - **Journal** n'affiche aucun événement `life`.
  - **ToolsBar** affiche 43 tuiles, une image pour les 38 outils qui ont un logo et des initiales pour les 5 autres.
  - **ToolPopover** affiche le nom, la catégorie, le badge (« Officiel », « API à brancher » ou « Communautaire »), le bouton « Connecter X », puis « Connexion… » et enfin « ✓ Connecté · Déconnecter » quand l'action réussit. Il liste les utilisateurs de l'outil et appelle `setToolHighlight(toolId)` à l'ouverture et `null` à la fermeture.
  - **AgentPanel** affiche le poste, le job, les compétences, les outils avec leur état, le responsable et l'équipe (« À SA CHARGE · n DIRECTS · m AU TOTAL »). Le crayon de renommage n'est visible que pour les agents de l'aile du compte. **shows error and keeps old name when save is refused** (action renvoyant 403).
  - **AvatarEditor** ne s'ouvre que sur son propre agent. Il propose 9 coiffures, des couleurs de cheveux, de peau, de haut et de bas, et les accessoires. L'aperçu se met à jour à chaque changement, et « Enregistrer » appelle `saveMyLook`.
  - **Signs** affiche une enseigne par salle (24) avec son style : bordures damier, arc-en-ciel et rayures, halo pour `reseaux`, `ia`, `ceo` et `veille`.
- [ ] Vérifier que les tests échouent, puis implémenter.
  - Disposition : barre de nav en haut à gauche, barre d'outils au centre, horloge à droite, fiche à droite (`top: 74px`), journal de bulles en bas à gauche, sélecteur d'ambiance et bouton plein écran. Le plein écran s'applique au conteneur et appelle `renderer.resize(innerWidth, innerHeight, true)`.
  - Les enseignes sont positionnées en `(world + off) × scale`.
- [ ] Vérifier que les tests passent. Lancer ensuite `npm run dev` et vérifier à la main, connecté sur un Supabase local :
  - le rendu correspond à la maquette ;
  - le plein écran remplit l'écran ;
  - un renommage s'affiche partout ;
  - l'avatar se met à jour ;
  - avec deux navigateurs connectés aux deux comptes, la modification faite dans l'un apparaît dans l'autre sans recharger.
- [ ] Commit : `feat(ui): QG interactif`.

### Tâche 12 : mise en ligne sur Vercel et vérification finale

**Fichiers :** créer `playwright.config.ts`, `e2e/smoke.spec.ts` et un court `README.md` (lancer, tester, déployer, créer les comptes).

- [ ] Écrire le test Playwright `e2e/smoke.spec.ts` :
  - `/` sans session redirige vers `/login` ;
  - la page de connexion contient la balise `<meta name="robots" content="noindex, nofollow">` ;
  - avec les comptes de test du Supabase local (`E2E_EMAIL` / `E2E_PASSWORD`), la connexion affiche un canvas, sans erreur dans la console pendant 10 s ;
  - un clic sur une tuile d'outil ouvre la fenêtre de l'outil.
- [ ] Lancer `npm run test:e2e` contre `npm run dev` avec le Supabase local : tests réussis.
- [ ] Mise en ligne. Ces étapes sont faites **par Maxime**, guidé, car elles touchent ses comptes :
  1. créer le projet Supabase et appliquer la migration (`supabase db push`) ;
  2. désactiver les inscriptions ;
  3. créer les comptes de Maxime et d'Adrien dans le tableau de bord, puis leurs lignes `accounts` (`maxime`/`dev`, `adrien`/`video`) ;
  4. créer le projet Vercel, lié au dépôt GitHub ou via la CLI, avec les deux variables d'environnement.
- [ ] Sur l'URL Vercel, vérifier à la main : connexion des deux comptes, rendu, plein écran, renommage, avatar et connexion factice d'un outil.
- [ ] Commit : `chore: tests e2e et guide de déploiement`.

---

## Relecture du plan contre le cadrage

- **Couverture** :
  - 4.1 et 4.2 → tâche 3 ;
  - 4.3 et 4.4 → tâche 5 ;
  - 4.5 → tâche 6 ;
  - 4.6 → tâches 7 et 11 ;
  - 4.7 → tâches 3, 4 et 11 ;
  - connexion, comptes, avatar et prénoms → tâches 8 à 11 ;
  - Vercel et `noindex` → tâches 1, 9 et 12 ;
  - interface `OfficeSource` remplaçable → tâche 6 ;
  - « jamais Toi » → tâches 3 et 11.
- **Cohérence des noms** : `OfficeSource`, `createRenderer`, `fitCanvas`, `modeForHour`, `validateName`, `renameAgent`, `saveMyLook`, `setToolConnected` et `mergeOverrides` sont définis une seule fois et réutilisés à l'identique.
- **Hors périmètre (v1)** : pilotage des agents, son, mobile, plus de deux comptes.
