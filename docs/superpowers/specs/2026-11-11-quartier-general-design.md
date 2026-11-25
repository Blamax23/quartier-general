# Quartier Général : document de cadrage

*11 novembre 2026. Maquette validée : `assets/maquette-v5.html` (prototype jetable, à ouvrir dans un navigateur). Elle ne montre pas encore les décisions prises après validation : connexion, avatar, prénoms, retrait de 6 logiciels, « Maxime » à la place de « Toi ». En cas de différence, ce document fait foi.*

## 1. L'idée et le pourquoi

Quartier Général (QG) est une carte vivante de l'équipe d'agents IA de l'entreprise : un open space en pixel art isométrique où chaque pôle a sa salle et chaque agent est un petit personnage. On voit qui travaille sur quoi, quel outil il utilise et qui passe le relais à qui.

Deux usages, dans cet ordre :

1. **Le coup d'œil du CEO.** Le CEO ouvre l'écran le matin au lever ou le soir en rentrant du travail. Quand il y a du travail, il voit ses agents se coordonner. Quand il n'y en a pas, le bureau doit rester vivant : pauses, café, babyfoot.
2. **La vidéo.** L'écran doit être beau et vivant à filmer, d'abord sur un **écran large d'ordinateur**. Le format vertical (TikTok, Reels) n'est pas une priorité.

Références d'inspiration, pour les idées uniquement : *Agents Office v3* d'AJ Sahni et la vidéo TikTok « Quartier Général » d'Anthony Quinchon (open space en pixel art façon Habbo).

## 2. Objectifs, non-objectifs, anti-objectifs

**Objectifs**
- Un open space isométrique en pixel art, chaleureux et lisible, qui tient sur un écran 16:9 et occupe **tout l'écran** en plein écran.
- Un bureau qui vit tout seul : allers-retours, gestes de bureau, passages de dossiers, rallye, ventes, publications.
- Une fiche complète pour chaque agent : job, compétences, outils, responsable, équipe.
- Une barre des logiciels de l'entreprise avec une connexion **factice** et la liste des agents qui utilisent chaque logiciel.

