import { AGENTS, deskRect, type AgentDef, type AgentId } from "@/data/agents";
import { ROOMS, type Room, type RoomId } from "@/data/rooms";
import { buildDecor } from "./decor";
import { accessory, screenArt } from "./deskItems";
import { chair, tq } from "./furniture";
import { streetLamps } from "./ground";
import { P, up } from "./iso";
import { FL, FR, bx, fr, shade } from "./pixel";
import { makeItem, type Sprite } from "./sprites";
import { buildStaticLayer } from "./staticLayer";

export { AMBIANCE, drawClock, drawGarageOpen } from "./staticLayer";

/** Ambiance lumineuse (Task 7 ajoute `modeForHour`). */
export type Mode = "matin" | "jour" | "soir" | "nuit";

/** État partagé des équipements animés, fourni par la simulation. */
export interface WorldFlags {
  cafe: boolean;
  micro: boolean;
  print: boolean;
  frigo: boolean;
  wc: boolean;
  away: boolean;
}

/** Source lumineuse en coordonnées de scène (halo additif la nuit). */
export interface Light {
  x: number;
  y: number;
  r: number;
  color: string;
  on: () => boolean;
}

export type Rect = [x: number, y: number, w: number, d: number];

export interface WorldEnv {
  screenOn(id: AgentId): boolean;
  flash(id: AgentId): string | null;
  flags: WorldFlags;
  /** Temps écoulé en secondes. */
  time(): number;
}

export interface World {
  sprites: Sprite[];
  staticLayer(mode: Mode): HTMLCanvasElement;
  deskOf(id: AgentId): Rect;
  glowPoints: Map<AgentId, [number, number]>;
  lights: Light[];
}

/* ================= Parois ================= */

/** Tronçon de paroi d'au plus une case, le long de x (à y = c) ou de y (à x = c). */
export interface Segment {
  room: RoomId;
  axis: "x" | "y";
  c: number;
  a: number;
  b: number;
  /** Hauteur en px : verre 14, toilettes 22, muret du parking 10. */
  height: number;
  glass: boolean;
}

/** Salles du bas de plan (porte côté haut). */
export function isBottomRoom(r: Room): boolean {
  return r.rect[1] > 21;
}

/** Position de la porte dans le côté couloir : bas de plan max(1,⌊w⌋−2), sinon ⌊w/2⌋. */
export function doorIndex(r: Room): number {
  const w = r.rect[2];
  return isBottomRoom(r) ? Math.max(1, Math.floor(w) - 2) : Math.floor(w / 2);
}

export function wallHeight(r: Room): number {
  return r.id === "parking" ? 10 : r.solid ? 22 : 14;
}

export function wallSegments(r: Room): Segment[] {
  const [x, y, w, h] = r.rect;
  const k = doorIndex(r);
  const door: [number, number] = [x + k, x + k + 1];
  const bottom = isBottomRoom(r);
  const edges: ["x" | "y", number, number, number, [number, number] | null][] = [
    ["x", y, x, x + w, bottom ? door : null],
    ["x", y + h, x, x + w, bottom ? null : door],
    // le parking s'ouvre entièrement vers la porte de garage
    ["y", x, y, y + h, r.id === "parking" ? [y, y + h] : null],
    ["y", x + w, y, y + h, null],
  ];
  const height = wallHeight(r);
  const glass = !r.solid;
  const out: Segment[] = [];
  for (const [axis, c, a0, a1, gap] of edges) {
    for (let a = a0; a < a1 - 1e-6; a += 1) {
      const b = Math.min(a1, a + 1);
      if (gap && a < gap[1] - 1e-6 && b > gap[0] + 1e-6) continue;
      out.push({ room: r.id, axis, c, a, b, height, glass });
    }
  }
  return out;
}

