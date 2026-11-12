import { AGENTS, deskRect, type AgentDef, type AgentId } from '@/data/agents';
import { ROOMS, type Room, type RoomId } from '@/data/rooms';
import { doorIndex, isBottomRoom } from '@/engine/world';
import type { Loc, Pt } from './types';

export type { Loc, Pt } from './types';

/** Couloirs horizontaux (y) et voies verticales (x) de l'open space. */
export const HALLS = [7, 14.5, 20.75] as const;
export const LANES = [0.5, 18.25, 29.75, 47.5] as const;

/** Distance de l'allée intérieure au côté porte de la salle. */
const AISLE_INSET = 0.55;

export interface RoomNav {
  /** x du milieu de la porte. */
  door: number;
  /** y de l'allée intérieure, le long du côté porte. */
  aisle: number;
  /** y du couloir devant la porte. */
  hall: number;
}

function navOf(r: Room): RoomNav {
  const [x, y, , h] = r.rect;
  const bottom = isBottomRoom(r);
  const end = y + h;
  return {
    door: x + doorIndex(r) + 0.5,
    aisle: bottom ? y + AISLE_INSET : end - AISLE_INSET,
    hall: bottom ? HALLS[2] : end < 7.5 ? HALLS[0] : end < 14.6 ? HALLS[1] : HALLS[2],
  };
}

const ROOM = new Map<RoomId, Room>(ROOMS.map((r) => [r.id, r]));
const NAV = new Map<RoomId, RoomNav>(ROOMS.map((r) => [r.id, navOf(r)]));
const AGENT = new Map<AgentId, AgentDef>(AGENTS.map((a) => [a.id, a]));

export function roomNav(id: RoomId): RoomNav {
  const n = NAV.get(id);
  if (!n) throw new Error('Salle inconnue : ' + id);
  return n;
}

function nearestLane(x: number): number {
  return LANES.reduce((best, l) => (Math.abs(l - x) < Math.abs(best - x) ? l : best));
}

/**
 * Trajet de `from` (dans fromLoc) vers `to` (dans toLoc), sans le point de départ.
 * Point d'approche du siège, allée de la salle, porte, couloir, puis la voie verticale
 * la plus proche si l'on change de couloir, et le chemin inverse à l'arrivée.
 */
export function route(from: Pt, fromLoc: Loc, to: Pt, toLoc: Loc): Pt[] {
  const a = roomNav(fromLoc.room);
  const b = roomNav(toLoc.room);
  const ax = fromLoc.ap ? fromLoc.ap[0] : from[0];
  const bx = toLoc.ap ? toLoc.ap[0] : to[0];
  const pts: Pt[] = [];
  if (fromLoc.ap) pts.push(fromLoc.ap);
  pts.push([ax, a.aisle]);
  if (fromLoc.room !== toLoc.room) {
    pts.push([a.door, a.aisle], [a.door, a.hall]);
    if (a.hall !== b.hall) {
      const lane = nearestLane((a.door + b.door) / 2);
      pts.push([lane, a.hall], [lane, b.hall]);
    }
    pts.push([b.door, b.hall], [b.door, b.aisle]);
  }
  pts.push([bx, b.aisle]);
  if (toLoc.ap) pts.push(toLoc.ap);
  pts.push(to);
  // sans doublons consécutifs (ni le départ lui-même)
  const out: Pt[] = [];
  let last = from;
  for (const p of pts) {
    if (Math.abs(p[0] - last[0]) < 1e-9 && Math.abs(p[1] - last[1]) < 1e-9) continue;
    out.push([p[0], p[1]]);
    last = p;
  }
  return out;
}

/** Point où un collègue se tient pour remettre un dossier : à côté du siège, hors des bureaux. */
export function standNear(id: AgentId): Pt {
  const a = AGENT.get(id);
  if (!a) throw new Error('Agent inconnu : ' + id);
  const { x, y, facing } = a.seat;
  const [rx, ry, rw, rh] = ROOM.get(a.room)!.rect;
  const d = 1.05;
  const cands: Pt[] = facing === 'N' || facing === 'S' ? [[x + d, y], [x - d, y]] : [[x, y + d], [x, y - d]];
  const m = 0.3;
  const inRoom = ([u, v]: Pt) => u > rx + m && u < rx + rw - m && v > ry + m && v < ry + rh - m;
  const onDesk = ([u, v]: Pt) =>
    AGENTS.some((o) => {
      const [dx, dy, dw, dd] = deskRect(o.seat);
      return u > dx - 0.1 && u < dx + dw + 0.1 && v > dy - 0.1 && v < dy + dd + 0.1;
    });
  return cands.find((p) => inRoom(p) && !onDesk(p)) ?? cands.find(inRoom) ?? cands[0];
}

/** Places à côté de la Mégane où montent les trois vidéastes. */
export const CAR_SIDE: readonly Pt[] = [0, 1, 2].map((i): Pt => [12.2 + i * 0.9, 22.35]);

/** Où le i-ème vidéaste dépose ses cartes SD, à côté de Nina. */
export function ninaDrop(i: number): Pt {
  const s = AGENT.get('nina')!.seat;
  return [s.x + 1.7 + i * 0.5, s.y + 0.6 + i * 0.3];
}