**Non-objectifs (pour cette version)**
- Brancher de vrais agents IA ou de vrais outils. Tout est **simulé**, mais la simulation doit pouvoir être remplacée plus tard par de vraies données sans refaire le rendu.
- Le format vertical téléphone.
- Plus de deux comptes, des rôles ou l'invitation d'autres personnes.
- **Le pilotage des agents** (leur donner des missions depuis l'écran) est prévu **plus tard**, pas en v1. La v1 doit cependant le rendre possible : la simulation passe par une interface remplaçable (voir la section 5).
- Le son.

**Anti-objectifs (ce serait un échec même si ça marche)**
- **Reprendre une seule ligne de code de quelqu'un d'autre.** C'est une règle ferme du brief : on reprend les idées, jamais le code. C'est valable pour les références comme pour le code de la maquette jetable, qui sert de référence visuelle et non de base de code.
- Copier l'apparence d'un jeu existant (Habbo) : personnages, meubles ou sprites repris. Le style s'en inspire, mais tout est dessiné de zéro.
- Un décor qui donne le tournis (bandes, répétitions, moiré) ou qui écrase l'open space.
- Des enseignes illisibles ou cachées par le décor.
- Un journal pollué par les pauses.

## 3. Contraintes

- **Langue** : interface, textes et contenus entièrement en français.
- **Style** : pixel art isométrique, pixels nets (rendu basse résolution agrandi sans lissage), mais **un peu arrondi** (têtes, épaules, bulles et cartes aux coins arrondis).
- **Lumière** : l'ambiance suit l'heure réelle par défaut (matin, journée, soir, nuit), avec un sélecteur manuel.
- **Plein écran** : le rendu remplit tout l'écran, quel que soit son format. Les pixels restent nets à ×2 sur un écran 1080p.
- **Logos** : les vrais logos des logiciels, pris dans des bibliothèques libres (Simple Icons, Iconify). C'est un usage interne, pas une revendication de partenariat.
- **Hébergement** : en ligne sur **Vercel**, pour l'ouvrir de n'importe où et le montrer. Le site doit aussi tourner en local pendant le développement.
- **Accès protégé** : il faut **se connecter** pour voir l'open space. Il existe exactement **deux comptes** : Maxime (CEO dev) et Adrien (CEO vidéo). Il n'y a pas d'inscription publique : les deux comptes sont créés à la main. Sans connexion, on ne voit qu'un écran de connexion aux couleurs du QG. La page n'est pas référencée (`noindex`).
- **Données partagées** : les deux comptes voient **le même open space**. Leurs personnalisations (apparences, prénoms, connexions d'outils) sont enregistrées côté serveur et visibles par l'autre, sur n'importe quel appareil.

## 4. Ce qui est décidé

### 4.1 L'entreprise : deux ailes

**Aile vidéo, dirigée par Adrien (CEO vidéo).** L'équipe va filmer les rallyes, rentre avec les rushes, les trie, vend les vidéos aux pilotes, monte les vidéos vendues et les best-of, publie sur les réseaux et tient la compta des ventes.

**Aile développement, dirigée par le CEO (« Toi »).** Elle compte 7 pôles, issus de l'analyse des 20 projets de `~/Documents/Projets` : Adrille Rallye, WosSneakers, AgentBTP, AgentSki, LLM et MySoul, Pax Historia, Échappée, Calque, DLP, Portfolio…

Au centre se trouvent les **espaces communs** : café, cuisine, détente, toilettes, imprimante, box d'appel. Le **parking**, dans l'aile vidéo, accueille la Renault Mégane.

Pont entre les deux ailes : **Adrille Rallye**. L'aile dev fabrique l'outil qui trie les vidéos filmées par l'aile vidéo. À l'écran, Nina (Dérush) lance l'outil de tri et signale les erreurs de lecture au Studio Web.

### 4.2 Pôles, agents et organigramme (29 agents)

| Aile | Pôle | Agents (poste) | Responsable |
|---|---|---|---|
| Vidéo | Direction | **Adrien** (CEO vidéo) | — |
| Vidéo | Terrain | **Lucas** (chef vidéaste), Tom (vidéaste), Enzo (vidéaste & drone) | Adrien → Lucas |
| Vidéo | Dérush | **Nina** (dérush & tri) | Adrien |
| Vidéo | Ventes pilotes | **Romain** (ventes) | Adrien |
| Vidéo | Compta | **Marc** (comptable vidéo) | Adrien |
| Vidéo | Montage | **Yanis** (chef monteur), Lou (monteuse) | Adrien → Yanis |
| Vidéo | Réseaux | **Chloé** (YouTube), Sarah (Insta/TikTok) | Adrien → Chloé |
| Dev | Direction | **Maxime** (CEO) | — |
| Dev | Direction technique | **Victor** (CTO) | Maxime |
| Dev | Marketing | **Camille** (CMO) | Maxime |
| Dev | Studio Web | **Léa** (lead), Hugo (back-end), Inès (front-end) | Victor → Léa |
| Dev | Labo IA | **Noah** (lead), Sacha (données) | Victor → Noah |
| Dev | Atelier Jeux | **Jules** (lead), Mila (jeux & narration) | Victor → Jules |
| Dev | Tests | **Ana** (lead), Malo (testeur) | Victor → Ana |
| Dev | Design | **Clara** (lead), Théo (illustrateur) | Camille → Clara |
| Dev | Veille | **Zoé** (lead), Ilan (concurrence) | Camille → Zoé |
| Dev | Finance | **Paul** (lead), Jade (finance opérationnelle) | Maxime → Paul |

**On n'affiche jamais « Toi »** : partout (plan, fiches, menus, journal, légende), on affiche le prénom. Les ailes s'intitulent « Vidéo · Adrien » et « Dev · Maxime ».

Le contenu exact de chaque fiche est fixé dans la maquette, dans l'objet `PROF` : intitulé du poste, description du job, compétences, outils, responsable et équipe directe. Le builder le reprend comme **données**. Les prénoms, intitulés et outils sont des propositions modifiables par le CEO : ils doivent vivre dans un seul fichier de configuration, pas dans le code de rendu.

### 4.3 Le plan de l'open space

- Une grille de 48 × 26 cases. L'aile vidéo est à gauche, les espaces communs au centre, l'aile dev à droite. Les salles sont séparées par des couloirs à y≈7, y≈14,5 et y≈20,75, et des allées verticales à x≈0,5, 18,25, 29,75 et 47,5. Les coordonnées exactes des salles sont dans la maquette (`ROOMS`).
- **Parois en verre basses** (environ la moitié de la hauteur d'un personnage), avec montants alu et reflets. Les toilettes ont des parois opaques. Le parking a un muret bas.
- Chaque salle a une porte côté couloir. Les agents circulent par les portes, les allées et les couloirs, sans traverser les parois.
- **Bureaux réalistes** : orientations variées (face au mur, face à face en îlot, de côté, bureau de direction tourné vers la porte). Selon l'orientation, on voit l'écran allumé ou le visage de l'agent. Les écrans affichent un contenu propre au pôle : code, timeline vidéo, tableur, graphique, jeu, etc.
- **Chaque salle a des objets reconnaissables**, par exemple :
  - Adrien : mur d'écrans avec le calendrier des rallyes, trophées, drapeau à damier ;
  - Terrain : étagère à caméras, trépied, carte du parcours ;
  - Dérush : baie de disques qui clignote ;
  - Ventes : tableau des pilotes ;
  - Compta : coffre et classeurs ;
  - Montage : écran de visionnage, canapé ;
  - Réseaux : ring light, néon LIVE ;
  - Labo IA : baies GPU ;
  - Atelier Jeux : borne d'arcade ;
  - Design : chevalet, nuancier ;
  - Tests : canard de débogage, compteur « 0 BUG » ;
  - Veille : télescope ;
  - Bureau du CEO : globe, bibliothèque, coin salon ;
  - Cuisine : sol en damier, frigo, micro-ondes, évier.
- **Murs du fond** avec fenêtres (le ciel suit l'heure), affiche « Adrille Rallye », horloge murale à l'heure réelle et porte de garage côté parking.

### 4.4 Le décor autour

Le décor doit être calme et l'open space bien posé dans le paysage, sans effet d'île qui flotte :
- une pelouse qui sort de l'écran, un trottoir, une route avec marquage au sol devant le bâtiment, des réverbères et des arbres en bordure ;
- au fond, une lisière de forêt puis deux chaînes d'Alpes douces et enneigées ;
- un ciel en dégradé lisse, avec soleil, nuages lents, ou lune et étoiles la nuit.

La teinte de l'ambiance s'applique au sol et au bâtiment, pas au ciel.

### 4.5 La vie du bureau (simulée)

**Gestes de bureau** :
- coin café : café avec vapeur, discussion devant la machine, fontaine à eau, café debout ;
- cuisine : frigo (lumière quand il est ouvert), micro-ondes, vaisselle, repas à table ;
- détente : babyfoot à deux, canapé, télé ;
- toilettes avec voyant libre/occupé, l'agent disparaît pendant qu'il y est ;
- imprimante (feuille qui sort), box d'appel ;
- arrosage des plantes ;
- robot aspirateur dans le couloir.

**Gestes de travail** :
- **Passages de dossier** : un agent marche jusqu'au bureau d'un collègue avec un dossier. L'écran du receveur s'allume alors de la couleur de l'expéditeur. Les flux sont réalistes, par exemple Nina → Romain « rushes triés », Romain → Yanis « vendue ! montage de la n°27 », Léa → Ana « à tester », Ana → Hugo « bug trouvé au paiement ». La liste complète est dans `FLOWS` de la maquette.
- **Rallye** :
  1. Lucas, Tom et Enzo prennent leurs sacs caméra et montent dans la **Renault Mégane** orange (n°27, « ADRIEN » sur le flanc, losange sur le hayon).
  2. La porte de garage s'ouvre et la voiture sort ; une étiquette « EN RALLYE · MONT-BLANC » s'affiche.
  3. Elle revient en marche arrière et les trois vidéastes déposent les cartes SD chez Nina, qui lance l'outil de tri.
- **Publication** : Chloé publie le best-of et une bulle « Best-of en ligne ! » apparaît.
- **Demande de fonctionnalité de l'aile vidéo** (règle du 12 novembre 2026) : quand l'aile vidéo veut un développement, la demande passe **toujours par Maxime**. Adrien apporte la demande à Maxime, Maxime la confie à Victor (CTO), et Victor la donne au lead concerné (Léa, Noah ou Jules). Aucun agent de l'aile vidéo ne confie directement du travail à l'aile dev : Nina signale les erreurs de l'outil de tri à Adrien, pas à Léa. En v2 (vrais agents), la même règle s'appliquera aux missions créées depuis le compte d'Adrien.

**Ce que portent les agents** : un mug au retour du café, un dossier, une feuille, un sac caméra. Des bulles arrondies au-dessus des têtes affichent des émojis ou du texte court.

**Rythme** : jamais plus d'environ 9 agents en mouvement à la fois. Le bureau doit avoir l'air de travailler.

### 4.6 L'interface autour du plan

- **Barre de navigation (en haut à gauche)** : logo du QG en pixel art (carré arrondi mi-orange vidéo, mi-bleu dev, « QG »), « Quartier Général », puis trois menus :
  - **Équipe** : agents par aile avec un point d'état (vert au poste, orange en déplacement, gris en rallye). Un clic ouvre la fiche.
  - **Pôles** : chaque pôle avec « x/y au poste », plus les espaces communs. Un clic fait clignoter la salle et son enseigne.
  - **Journal** : les 40 derniers événements **liés au travail uniquement**, à savoir passages de dossiers, ventes, rallyes, tri, publications et connexions d'outils. Les pauses restent visibles dans les bulles en bas à gauche, mais n'y entrent pas.
- **Barre des logiciels (en haut au centre)** : tous les logiciels connectables utilisés par au moins un agent (34, voir 4.7), en tuiles avec leur vrai logo, que l'on fait défiler.
  - Un clic ouvre une fenêtre avec le logo, le nom, la catégorie, l'état et un bouton **Connecter** factice (« Connexion… » puis « Connecté ✓ », et l'inverse pour déconnecter). La fenêtre précise que c'est une démo.
  - Elle liste les **agents qui l'utilisent**, chacun cliquable vers sa fiche. Le logo flotte aussi au-dessus de leur tête dans l'open space.
  - L'état « connecté » est mémorisé.
  - La fenêtre affiche aussi le badge du type de connecteur : Officiel, API à brancher ou Communautaire.
  - 3 logiciels sans logo libre (Frame.io, Sendcloud, Adrille Rallye) gardent une tuile à initiales, en attendant leurs vrais fichiers.
- **Horloge (en haut à droite)** : heure réelle, nombre d'agents, nombre au poste, nombre en rallye.
- **Enseignes** : badges flottants au-dessus de chaque salle, placés par-dessus le décor et nets à toutes les tailles. Chacune a son style : icône pixel, couleurs, bordure (damier pour Terrain, arc-en-ciel pour Design, rayures de chantier pour Tests, halo néon pour Réseaux, Labo IA, CEO et Veille).
- **Fiche agent** (panneau à droite, au clic sur un agent) :
  - avatar, nom, poste, pastille aile et pôle ;
  - activité en direct ;
  - son job ;
  - compétences ;
  - outils, avec leur logo et l'état « Connecté » ou « À connecter », cliquables vers la fenêtre de l'outil ;
  - responsable (cliquable) ;
  - équipe directe et nombre total d'agents sous sa responsabilité (cliquables).
- **Écran de connexion** : logo du QG, identifiant et mot de passe, même style pixel arrondi que le reste. Un bouton de déconnexion se trouve dans la barre de navigation, avec le prénom du compte connecté.
- **Mon avatar** : chaque compte choisit l'apparence de **son propre agent** (Maxime pour Maxime, Adrien pour Adrien) dans un panneau d'édition avec aperçu en direct. On peut y régler :
  - la coiffure (courte, longue, chignon, queue-de-cheval, bouclée, carré, chauve, casquette, bonnet) ;
  - la couleur des cheveux et de la peau ;
  - la couleur du haut et du bas ;
  - les accessoires (lunettes, barbe, casque audio, cravate, veste de rallye, sweat).
  
  Le changement apparaît aussitôt dans l'open space, pour les deux comptes.
- **Renommer les agents** : chaque compte peut modifier les prénoms des agents **de son aile**, depuis la fiche (crayon à côté du prénom) ou depuis le menu Équipe. Le nouveau prénom s'affiche partout : plan, fiches, menus, journal, bulles. Un prénom ne peut pas être vide ni déjà pris par un autre agent.
- **Survol d'un agent** : son prénom en étiquette. Une **sélection** affiche une étiquette jaune et une flèche.
- **Sélecteur d'ambiance** (Auto, Matin, Journée, Soir, Nuit) et **bouton plein écran**.

### 4.7 Les logiciels et leurs connecteurs

**Règle** : un logiciel n'apparaît dans le QG que s'il peut être piloté par un agent. Nous avons vérifié ce point en novembre 2026.

**Retirés**, car aucun connecteur utilisable n'existe : WeTransfer (API fermée depuis 2022), DJI Fly, Google Alerts, Ren'Py, Aseprite et CapCut.

**Règle de coût (12 novembre 2026)** : seulement des connecteurs gratuits, ou des logiciels déjà payés. Les exceptions acceptées sont Premiere Pro et Photoshop (abonnement Adobe d'Adrien) et OpenRouter (payé à l'usage, peu cher).

**Retirés aussi**, parce que payants : Perplexity, Feedly, X, Canva, DaVinci Resolve (le connecteur exige la version Studio), Pennylane, Claude Console, Qonto et TestFlight. Les agents concernés passent à :
- la recherche web de Claude Code pour la veille (Zoé, Ilan) ;
- Google Sheets pour la compta et la finance (Marc, Paul, Jade) ;
- Photoshop pour les miniatures (Chloé).

Il reste **34 logiciels**.

Chaque logiciel porte un **type de connecteur**, affiché dans sa fenêtre sous forme de badge :

| Type | Logiciels |
|---|---|
| **Officiel** | GitHub, Vercel, Supabase, Stripe, Notion, Linear, Sentry, Figma (très peu d'appels avec l'offre gratuite), Gmail, Google Drive, Google Sheets, Google Agenda, Google Analytics, Hugging Face, Playwright, Frame.io (bêta), Claude, Claude Code |
| **API à brancher** | Sendcloud (offre gratuite, accès API à vérifier), Telegram, WhatsApp (Business : payant si l'on écrit en premier), Instagram, Meta Business Suite, YouTube Studio, TikTok, LinkedIn (accès restreint), Google Maps (crédit gratuit, carte bancaire exigée), OpenRouter, itch.io, Adrille Rallye (appli maison) |
| **Communautaire, sur le poste** | Premiere Pro, Photoshop (logiciels Adobe installés, sur la machine d'Adrien), Godot, Jupyter |

Ce classement est une photo de novembre 2026. Il sera revérifié outil par outil au moment du vrai branchement. Il vit dans la configuration des logiciels, pas dans le code.

## 5. Ce qui est laissé au builder

- Le choix du langage, du moteur de rendu et de l'outillage. La maquette utilise un canvas 2D basse résolution (960 × 540 pour la scène, agrandi sans lissage) et des widgets HTML par-dessus. C'est une piste qui marche, pas une obligation.
- L'organisation du code, à condition de respecter trois séparations :
  - **données** (agents, pôles, outils, flux de travail, textes) dans des fichiers de configuration ;
  - **simulation** (qui fait quoi, quand) derrière une interface qu'une vraie source d'événements pourra remplacer plus tard ;
  - **rendu**.
- Le dessin exact des sprites et du mobilier, tant que l'esprit de la maquette est respecté.
- Les tests : au minimum, une vérification automatique que la simulation ne bloque jamais un agent (tous rentrent à leur bureau), et qu'aucun texte français n'est tronqué dans la fiche.
- Le choix du service d'authentification et de stockage. Piste recommandée : **Supabase**, avec Auth par e-mail et mot de passe, inscriptions désactivées, et une base Postgres avec des règles d'accès par ligne. Supabase est déjà utilisé dans Adrille Rallye et se branche bien sur Vercel. Les mots de passe ne doivent jamais apparaître dans le code ni dans le dépôt.
- Navigateurs cibles : Chrome et Safari récents sur ordinateur. Pas de version mobile à prévoir.
- La mise en place du dépôt git (le dossier `Company` n'en est pas encore un) et la méthode de déploiement sur Vercel : intégration GitHub ou CLI. Les logos doivent être embarqués dans le projet, pas chargés depuis un CDN à l'exécution.

## 6. Questions ouvertes pour le CEO

Aucune. Tout est tranché : en ligne sur Vercel avec connexion obligatoire, et retrait des logiciels sans connecteur (voir 4.7).

## 7. Choix faits par Claude, à vérifier

- Prénoms, intitulés de poste, rattachements et outils de chaque agent. Les outils de l'aile vidéo (Premiere Pro, YouTube Studio, Frame.io…) sont des hypothèses plausibles.
- Veille rattachée à la CMO, Finance rattachée directement au CEO.
- Compta vidéo (Marc) et Finance dev (Paul, Jade) restent séparées.
- Logos pris dans Simple Icons et Iconify ; tuiles à initiales pour les 3 logiciels sans logo libre.
- Décor alpin (Mont-Blanc), en clin d'œil aux rallyes et à AgentSki.
- Le prénom du CEO dev est Maxime (renommable comme les autres).
- Chaque compte renomme seulement les agents de son aile ; les deux voient tout le bureau.
- Pas de son en v1.
- Chrome et Safari sur ordinateur comme cibles.
- Supabase pour les comptes et le stockage partagé.
