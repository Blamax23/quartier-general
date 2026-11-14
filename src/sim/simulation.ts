import { AGENTS, type AgentDef, type AgentId } from '@/data/agents';
import { FEATURE_REQUESTS, FLOWS } from '@/data/flows';
import type { RoomId } from '@/data/rooms';
import { SPOTS, type Spot } from '@/data/spots';
import { CAR } from '@/engine/car';
import { CAR_SIDE, ninaDrop, route, standNear } from './routing';
import type { AgentState, CarView, Loc, OfficeEvent, OfficeSource, OfficeWorld, Pt } from './types';

/* ================= Réglages ================= */

/** Vitesse de marche, en cases par seconde. */
export const WALK_SPEED = 2.2;
/** Pas de temps maximal d'un appel à step(), en secondes. */
export const MAX_DT = 0.05;
/** Jamais plus de 9 agents hors de leur poste. */
export const MAX_MOVING = 9;
/** Une décision par seconde. */
const DECISION_EVERY = 1;
const FIRST_RALLY = 7;
const RALLY_GAP: [number, number] = [60, 80];
/** Durée pendant laquelle la Mégane reste hors champ. */
export const RALLY_AWAY = 40;
const CAR_OUT_SPEED = 3.2;
const CAR_IN_SPEED = 2.2;
/** Avant un rallye, l'équipe ne part plus en pause (une pause dure moins de 45 s). */
const CREW_LOCK = 45;
const CREW: readonly AgentId[] = ['lucas', 'tom', 'enzo'];
const SORTER: AgentId = 'nina';
const SD_FLASH = '#ffb347';
/** Le passage de dossier que Chloé publie ensuite. */
const BEST_OF: readonly [AgentId, AgentId] = ['yanis', 'chloe'];

/* ================= Types internes ================= */

interface Actor {
  def: AgentDef;
  /** Vue publique, modifiée en place. */
  s: AgentState;
  loc: Loc;
  path: Pt[];
  nextLoc: Loc;
  onArrive: (() => void) | null;
  /** Pas de nouvelle activité avant cet instant (Infinity : réservé). */
  busyUntil: number;
  bubbleUntil: number;
  spot: Spot | null;
}

interface Timer {
  t: number;
  seq: number;
  f: () => void;
}

export interface SimulationOptions {
  /** Aléatoire injectable (Math.random par défaut). */
  random?: () => number;
  /** Prénom courant d'un agent, relu à chaque événement. */
  nameOf: (id: AgentId) => string;
  /** Couleur du haut d'un agent (pour le clignotement d'écran) ; le look par défaut sinon. */
  shirtOf?: (id: AgentId) => string;
  /** Horloge des événements (new Date() par défaut). */
  now?: () => Date;
  /** Demandes de fonctionnalité simulées (Adrien → Maxime → Victor → lead) ; true par défaut. */
  fakeFeatureRequests?: boolean;
}

/** Un passage de dossier : donneur, receveur, texte. */
export type ChainStep = [giver: AgentId, receiver: AgentId, text: string];

export interface Simulation extends OfficeSource {
  /** Temps de simulation écoulé, en secondes (référence de flashUntil). */
  time(): number;
  /**
   * Met une chaîne de passages en file ; elle est jouée dès qu'aucune autre chaîne
   * (réelle ou simulée) n'est en cours, et seulement quand la simulation tourne.
   */
  playChain(steps: ChainStep[]): void;
}

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const at = (room: RoomId): Loc => ({ room, ap: null });

function facingTo(dx: number, dy: number): AgentState['dir'] {
  return Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'E' : 'W') : dy > 0 ? 'S' : 'N';
}

/* ================= Simulation ================= */

