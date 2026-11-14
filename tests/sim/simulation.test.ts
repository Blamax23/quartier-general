// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { AGENTS, type AgentId } from '@/data/agents';
import { SPOTS } from '@/data/spots';
import { createSimulation, type Simulation } from '@/sim/simulation';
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

function run(seed: number, nameOf: (id: AgentId) => string = defaultName): Run {
  const sim = createSimulation({ random: seeded(seed), nameOf });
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
});