function wallSprite(s: Segment): Sprite[] {
  const H = s.height;
  const len = s.b - s.a;
  const o = s.axis === "x" ? { x: s.a, y: s.c - 0.05, w: len, d: 0.1 } : { x: s.c - 0.05, y: s.a, w: 0.1, d: len };
  return makeItem({
    ...o, h: H + 2, glass: s.glass, whole: true, bias: 0.01, id: "wall",
    draw: (g) => {
      const F = s.axis === "x" ? FL(s.a, s.c, len, 0) : FR(s.c, s.a, len, 0);
      const L = F.len;
      if (!s.glass) {
        bx(g, o.x, o.y, o.w, o.d, H, 0, "#e8e2d6", { t: "#cfc6b6" });
        fr(g, F, 0, 0, L, 3, "#b9ad99");
        return;
      }
      g.globalAlpha = 0.32;
      fr(g, F, 0, 2, L, H - 4, "#bfe8ff");
      g.globalAlpha = 0.55;
      if (Math.floor(s.a * 3 + s.c) % 3 === 0) for (let k = 0; k < 4; k++) fr(g, F, 3 + k, 3 + k, 1, 2, "#ffffff");
      g.globalAlpha = 1;
      fr(g, F, 0, 0, L, 2, "#7f8a99");
      fr(g, F, 0, H - 2, L, 2, "#a3adbb");
      fr(g, F, 0, 0, 1, H, "#6f7a89");
      fr(g, F, L - 1, 0, 1, H, "#6f7a89");
      fr(g, F, 0, H - 1, L, 1, "#d7dee8");
    },
  });
}

/* ================= Bureaux ================= */

const WOOD = "#b98a5e";
const WHITE = "#eceae4";
const BOSS = "#5b3b28";

export interface Monitor {
  x: number;
  y: number;
  w: number;
  d: number;
}

export interface DeskLayout {
  rect: Rect;
  monitors: Monitor[];
  /** Vrai si l'agent tourne le dos à la caméra (N, W) : on voit l'écran allumé. */
  screenVisible: boolean;
  glow: [number, number];
  /** Positions des accessoires (alternées gauche/droite). */
  accSpots: [number, number][];
}

/** Géométrie d'un bureau (fonction pure) : plateau, écrans, halo, accessoires. */
export function deskLayout(a: AgentDef): DeskLayout {
  const s = a.seat;
  const f = s.facing;
  const rect = deskRect(s);
  const [dx, dy, dw, dd] = rect;
  const n = s.laptop ? 1 : s.screens;
  const mw = s.laptop ? 0.5 : 0.7;
  const tot = n * mw + (n - 1) * 0.05;
  const monitors: Monitor[] = [];
  for (let i = 0; i < n; i++) {
    if (f === "N" || f === "S") {
      monitors.push({ x: s.x - tot / 2 + i * (mw + 0.05), y: f === "N" ? dy + 0.1 : dy + dd - 0.17, w: mw, d: 0.07 });
    } else {
      monitors.push({ x: f === "W" ? dx + 0.1 : dx + dw - 0.17, y: s.y - tot / 2 + i * (mw + 0.05), w: 0.07, d: mw });
    }
  }
  const m0 = monitors[Math.floor(n / 2)];
  const glow = up(P(m0.x + m0.w / 2, m0.y + m0.d / 2), 15);
  const accSpots: [number, number][] =
    f === "N" || f === "S"
      ? [[dx + 0.12, f === "N" ? dy + 0.45 : dy + 0.15], [dx + dw - 0.42, f === "N" ? dy + 0.45 : dy + 0.15]]
      : [[f === "W" ? dx + 0.45 : dx + 0.15, dy + 0.12], [f === "W" ? dx + 0.45 : dx + 0.15, dy + dd - 0.4]];
  return { rect, monitors, screenVisible: f === "N" || f === "W", glow: [glow[0], glow[1]], accSpots };
}

