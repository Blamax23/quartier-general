// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { AGENTS, type AgentId } from '@/data/agents';
import { SPOTS } from '@/data/spots';
import { createSimulation, type Simulation, type SimulationOptions } from '@/sim/simulation';
import { isAtDesk } from '@/sim/source';
import type { AgentState, OfficeEvent } from '@/sim/types';
import { seeded } from './seeded';

const DT = 0.05;
const CREW: AgentId[] = ['lucas', 'tom', 'enzo'];
const defaultName = (id: AgentId) => AGENTS.find((a) => a.id === id)!.defaultName;

interface Run {
  sim: Simulation;
  events: (OfficeEvent & { t: number })[];
  until(t: number, each?: () => void): void;
  agent(id: AgentId): AgentState;
}

function run(seed: number, nameOf: (id: AgentId) => string = defaultName, extra: Partial<SimulationOptions> = {}): Run {
  const sim = createSimulation({ random: seeded(seed), nameOf, ...extra });
  const events: Run['events'] = [];
  sim.onEvent((e) => events.push({ ...e, t: sim.time() }));
  sim.start();
  return {
    sim,
    events,
    until(t, each) {
      while (sim.time() < t - 1e-9) {
        sim.step(DT);
        each?.();
      }
    },
    agent: (id) => sim.agents().find((a) => a.id === id)!,
  };
}