export function createSimulation(opts: SimulationOptions): Simulation {
  const random = opts.random ?? Math.random;
  const nameOf = opts.nameOf;
  const now = opts.now ?? (() => new Date());
  const fakeRequests = opts.fakeFeatureRequests ?? true;
  const defaultShirt = new Map(AGENTS.map((a) => [a.id, a.look.shirt]));
  const shirtOf = opts.shirtOf ?? ((id: AgentId) => defaultShirt.get(id)!);
  const rnd = (a: number, b: number) => a + random() * (b - a);
  const pick = <T>(xs: readonly T[]): T => xs[Math.min(xs.length - 1, Math.floor(random() * xs.length))];

  let T = 0;
  let running = false;
  let acc = 0;
  let seq = 0;
  const timers: Timer[] = [];
  const listeners = new Set<(e: OfficeEvent) => void>();
  const occupied = new Map<Spot, Actor>();
  const car: CarView = { dx: 0, state: 'parked' };
  let awayUntil = 0;
  let onParked: (() => void) | null = null;
  const flags = { cafe: false, micro: false, print: false, frigo: false, wc: false, away: false };
  const rally = { active: false, nextAt: FIRST_RALLY, boarded: 0, dropped: 0, home: 0, wentAway: false };

  const homeLoc = (d: AgentDef): Loc => ({ room: d.room, ap: d.seat.approach ?? null });
  const actors: Actor[] = AGENTS.map((def) => ({
    def,
    s: {
      id: def.id, x: def.seat.x, y: def.seat.y, dir: def.seat.facing, pose: 'sit', state: 'desk',
      hidden: false, hold: null, bubble: '', activity: 'Au poste', flashColor: null, flashUntil: 0, watering: false,
    },
    loc: homeLoc(def),
    path: [],
    nextLoc: homeLoc(def),
    onArrive: null,
    busyUntil: rnd(2, 10),
    bubbleUntil: 0,
    spot: null,
  }));
  const byId = new Map(actors.map((a) => [a.def.id, a]));
  const A = (id: AgentId) => byId.get(id)!;
  const crew = CREW.map(A);
  const views: readonly AgentState[] = actors.map((a) => a.s);
  const name = (a: Actor) => nameOf(a.def.id);

  /* ---- outils ---- */

  function later(s: number, f: () => void) {
    const t = T + s;
    const timer = { t, seq: seq++, f };
    let i = timers.length;
    while (i > 0 && timers[i - 1].t > t) i--;
    timers.splice(i, 0, timer);
  }

  function emit(kind: OfficeEvent['kind'], text: string) {
    const e: OfficeEvent = { at: now(), kind, text };
    for (const cb of [...listeners]) cb(e);
  }

  function say(a: Actor, text: string, s: number) {
    a.s.bubble = text;
    a.bubbleUntil = T + s;
  }

  function flash(a: Actor, color: string, s: number) {
    a.s.flashColor = color;
    a.s.flashUntil = T + s;
  }

  function goTo(a: Actor, dest: Pt, loc: Loc, onArrive: () => void) {
    a.path = route([a.s.x, a.s.y], a.loc, dest, loc);
    a.s.state = 'walk';
    a.s.pose = 'walk';
    a.nextLoc = loc;
    a.onArrive = onArrive;
  }

  function atDesk(a: Actor) {
    const { seat } = a.def;
    Object.assign(a.s, {
      state: 'desk', pose: 'sit', x: seat.x, y: seat.y, dir: seat.facing, hidden: false, hold: null,
      activity: 'Au poste', watering: false,
    } satisfies Partial<AgentState>);
    a.loc = homeLoc(a.def);
    a.busyUntil = T + rnd(5, 14);
    a.spot = null;
  }

  function goHome(a: Actor, then?: () => void) {
    a.s.activity = 'Retourne à son poste';
    goTo(a, [a.def.seat.x, a.def.seat.y], homeLoc(a.def), () => {
      atDesk(a);
      then?.();
    });
  }

  function stay(a: Actor, pose: 'sit' | 'stand', dir: AgentState['dir']) {
    a.s.state = 'stay';
    a.s.pose = pose;
    a.s.dir = dir;
  }

  const isCrew = (a: Actor) => CREW.includes(a.def.id);
  function locked(a: Actor): boolean {
    if (isCrew(a)) return rally.active || T >= rally.nextAt - CREW_LOCK;
    return a.def.id === SORTER && rally.active;
  }
  const free = (a: Actor) => a.s.state === 'desk' && T > a.busyUntil && !locked(a);

  /* ---- pauses ---- */

  function errand(a: Actor) {
    const spots = SPOTS.filter((s) => !occupied.has(s));
    if (!spots.length) return;
    const s = pick(spots);
    occupied.set(s, a);
    a.busyUntil = Infinity;
    emit('life', `${name(a)} ${s.txt}`);
    a.s.activity = capitalize(s.txt);
    goTo(a, s.p, at(s.room), () => {
      stay(a, s.sit ? 'sit' : 'stand', s.facing);
      a.spot = s;
      a.s.hidden = !!s.hide;
      a.s.watering = !!s.water;
      if (s.emoji) say(a, s.emoji, 4);
      later(rnd(4, 9), () => {
        occupied.delete(s);
        a.spot = null;
        a.s.hidden = false;
        a.s.watering = false;
        a.s.hold = s.hold ?? null;
        goHome(a);
      });
    });
  }

  /* ---- passages de dossier ---- */

  /** Un agent apporte un dossier à un collègue ; `then` est appelé quand le destinataire l'a reçu. */
  function deliver(gid: AgentId, rid: AgentId, text: string, then?: () => void) {
    const g = A(gid);
    const r = A(rid);
    g.busyUntil = Infinity;
    r.busyUntil = Infinity;
    g.s.hold = 'folder';
    emit('work', `${name(g)} → ${name(r)} : ${text}`);
    g.s.activity = `Apporte à ${name(r)} : ${text}`;
    say(g, text.startsWith('💰') ? '💰 Vendu !' : '📁', 2.5);
    goTo(g, standNear(rid), at(r.def.room), () => {
      stay(g, 'stand', facingTo(r.s.x - g.s.x, r.s.y - g.s.y));
      g.s.hold = null;
      flash(r, shirtOf(gid), 7);
      say(r, '👍', 2.2);
      if (gid === BEST_OF[0] && rid === BEST_OF[1])
        later(4, () => {
          say(r, '▶ Best-of en ligne !', 3.5);
          emit('work', `${name(r)} publie le best-of sur YouTube`);
        });
      later(2.2, () => {
        r.busyUntil = then ? Infinity : T + rnd(3, 8);
        goHome(g);
        then?.();
      });
    });
  }

  function handoff() {
    const ok = FLOWS.filter(([g, r]) => free(A(g)) && free(A(r)));
    if (!ok.length) return;
    const [gid, rid, text] = pick(ok);
    deliver(gid, rid, text);
  }

  /* ---- demande de fonctionnalité : Adrien → Maxime → CTO → lead ---- */

  /** Une seule chaîne à la fois, simulée ou réelle. */
  let requestActive = false;
  /** Chaînes réelles en attente, jouées dans l'ordre d'arrivée. */
  const chains: ChainStep[][] = [];

  /**
   * Lance le passage suivant dès que le destinataire est libre (l'émetteur, lui, attend à son bureau).
   * `real` : chaîne venue de playChain ; arrêtée par stop(), ses passages restants retournent en tête de file.
   */
  function relay(steps: ChainStep[], i: number, real = false) {
    const [gid, rid, text] = steps[i] ?? [];
    const g = gid && A(gid);
    // fin de la chaîne, ou simulation arrêtée : on libère l'agent qui tenait la demande
    if (!g || !rid || !running) {
      if (i > 0) A(steps[i - 1][1]).busyUntil = T + rnd(3, 8);
      if (real && g && rid) chains.unshift(steps.slice(i));
      requestActive = false;
      return;
    }
    const r = A(rid);
    if (g.s.state !== 'desk' || !free(r) || locked(g) || atCapacity()) {
      later(1.5, () => relay(steps, i, real));
      return;
    }
    deliver(gid, rid, text, () => {
      // le destinataire prend le temps de lire avant de transmettre
      later(rnd(2, 4), () => relay(steps, i + 1, real));
    });
  }

  /** Démarre la prochaine chaîne réelle si la voie est libre. */
  function nextChain() {
    if (!running || requestActive || !chains.length) return;
    requestActive = true;
    relay(chains.shift()!, 0, true);
  }

  function featureRequest() {
    if (!fakeRequests || requestActive || !free(A('adrien')) || !free(A('maxime'))) return false;
    const [what, lead] = pick(FEATURE_REQUESTS);
    requestActive = true;
    relay(
      [
        ['adrien', 'maxime', `demande de fonctionnalité : ${what}`],
        ['maxime', 'victor', `à développer : ${what}`],
        ['victor', lead, what],
      ],
      0,
    );
    return true;
  }

  /* ---- rallye ---- */

  const crewNames = () => {
    const [a, b, c] = crew.map(name);
    return `${a}, ${b} et ${c}`;
  };

  function crewBack() {
    if (++rally.home < crew.length) return;
    rally.active = false;
    flags.away = false;
    rally.nextAt = T + rnd(...RALLY_GAP);
  }

  function startRally() {
    rally.active = true;
    rally.boarded = rally.dropped = rally.home = 0;
    rally.wentAway = false;
    flags.away = true;
    for (const a of crew) a.busyUntil = Infinity;
    emit('work', `${crewNames()} partent filmer le Rallye du Mont-Blanc`);
    crew.forEach((a, i) =>
      later(i * 0.4, () => {
        say(a, '🎥', 2);
        a.s.hold = 'cam';
        a.s.activity = 'Part en rallye';
        goTo(a, CAR_SIDE[i], at('parking'), () => board(a));
      }),
    );
  }

  function board(a: Actor) {
    a.s.state = 'away';
    a.s.hidden = true;
    a.s.activity = 'En rallye au Mont-Blanc';
    if (++rally.boarded === crew.length) later(0.8, depart);
  }

  function depart() {
    if (!running) {
      // décisions coupées avant le départ : tout le monde redescend et rentre
      crew.forEach((a, i) => later(i * 0.4, () => unload(a, i, false)));
      return;
    }
    car.state = 'out';
    emit('work', 'La Mégane démarre vers le Mont-Blanc');
    onParked = () => {
      // demi-tour avant d'être sortie (décisions coupées) : pas de rushes à rapporter
      if (rally.wentAway) emit('work', 'Retour du rallye : trois sacs de cartes SD');
      crew.forEach((a, i) => later(0.5 + i * 0.9, () => unload(a, i, rally.wentAway && running)));
    };
  }

  function unload(a: Actor, i: number, withFootage: boolean) {
    Object.assign(a.s, { hidden: false, x: CAR_SIDE[i][0], y: CAR_SIDE[i][1], state: 'stay', pose: 'stand', hold: 'cam' } satisfies Partial<AgentState>);
    a.loc = at('parking');
    if (!withFootage) {
      goHome(a, crewBack);
      return;
    }
    a.s.activity = 'Rapporte les cartes SD';
    const nina = A(SORTER);
    goTo(a, ninaDrop(i), at(nina.def.room), () => {
      stay(a, 'stand', 'W');
      a.s.hold = null;
      say(a, '💾', 2);
      flash(nina, SD_FLASH, 12);
      say(nina, '📥 412 rushes', 3);
      if (++rally.dropped === crew.length) later(1.5, () => emit('work', `${name(nina)} lance l’outil de tri Adrille Rallye`));
      later(2.5, () => goHome(a, crewBack));
    });
  }

  function stepCar(dt: number) {
    const gone = -(CAR.x0 + CAR.L + 0.3);
    if (car.state === 'out') {
      car.dx -= CAR_OUT_SPEED * dt;
      if (car.dx < gone) {
        car.state = 'away';
        rally.wentAway = true;
        awayUntil = T + RALLY_AWAY;
      } else if (!running) car.state = 'in'; // demi-tour immédiat
    } else if (car.state === 'away') {
      if (T >= awayUntil - 1e-9 || !running) {
        car.dx = -(CAR.x0 + CAR.L + 0.5);
        car.state = 'in';
      }
    } else if (car.state === 'in') {
      car.dx += CAR_IN_SPEED * dt;
      if (car.dx >= 0) {
        car.dx = 0;
        car.state = 'parked';
        const f = onParked;
        onParked = null;
        f?.();
      }
    }
  }

  /* ---- boucle ---- */

  function move(a: Actor, dt: number) {
    let rem = WALK_SPEED * dt;
    while (rem > 0 && a.path.length) {
      const [qx, qy] = a.path[0];
      const dx = qx - a.s.x;
      const dy = qy - a.s.y;
      const d = Math.hypot(dx, dy);
      if (d > 1e-4) a.s.dir = facingTo(dx, dy);
      if (d <= rem) {
        a.s.x = qx;
        a.s.y = qy;
        rem -= d;
        a.path.shift();
      } else {
        a.s.x += (dx / d) * rem;
        a.s.y += (dy / d) * rem;
        rem = 0;
      }
    }
    if (!a.path.length) {
      a.s.state = 'stay';
      a.s.pose = 'stand';
      a.loc = a.nextLoc;
      const f = a.onArrive;
      a.onArrive = null;
      f?.();
    }
  }

  /** L'équipe du rallye garde toujours ses trois places dans le quota de 9 agents en mouvement. */
  const atCapacity = () => actors.filter((a) => !isCrew(a) && a.s.state !== 'desk').length + crew.length >= MAX_MOVING;

  function decide() {
    if (atCapacity()) return;
    if (random() < 0.5) {
      const idle = actors.filter(free);
      if (idle.length) errand(pick(idle));
    } else if (random() >= 0.15 || !featureRequest()) handoff();
  }

  function step(dt: number) {
    if (!(dt > 0)) return;
    dt = Math.min(dt, MAX_DT);
    T += dt;
    stepCar(dt);
    while (timers.length && timers[0].t <= T + 1e-9) timers.shift()!.f();
    for (const a of actors) {
      if (a.s.state === 'walk') move(a, dt);
      if (a.s.bubble && T >= a.bubbleUntil) a.s.bubble = '';
      if (a.s.flashColor !== null && T >= a.s.flashUntil) a.s.flashColor = null;
    }
    const busy = (k: 'cafe' | 'micro' | 'print' | 'frigo' | 'wc') =>
      actors.some((a) => a.spot?.[k] === true && a.s.state === 'stay');
    flags.cafe = busy('cafe');
    flags.micro = busy('micro');
    flags.print = busy('print');
    flags.frigo = busy('frigo');
    flags.wc = busy('wc');
    if (!running) return;
    nextChain();
    if (!rally.active && T >= rally.nextAt - 1e-9 && car.state === 'parked' && crew.every((a) => a.s.state === 'desk'))
      startRally();
    acc += dt;
    if (acc >= DECISION_EVERY - 1e-9) {
      acc -= DECISION_EVERY;
      decide();
    }
  }

  return {
    start() {
      running = true;
      nextChain();
    },
    stop() {
      running = false;
    },
    step,
    time: () => T,
    playChain(steps) {
      if (steps.length) chains.push(steps.map(([g, r, t]): ChainStep => [g, r, t]));
      nextChain();
    },
    agents: () => views,
    world: (): OfficeWorld => ({ ...flags, car: { ...car } }),
    onEvent(cb) {
      listeners.add(cb);
      return () => {
        listeners.delete(cb);
      };
    },
  };
}
