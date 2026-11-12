// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { AGENTS, deskRect, type AgentDef } from '@/data/agents';
import { FLOWS } from '@/data/flows';
import { ROOMS, type RoomId } from '@/data/rooms';
import { SPOTS } from '@/data/spots';
import { wallSegments, type Segment } from '@/engine/world';
import { CAR_SIDE, HALLS, LANES, ninaDrop, route, standNear, type Loc, type Pt } from '@/sim/routing';
import { seeded } from './seeded';

const WALLS: Segment[] = ROOMS.flatMap(wallSegments);
const EPS = 1e-6;
const agent = (id: string): AgentDef => AGENTS.find((a) => a.id === id)!;
const seatOf = (a: AgentDef): Pt => [a.seat.x, a.seat.y];
const homeOf = (a: AgentDef): Loc => ({ room: a.room, ap: a.seat.approach ?? null });
const at = (room: RoomId): Loc => ({ room, ap: null });

/** Vrai si le segment [p, q] touche la paroi s (contact compris). */
function hits(p: Pt, q: Pt, s: Segment): boolean {
  // u = coordonnée le long de la paroi, v = coordonnée perpendiculaire
  const [pu, pv, qu, qv] = s.axis === 'x' ? [p[0], p[1], q[0], q[1]] : [p[1], p[0], q[1], q[0]];
  if (Math.abs(qv - pv) < EPS) {
    if (Math.abs(pv - s.c) > EPS) return false;
    return Math.min(pu, qu) <= s.b + EPS && Math.max(pu, qu) >= s.a - EPS;
  }
  const t = (s.c - pv) / (qv - pv);
  if (t < -EPS || t > 1 + EPS) return false;
  const u = pu + t * (qu - pu);
  return u >= s.a - EPS && u <= s.b + EPS;
}

function crossing(from: Pt, path: Pt[]): string | null {
  const pts = [from, ...path];
  for (let i = 0; i + 1 < pts.length; i++)
    for (const s of WALLS)
      if (hits(pts[i], pts[i + 1], s))
        return `${pts[i]} → ${pts[i + 1]} coupe ${s.room} ${s.axis}=${s.c} [${s.a}, ${s.b}]`;
  return null;
}

function expectClear(from: Pt, fromLoc: Loc, to: Pt, toLoc: Loc) {
  const path = route(from, fromLoc, to, toLoc);
  expect(path.at(-1)).toEqual(to);
  expect(crossing(from, path)).toBeNull();
}

describe('route', () => {
  it('route never crosses a wall', () => {
    const rnd = seeded(42);
    for (let n = 0; n < 500; n++) {
      const a = AGENTS[Math.floor(rnd() * AGENTS.length)];
      const s = SPOTS[Math.floor(rnd() * SPOTS.length)];
      if (rnd() < 0.5) expectClear(seatOf(a), homeOf(a), s.p, at(s.room));
      else expectClear(s.p, at(s.room), seatOf(a), homeOf(a));
    }
  });

  it('every seat reaches every spot and back without crossing a wall', () => {
    for (const a of AGENTS)
      for (const s of SPOTS) {
        expectClear(seatOf(a), homeOf(a), s.p, at(s.room));
        expectClear(s.p, at(s.room), seatOf(a), homeOf(a));
      }
  });

  it('handoffs and the rally stay clear of walls', () => {
    for (const [g, r] of FLOWS) {
      const giver = agent(g);
      const receiver = agent(r);
      const st = standNear(receiver.id);
      expectClear(seatOf(giver), homeOf(giver), st, at(receiver.room));
      expectClear(st, at(receiver.room), seatOf(giver), homeOf(giver));
    }
    const nina = agent('nina');
    for (const id of ['lucas', 'tom', 'enzo'] as const) {
      const v = agent(id);
      const i = ['lucas', 'tom', 'enzo'].indexOf(id);
      expectClear(seatOf(v), homeOf(v), CAR_SIDE[i], at('parking'));
      expectClear(CAR_SIDE[i], at('parking'), ninaDrop(i), at(nina.room));
      expectClear(ninaDrop(i), at(nina.room), seatOf(v), homeOf(v));
    }
  });

  it('takes the aisle, the door, the hall and the nearest lane', () => {
    const nina = agent('nina');
    const cafe = SPOTS.find((s) => s.room === 'cafe')!;
    const path = route(seatOf(nina), homeOf(nina), cafe.p, at('cafe'));
    // dérush : porte en bas (x = 4,5), allée à y = 12,45, couloir 14,5 ; café : couloir 7, porte x = 24
    expect(path).toContainEqual([nina.seat.x, 12.45]);
    expect(path).toContainEqual([4.5, 12.45]);
    expect(path).toContainEqual([4.5, 14.5]);
    expect(path).toContainEqual([18.25, 14.5]);
    expect(path).toContainEqual([18.25, 7]);
    expect(path).toContainEqual([24, 7]);
    expect(path).toContainEqual([24, 5.45]);
    expect(HALLS).toEqual([7, 14.5, 20.75]);
    expect(LANES).toEqual([0.5, 18.25, 29.75, 47.5]);
  });

  it('starts by the approach point when the seat has one', () => {
    const adrien = agent('adrien');
    const path = route(seatOf(adrien), homeOf(adrien), [20, 3], at('cafe'));
    expect(path[0]).toEqual(adrien.seat.approach);
    const back = route([20, 3], at('cafe'), seatOf(adrien), homeOf(adrien));
    expect(back.at(-2)).toEqual(adrien.seat.approach);
  });

  it('stays in the room aisle for a move inside one room', () => {
    const lea = agent('lea');
    const path = route(seatOf(lea), homeOf(lea), standNear('hugo'), at('web'));
    expect(path.every(([, y]) => y <= 13)).toBe(true);
  });

  it('standNear puts the giver beside the receiver, inside the room and off the desks', () => {
    for (const a of AGENTS) {
      const [x, y] = standNear(a.id);
      const [rx, ry, rw, rh] = ROOMS.find((r) => r.id === a.room)!.rect;
      expect(x).toBeGreaterThan(rx);
      expect(x).toBeLessThan(rx + rw);
      expect(y).toBeGreaterThan(ry);
      expect(y).toBeLessThan(ry + rh);
      expect(Math.hypot(x - a.seat.x, y - a.seat.y)).toBeCloseTo(1.05, 5);
      const onDesk = AGENTS.some((o) => {
        const [dx, dy, dw, dd] = deskRect(o.seat);
        return x > dx && x < dx + dw && y > dy && y < dy + dd;
      });
      expect({ id: a.id, onDesk }).toEqual({ id: a.id, onDesk: false });
    }
  });
});