describe('simulation', () => {
  it('starts with everyone at their desk', () => {
    const { sim } = run(1);
    expect(sim.agents()).toHaveLength(29);
    for (const a of sim.agents()) {
      const def = AGENTS.find((d) => d.id === a.id)!;
      expect(a).toMatchObject({ state: 'desk', pose: 'sit', x: def.seat.x, y: def.seat.y, dir: def.seat.facing, hidden: false, activity: 'Au poste' });
      expect(isAtDesk(a)).toBe(true);
    }
    expect(sim.world()).toMatchObject({ cafe: false, micro: false, print: false, frigo: false, wc: false, away: false, car: { dx: 0, state: 'parked' } });
  });

  it('clamps dt to 0.05 s', () => {
    const r = run(3);
    let mover: AgentState | undefined;
    while (!mover && r.sim.time() < 60) {
      r.sim.step(DT);
      mover = r.sim.agents().find((a) => a.state === 'walk');
    }
    expect(mover).toBeDefined();
    const [x, y, t] = [mover!.x, mover!.y, r.sim.time()];
    r.sim.step(10);
    const after = r.agent(mover!.id);
    expect(Math.hypot(after.x - x, after.y - y)).toBeGreaterThan(0);
    expect(Math.hypot(after.x - x, after.y - y)).toBeLessThanOrEqual(2.2 * 0.05 + 1e-9);
    expect(r.sim.time() - t).toBeCloseTo(0.05, 9);
  });

  it('never more than 9 moving', () => {
    for (const seed of [1, 2, 3]) {
      const r = run(seed);
      let max = 0;
      r.until(600, () => {
        const n = r.sim.agents().filter((a) => a.state === 'walk' || a.state === 'stay').length;
        max = Math.max(max, n);
      });
      expect(max).toBeLessThanOrEqual(9);
      expect(max).toBeGreaterThanOrEqual(5); // le bureau vit
    }
  });

  it('everyone comes home', () => {
    for (const seed of [1, 2, 3]) {
      const r = run(seed);
      r.until(600);
      r.sim.stop();
      let home = Infinity;
      r.until(660, () => {
        if (home === Infinity && r.sim.agents().every((a) => a.state === 'desk')) home = r.sim.time();
      });
      expect(home - 600).toBeLessThan(60);
      expect(r.sim.world().car.state).toBe('parked');
    }
  });

  it('everyone comes home whatever the rally phase when decisions stop', () => {
    for (let stopAt = 2; stopAt <= 130; stopAt += 4) {
      const r = run(11);
      r.until(stopAt);
      r.sim.stop();
      r.until(stopAt + 60);
      const out = r.sim.agents().filter((a) => a.state !== 'desk').map((a) => a.id);
      expect({ stopAt, out }).toEqual({ stopAt, out: [] });
      expect(r.sim.world()).toMatchObject({ away: false, car: { state: 'parked' } });
    }
  });

  it('makes no decision before start()', () => {
    const sim = createSimulation({ random: seeded(5), nameOf: defaultName });
    for (let i = 0; i < 1200; i++) sim.step(DT);
    expect(sim.agents().every((a) => a.state === 'desk')).toBe(true);
  });

  it('rallye cycle', () => {
    const r = run(7);
    r.until(8);
    for (const id of CREW) expect(r.agent(id)).toMatchObject({ state: 'walk', hold: 'cam', activity: 'Part en rallye' });
    expect(r.sim.world().away).toBe(true);

    const states: { s: string; t: number }[] = [];
    const visitedNina = new Set<AgentId>();
    const nina = AGENTS.find((a) => a.id === 'nina')!.seat;
    let hiddenAway = false;
    let flashed = false;
    r.until(220, () => {
      const car = r.sim.world().car.state;
      if (states.at(-1)?.s !== car) states.push({ s: car, t: r.sim.time() });
      for (const id of CREW) {
        const a = r.agent(id);
        if (a.state === 'away' && a.hidden && a.activity === 'En rallye au Mont-Blanc') hiddenAway = true;
        if (a.state === 'stay' && Math.hypot(a.x - nina.x, a.y - nina.y) < 3.5) visitedNina.add(id);
      }
      if (r.agent('nina').flashColor !== null) flashed = true;
    });
    expect(states.slice(0, 5).map((x) => x.s)).toEqual(['parked', 'out', 'away', 'in', 'parked']);
    const away = states.find((x) => x.s === 'away')!;
    const back = states.find((x) => x.s === 'in')!;
    expect(back.t - away.t).toBeGreaterThan(39.9);
    expect(back.t - away.t).toBeLessThan(40.1);
    expect(hiddenAway).toBe(true);
    expect([...visitedNina].sort()).toEqual([...CREW].sort());
    expect(flashed).toBe(true);

    const texts = r.events.filter((e) => e.kind === 'work').map((e) => e.text);
    expect(texts).toContain('Lucas, Tom et Enzo partent filmer le Rallye du Mont-Blanc');
    expect(texts).toContain('La Mégane démarre vers le Mont-Blanc');
    expect(texts).toContain('Retour du rallye : trois sacs de cartes SD');
    expect(texts).toContain('Nina lance l’outil de tri Adrille Rallye');

    // le rallye suivant part 60 à 80 s après le retour de l'équipe
    const departures = r.events.filter((e) => e.text.includes('partent filmer')).map((e) => e.t);
    expect(departures[0]).toBeCloseTo(7, 5);
    expect(departures.length).toBeGreaterThanOrEqual(2);
    const sorted = r.events.find((e) => e.text.startsWith('Nina lance'))!.t;
    expect(departures[1] - sorted).toBeGreaterThan(60);
    expect(departures[1] - sorted).toBeLessThan(80 + 40);
  });

  it('journal filter', () => {
    const r = run(4);
    r.until(900);
    const spotTexts = new Set(SPOTS.map((s) => s.txt));
    const life = r.events.filter((e) => e.kind === 'life');
    const work = r.events.filter((e) => e.kind === 'work');
    expect(life.length).toBeGreaterThan(10);
    for (const e of life) expect([...spotTexts].some((t) => e.text.endsWith(' ' + t))).toBe(true);
    for (const e of r.events) {
      const isBreak = [...spotTexts].some((t) => e.text.endsWith(' ' + t));
      expect(e.kind).toBe(isBreak ? 'life' : 'work');
    }
    expect(life.some((e) => /café|babyfoot|toilettes/.test(e.text))).toBe(true);
    expect(work.some((e) => e.text.includes(' → '))).toBe(true);
    expect(work.some((e) => e.text.includes('💰 vendue'))).toBe(true);
    expect(work.some((e) => e.text.includes('Rallye du Mont-Blanc'))).toBe(true);
    expect(work.some((e) => e.text.includes('publie le best-of'))).toBe(true);
    for (const e of r.events) expect(e.at).toBeInstanceOf(Date);
  });

  it('names flow through', () => {
    const names: Partial<Record<AgentId, string>> = {};
    const r = run(9, (id) => names[id] ?? defaultName(id));
    r.until(120);
    names.romain = 'Bastien';
    const from = r.events.length;
    r.until(1200);
    const later = r.events.slice(from).map((e) => e.text);
    expect(later.some((t) => t.includes('Bastien'))).toBe(true);
    expect(later.some((t) => t.includes('Romain'))).toBe(false);
  });

  it('shows the giver colour on the receiver screen and hides agents in the WC', () => {
    const r = run(4);
    let flash: { id: AgentId; color: string; until: number; t: number } | undefined;
    let wcHidden = false;
    let wcFlag = false;
    r.until(900, () => {
      for (const a of r.sim.agents()) {
        if (!flash && a.flashColor && a.id !== 'nina') flash = { id: a.id, color: a.flashColor, until: a.flashUntil, t: r.sim.time() };
        if (a.state === 'stay' && a.activity === 'Est aux toilettes') wcHidden ||= a.hidden;
      }
      wcFlag ||= r.sim.world().wc;
    });
    expect(flash).toBeDefined();
    expect(flash!.until - flash!.t).toBeCloseTo(7, 1);
    const shirts = new Set(AGENTS.map((a) => a.look.shirt));
    expect(shirts.has(flash!.color)).toBe(true);
    expect(wcHidden).toBe(true);
    expect(wcFlag).toBe(true);
  });

  it('activities are French and capitalised', () => {
    const r = run(4);
    const seen = new Set<string>();
    r.until(300, () => r.sim.agents().forEach((a) => seen.add(a.activity)));
    expect(seen).toContain('Au poste');
    expect(seen).toContain('En rallye au Mont-Blanc');
    expect(seen).toContain('Rapporte les cartes SD');
    expect([...seen].some((s) => s.startsWith('Apporte à '))).toBe(true);
    for (const s of seen) expect(s[0]).toBe(s[0].toUpperCase());
  });

  it('onEvent returns an unsubscribe function', () => {
    const sim = createSimulation({ random: seeded(2), nameOf: defaultName });
    const got: OfficeEvent[] = [];
    const off = sim.onEvent((e) => got.push(e));
    sim.start();
    for (let i = 0; i < 200; i++) sim.step(DT);
    const n = got.length;
    expect(n).toBeGreaterThan(0);
    off();
    for (let i = 0; i < 400; i++) sim.step(DT);
    expect(got.length).toBe(n);
  });

  it('a feature request from Adrien always goes Adrien → Maxime → Victor → a lead', () => {
    const r = run(11);
    r.until(900);
    const work = r.events.filter((e) => e.kind === 'work').map((e) => e.text);
    const i = work.findIndex((t) => t.startsWith('Adrien → Maxime : demande de fonctionnalité : '));
    expect(i, 'at least one request in 15 min').toBeGreaterThanOrEqual(0);
    const what = work[i].split('demande de fonctionnalité : ')[1];
    const j = work.findIndex((t, k) => k > i && t === `Maxime → Victor : à développer : ${what}`);
    expect(j).toBeGreaterThan(i);
    const k = work.findIndex((t, n) => n > j && t.startsWith('Victor → ') && t.endsWith(`: ${what}`));
    expect(k).toBeGreaterThan(j);
    expect(['Léa', 'Noah', 'Jules']).toContain(work[k].slice('Victor → '.length).split(' :')[0]);
  });

  it('nobody in the video wing hands work straight to the dev wing except to Maxime', () => {
    const r = run(12);
    r.until(900);
    const video = new Set(['Adrien', 'Lucas', 'Tom', 'Enzo', 'Nina', 'Romain', 'Marc', 'Yanis', 'Lou', 'Chloé', 'Sarah']);
    const dev = new Set(AGENTS.filter((a) => !video.has(a.defaultName)).map((a) => a.defaultName));
    for (const e of r.events.filter((x) => x.kind === 'work' && x.text.includes(' → '))) {
      const [from, rest] = e.text.split(' → ');
      const to = rest.split(' :')[0];
      if (video.has(from) && dev.has(to)) expect(to, e.text).toBe('Maxime');
    }
  });

  describe('playChain', () => {
    type Step = [AgentId, AgentId, string];
    const workTexts = (r: Run, re: RegExp) => r.events.filter((e) => e.kind === 'work' && re.test(e.text)).map((e) => e.text);

    it('playChain emits the steps in order, with current names', () => {
      const names: Partial<Record<AgentId, string>> = { maxime: 'Bastien' };
      const r = run(3, (id) => names[id] ?? defaultName(id), { fakeFeatureRequests: false });
      r.sim.playChain([
        ['adrien', 'maxime', 'mission A'],
        ['maxime', 'victor', 'mission B'],
        ['victor', 'lea', 'mission C'],
      ]);
      r.until(300);
      expect(workTexts(r, /mission [ABC]$/)).toEqual([
        'Adrien → Bastien : mission A',
        'Bastien → Victor : mission B',
        'Victor → Léa : mission C',
      ]);
      expect(r.events.find((e) => e.text.endsWith('mission A'))!.kind).toBe('work');
    });

    it('two playChain calls play one after the other, never interleaved', () => {
      for (const seed of [1, 2, 3]) {
        const r = run(seed, defaultName, { fakeFeatureRequests: false });
        r.sim.playChain([
          ['adrien', 'maxime', 'un-1'],
          ['maxime', 'victor', 'un-2'],
        ]);
        r.sim.playChain([
          ['romain', 'marc', 'deux-1'],
          ['marc', 'yanis', 'deux-2'],
        ]);
        r.until(400);
        expect(workTexts(r, /: (un|deux)-\d$/).map((t) => t.split(' : ')[1])).toEqual(['un-1', 'un-2', 'deux-1', 'deux-2']);
      }
    });

    it('playChain also waits for a simulated feature request in progress', () => {
      const r = run(11);
      let started = -1;
      r.until(900, () => {
        if (started < 0 && r.events.some((e) => e.text.includes('demande de fonctionnalité'))) {
          started = r.sim.time();
          r.sim.playChain([['romain', 'marc', 'vraie-1']]);
        }
      });
      expect(started).toBeGreaterThan(0);
      const work = r.events.filter((e) => e.kind === 'work').map((e) => e.text);
      const real = work.findIndex((t) => t.endsWith(': vraie-1'));
      const lastSim = work.findIndex((t) => t.startsWith('Victor → ') && t.includes(work.find((x) => x.includes('demande de fonctionnalité'))!.split('demande de fonctionnalité : ')[1]));
      expect(real).toBeGreaterThan(lastSim);
      expect(lastSim).toBeGreaterThan(0);
    });

    it('fakeFeatureRequests false: no « demande de fonctionnalité » over 900 s without playChain', () => {
      for (const seed of [11, 4]) {
        const r = run(seed, defaultName, { fakeFeatureRequests: false });
        r.until(900);
        expect(r.events.some((e) => e.text.includes('demande de fonctionnalité'))).toBe(false);
        expect(r.events.some((e) => e.text.includes(' → '))).toBe(true); // le reste du bureau vit
      }
    });

    it('playChain still respects the 9-moving cap', () => {
      const chain: Step[] = [
        ['adrien', 'maxime', 'cap-1'],
        ['maxime', 'victor', 'cap-2'],
        ['victor', 'noah', 'cap-3'],
      ];
      for (const seed of [1, 2, 3]) {
        const r = run(seed);
        for (let i = 0; i < 12; i++) r.sim.playChain(chain);
        let max = 0;
        r.until(600, () => {
          const n = r.sim.agents().filter((a) => a.state === 'walk' || a.state === 'stay').length;
          max = Math.max(max, n);
        });
        expect(max).toBeLessThanOrEqual(9);
        expect(workTexts(r, /: cap-3$/).length).toBeGreaterThan(0);
      }
    });

    it('chains queued before start() wait, then play on start()', () => {
      const sim = createSimulation({ random: seeded(5), nameOf: defaultName, fakeFeatureRequests: false });
      const texts: string[] = [];
      sim.onEvent((e) => texts.push(e.text));
      sim.playChain([['adrien', 'maxime', 'attente-1']]);
      for (let i = 0; i < 1200; i++) sim.step(DT);
      expect(texts).toEqual([]);
      sim.start();
      for (let i = 0; i < 1200; i++) sim.step(DT);
      expect(texts).toContain('Adrien → Maxime : attente-1');
    });

    it('stop() mid-chain: everyone comes home, the remaining steps resume on the next start()', () => {
      const r = run(3, defaultName, { fakeFeatureRequests: false });
      r.sim.playChain([
        ['adrien', 'maxime', 'reprise-1'],
        ['maxime', 'victor', 'reprise-2'],
        ['victor', 'jules', 'reprise-3'],
      ]);
      r.until(300, () => {
        if (r.events.some((e) => e.text.endsWith(': reprise-1'))) r.sim.stop();
      });
      const stoppedAt = r.events.find((e) => e.text.endsWith(': reprise-1'))!.t;
      expect(stoppedAt).toBeLessThan(240);
      expect(r.sim.agents().filter((a) => a.state !== 'desk').map((a) => a.id)).toEqual([]);
      expect(workTexts(r, /: reprise-\d$/)).toEqual(['Adrien → Maxime : reprise-1']);
      r.sim.start();
      r.until(700);
      expect(workTexts(r, /: reprise-\d$/)).toEqual([
        'Adrien → Maxime : reprise-1',
        'Maxime → Victor : reprise-2',
        'Victor → Jules : reprise-3',
      ]);
    });

    it('stop() while a chain waits: everyone home within 60 s', () => {
      for (const seed of [1, 2, 3]) {
        const r = run(seed);
        for (let i = 0; i < 5; i++) r.sim.playChain([['adrien', 'maxime', `att-${i}`], ['maxime', 'victor', `att-${i}b`]]);
        r.until(200);
        r.sim.stop();
        r.until(260);
        expect(r.sim.agents().filter((a) => a.state !== 'desk').map((a) => a.id)).toEqual([]);
      }
    });
  });
});