function deskSprites(a: AgentDef, room: Room, env: WorldEnv, lights: Light[]): Sprite[] {
  const s = a.seat;
  const f = s.facing;
  const L = deskLayout(a);
  const [dx, dy, dw, dd] = L.rect;
  const video = room.wing === "video";
  const top = s.boss ? BOSS : video ? WOOD : WHITE;
  const legC = s.boss ? "#3a2416" : video ? "#5a4636" : "#8a8f98";
  const front = L.screenVisible;
  const accs = s.accessories;
  const drawAcc = (g: CanvasRenderingContext2D) =>
    accs.forEach((k, i) => accessory(g, k, L.accSpots[i % 2][0], L.accSpots[i % 2][1]));
  accs.forEach((k, i) => {
    if (k !== "lamp") return;
    const [x, y] = L.accSpots[i % 2];
    const p = up(P(x + 0.07, y + 0.07), 10);
    lights.push({ x: p[0], y: p[1] - 8, r: 18, color: "#ffd27f", on: () => true });
  });
  const keyboard = (g: CanvasRenderingContext2D, near: boolean) => {
    const o = near ? 0.45 : 0.2;
    if (f === "N" || f === "S") tq(g, s.x - 0.32, dy + o, s.x + 0.32, dy + o + 0.17, 9, "#3a3d46", "#22252e");
    else tq(g, dx + o, s.y - 0.32, dx + o + 0.17, s.y + 0.32, 9, "#3a3d46", "#22252e");
  };
  const desk = makeItem({
    x: dx, y: dy, w: dw, d: dd, h: 26, frames: 2, whole: true, id: "desk:" + a.id,
    frame: () => (env.screenOn(a.id) || env.flash(a.id) !== null ? 1 : 0),
    draw: (g, fi, r) => {
      const on = fi === 1;
      for (const [u, v] of [[dx + 0.04, dy + 0.04], [dx + dw - 0.14, dy + 0.04], [dx + 0.04, dy + dd - 0.14], [dx + dw - 0.14, dy + dd - 0.14]])
        bx(g, u, v, 0.1, 0.1, 7, 0, legC);
      if (f === "N" || f === "S") bx(g, dx + dw - 0.55, dy + 0.08, 0.45, dd - 0.16, 7, 0, shade(top, 0.85));
      else bx(g, dx + 0.08, dy + dd - 0.55, dw - 0.16, 0.45, 7, 0, shade(top, 0.85));
      bx(g, dx, dy, dw, dd, 2, 7, top);
      if (!front) drawAcc(g);
      if (front) keyboard(g, true);
      for (const m of L.monitors) {
        if (s.laptop) {
          if (f === "N" || f === "S")
            tq(g, m.x, f === "N" ? m.y + 0.1 : m.y - 0.25, m.x + m.w, f === "N" ? m.y + 0.35 : m.y, 9, "#9aa3ad", "#5a626e");
          else tq(g, f === "W" ? m.x + 0.1 : m.x - 0.25, m.y, f === "W" ? m.x + 0.35 : m.x, m.y + m.d, 9, "#9aa3ad", "#5a626e");
        }
        const cx = m.x + m.w / 2;
        const cy = m.y + m.d / 2;
        bx(g, cx - 0.05, cy - 0.05, 0.1, 0.1, s.laptop ? 0 : 2, 9, "#4a4f5c");
        const z = s.laptop ? 9 : 11;
        bx(g, m.x, m.y, m.w, m.d, s.laptop ? 7 : 10, z, "#2a2d36");
        const F = f === "N" || f === "S" ? FL(m.x, m.y + m.d, m.w, z) : FR(m.x + m.w, m.y, m.d, z);
        if (front) screenArt(g, F, F.len, s.screen, on, r);
        else {
          fr(g, F, 0, 0, F.len, s.laptop ? 7 : 10, "#3a3f4b");
          fr(g, F, Math.floor(F.len / 2), 5, 1, 1, "#9aa3ad");
        }
      }
      if (!front) keyboard(g, false);
      if (front) drawAcc(g);
    },
  });
  const chairC = s.boss ? "#6b2f2a" : video ? "#3b3546" : "#2f3b52";
  return [...desk, ...chair(s.x, s.y + (f === "N" ? 0.12 : f === "S" ? -0.12 : 0), f, chairC)];
}

/* ================= Assemblage ================= */

export function buildWorld(env: WorldEnv): World {
  const roomOf = new Map(ROOMS.map((r) => [r.id, r]));
  const lights: Light[] = [];
  const sprites: Sprite[] = [];
  const glowPoints = new Map<AgentId, [number, number]>();
  const desks = new Map<AgentId, Rect>();
  for (const a of AGENTS) {
    sprites.push(...deskSprites(a, roomOf.get(a.room)!, env, lights));
    desks.set(a.id, deskRect(a.seat));
    glowPoints.set(a.id, deskLayout(a).glow);
  }
  for (const r of ROOMS) for (const s of wallSegments(r)) sprites.push(...wallSprite(s));
  const decor = buildDecor(env);
  sprites.push(...decor.sprites);
  lights.push(...decor.lights, ...streetLamps());
  const cache = new Map<Mode, HTMLCanvasElement>();
  return {
    sprites,
    lights,
    glowPoints,
    deskOf: (id) => {
      const r = desks.get(id);
      if (!r) throw new Error("Agent inconnu : " + id);
      return r;
    },
    staticLayer: (mode) => {
      let c = cache.get(mode);
      if (!c) {
        c = buildStaticLayer(mode);
        cache.set(mode, c);
      }
      return c;
    },
  };
}
